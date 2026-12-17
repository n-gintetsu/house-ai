import { createClient } from '@supabase/supabase-js'
import { waitUntil } from '@vercel/functions'
import { randomUUID } from 'node:crypto'
import { GROUPS } from '../lib/juusetsu-schema.js'
import { readJob, isStaleJob, claimStaleJob, runJob, decodeJobError } from '../lib/juusetsu-job.js'

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

// 止まった生成を見つけたら、ここから waitUntil で続きを作るため 800秒（Vercel Pro の上限）にする
export const config = { maxDuration: 800 }

// GET の query から runId を取る（req.query がないときは URL から読む）
function readRunId(req) {
  if (req.query && typeof req.query.runId === 'string') return req.query.runId
  try {
    const url = new URL(req.url || '', 'http://localhost')
    return url.searchParams.get('runId') || ''
  } catch (e) {
    return ''
  }
}

// 受付のときの入力（開き直しで画面に戻すため）。返すのは決まった項目だけにし、書類は name・path・mediaType だけにする
// （worker_token・user_id などのジョブの内側の値は返さない）
function publicRequest(request) {
  if (!request || typeof request !== 'object') return null
  const pickFiles = (list) => (Array.isArray(list) ? list : [])
    .filter((f) => f && typeof f === 'object')
    .map((f) => ({ name: f.name, path: f.path, mediaType: f.mediaType }))
  return {
    address: request.address,
    propertyType: request.propertyType,
    ageYears: request.ageYears,
    files: pickFiles(request.files),
    referenceFiles: pickFiles(request.referenceFiles),
    referenceMode: request.referenceMode,
  }
}

/**
 * Vercel Serverless Function: GET /api/pro-docs-status?runId=...
 * AI重説ドラフトの生成の進み具合を返す。本人の行だけ（本人以外の runId は 404）。
 * status が queued／running のまま heartbeat_at が10分以上前の行は止まったとみなし、持ち主を取り直して、
 * 終わったグループの続きから waitUntil で再開する。
 */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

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

  const runId = readRunId(req)
  if (typeof runId !== 'string' || runId === '') {
    return res.status(400).json({ error: 'runIdが必要です' })
  }

  let row
  try {
    row = await readJob({ supabaseAdmin: supabaseAdmin, runId: runId, userId: userId })
  } catch (e) {
    return res.status(500).json({ error: '生成の状況の確認に失敗しました' })
  }
  if (!row) {
    return res.status(404).json({ error: '生成が見つかりません', code: 'not_found' })
  }

  // 止まった行なら、持ち主を取り直して続きから再開する
  let resumed = false
  const nowMs = Date.now()
  if (isStaleJob(row, nowMs)) {
    const apiKey = process.env.ANTHROPIC_API_KEY
    if (!apiKey) {
      console.error('[pro-docs-status] ANTHROPIC_API_KEY がないため再開できません', { runId: runId })
    } else {
      const workerToken = randomUUID()
      let claimed = false
      try {
        claimed = await claimStaleJob({ supabaseAdmin: supabaseAdmin, row: row, workerToken: workerToken, nowMs: nowMs })
      } catch (e) {
        console.error('[pro-docs-status] 再開の準備に失敗しました', { runId: runId, message: e && e.message ? e.message : String(e) })
      }
      if (claimed) {
        resumed = true
        // waitUntil には Promise を渡す（関数を渡すと何もしない）
        waitUntil(
          runJob({
            supabaseAdmin: supabaseAdmin,
            apiKey: apiKey,
            fetchImpl: fetch,
            runId: runId,
            workerToken: workerToken,
          }).catch((e) => {
            console.error('[pro-docs-status] runJob failed', { runId: runId, message: e && e.message ? e.message : String(e) })
          })
        )
      }
    }
  }

  const groupsDone = Array.isArray(row.groups_done) ? row.groups_done : []
  return res.status(200).json({
    runId: row.id,
    status: resumed ? 'running' : row.status,
    current_group: row.current_group || null,
    groups_done: groupsDone,
    failed_groups: Array.isArray(row.failed_groups) ? row.failed_groups : [],
    progress: { done: groupsDone.length, total: GROUPS.length },
    draft: row.draft || null,
    error: decodeJobError(row.error),
    resumed: resumed,
    updated_at: row.updated_at || null,
    request: publicRequest(row.request),
  })
}
