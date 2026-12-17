import { createClient } from '@supabase/supabase-js'
import { waitUntil } from '@vercel/functions'
import { randomUUID } from 'node:crypto'
import { isValidStoragePath } from './pro-docs-draft.js'
import { ALLOWED_MEDIA_TYPES } from '../lib/juusetsu-generate.js'
import { checkAndCountRun } from '../lib/juusetsu-runs.js'
import { claimJobForStart, releaseJobClaim, runJob } from '../lib/juusetsu-job.js'

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

// 件数の上限（api/pro-docs-draft.js と同じ）
const MAX_FILES = 100

// 無料枠・作り直しの上限（api/pro-docs-draft.js と同じ読み方）
const FREE_LIMIT = Number.isFinite(Number(process.env.JUUSETSU_FREE_LIMIT))
  ? Number(process.env.JUUSETSU_FREE_LIMIT)
  : 1
const UNLIMITED_EMAILS = (process.env.JUUSETSU_UNLIMITED_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter((e) => e !== '')
const MAX_REGENERATE = Number.isFinite(Number(process.env.JUUSETSU_MAX_REGENERATE))
  ? Number(process.env.JUUSETSU_MAX_REGENERATE)
  : 10

// 返事を返した後も、裏で g1 から最後のグループまで作り続けるため 800秒（Vercel Pro の上限）にする
export const config = { maxDuration: 800 }

/**
 * Vercel Serverless Function: POST /api/pro-docs-start
 * AI重説ドラフトの生成を受け付ける（サーバーで最後まで作る入口）。
 * 認証 → 入力と書類の path のチェック → juusetsu_jobs の行を取る → 回数のチェック（取れたときだけ数える）
 * → すぐ 202 { runId } を返し、waitUntil で裏で GROUPS の順に作る。進み具合は /api/pro-docs-status で聞く。
 * 受け付ける body：{ address, propertyType, ageYears, runId, files, referenceFiles, referenceMode }（/api/pro-docs-draft と同じ形。group は使わない）
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) {
    return res.status(500).json({
      error: 'Server misconfiguration: ANTHROPIC_API_KEY is not set',
    })
  }

  let body = req.body
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body' })
    }
  }
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Request body is required' })
  }

  const { address, propertyType, ageYears, pdfs, files, runId, referenceFiles, referenceMode } = body

  // 認証ゲート（api/pro-docs-draft.js と同じ）
  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!token) {
    return res.status(401).json({ error: 'ログインが必要です', code: 'no_token' })
  }

  const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token)
  if (userErr || !userData || !userData.user) {
    return res.status(401).json({ error: 'ログインの有効期限が切れています', code: 'invalid_token' })
  }

  const userId = userData.user.id
  const userEmail = (userData.user.email || '').toLowerCase()

  if (typeof runId !== 'string' || runId === '') {
    return res.status(400).json({ error: 'runIdが必要です' })
  }

  if (typeof address !== 'string' || address.trim() === '') {
    return res.status(400).json({ error: '物件所在地は必須です' })
  }

  // 古い形の書類（base64 の pdfs）は受け付けない。書類は Storage に置いて path で送る
  if (Array.isArray(pdfs) && pdfs.length > 0) {
    return res.status(400).json({ error: '古い形式の書類は受け付けていません。書類を追加し直してください', code: 'pdfs_not_supported' })
  }

  const rawFiles = Array.isArray(files) ? files : []
  const rawReferenceFiles = Array.isArray(referenceFiles) ? referenceFiles : []
  // 参考重説の区分。参考重説があるのに区分が正しくなければ、写す項目が少ない安全な方（別の部屋）として扱う
  const safeReferenceMode =
    referenceMode === 'same_room' || referenceMode === 'other_room' ? referenceMode : 'other_room'

  if (rawFiles.length + rawReferenceFiles.length > MAX_FILES) {
    return res.status(400).json({ error: '書類のページ数が多すぎます（画像化したページを含めて最大100件）' })
  }

  for (const f of rawFiles.concat(rawReferenceFiles)) {
    const ok =
      f &&
      typeof f === 'object' &&
      isValidStoragePath(f.path, userId) &&
      typeof f.mediaType === 'string' &&
      ALLOWED_MEDIA_TYPES.indexOf(f.mediaType) !== -1
    if (!ok) {
      return res.status(400).json({ error: '書類の指定が正しくありません' })
    }
  }

  // ジョブが使う入力（書類は path だけ）。裏の処理と再開は、ここに入れたものだけで作る
  const request = {
    address: address,
    propertyType: propertyType,
    ageYears: ageYears,
    files: rawFiles,
    referenceFiles: rawReferenceFiles,
    referenceMode: safeReferenceMode,
  }

  // ジョブの行を取る（二度押し・動いている最中なら 409。回数は数えない）
  const workerToken = randomUUID()
  const claim = await claimJobForStart({
    supabaseAdmin: supabaseAdmin,
    runId: runId,
    userId: userId,
    request: request,
    workerToken: workerToken,
    nowMs: Date.now(),
  })
  if (!claim.ok) {
    return res.status(claim.status).json(claim.body)
  }

  // 回数のチェック。受付は「g1 を呼んだとき」と同じ扱い（新規なら無料枠、同じ runId なら作り直しとして数える）
  const counted = await checkAndCountRun({
    supabaseAdmin: supabaseAdmin,
    runId: runId,
    userId: userId,
    userEmail: userEmail,
    address: address,
    propertyType: propertyType,
    group: 'g1',
    freeLimit: FREE_LIMIT,
    unlimitedEmails: UNLIMITED_EMAILS,
    maxRegenerate: MAX_REGENERATE,
  })
  if (!counted.ok) {
    // 数えられなかったので、取ったジョブの行を元に戻す
    await releaseJobClaim({
      supabaseAdmin: supabaseAdmin,
      runId: runId,
      workerToken: workerToken,
      created: claim.created,
      previous: claim.previous,
    })
    return res.status(counted.status).json(counted.body)
  }

  // 裏で最後まで作る。waitUntil には Promise を渡す（関数を渡すと何もしない）
  waitUntil(
    runJob({
      supabaseAdmin: supabaseAdmin,
      apiKey: apiKey,
      fetchImpl: fetch,
      runId: runId,
      workerToken: workerToken,
    }).catch((e) => {
      console.error('[pro-docs-start] runJob failed', { runId: runId, message: e && e.message ? e.message : String(e) })
    })
  )

  return res.status(202).json({ runId: runId, status: 'queued' })
}
