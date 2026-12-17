import { createClient } from '@supabase/supabase-js'
import { ALLOWED_MEDIA_TYPES, generateGroup } from '../lib/juusetsu-generate.js'

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

// 後から1行で変更できるようにここへ集約する
const MAX_FILES = 100
const MAX_TOTAL_BASE64_CHARS = 4300000

// 無料枠。1回の生成は g1〜g5 の5回呼び出しになるため、runId 単位で数える。
const FREE_LIMIT = Number.isFinite(Number(process.env.JUUSETSU_FREE_LIMIT))
  ? Number(process.env.JUUSETSU_FREE_LIMIT)
  : 1
const UNLIMITED_EMAILS = (process.env.JUUSETSU_UNLIMITED_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter((e) => e !== '')
// 作り直しの上限。作り直しは必ず g1 から始まるため、g1 のときだけ数える。
const MAX_REGENERATE = Number.isFinite(Number(process.env.JUUSETSU_MAX_REGENERATE))
  ? Number(process.env.JUUSETSU_MAX_REGENERATE)
  : 10

// PDF解析と項目の増加で60秒を超えることがあるため300秒にする
export const config = { maxDuration: 300 }

/**
 * Storage のパスが「{userId}/{runId}/{英数字・-・_}.{pdf|jpg|jpeg|png|webp}」の形式（ASCII のみ）で、
 * 先頭のフォルダがログイン中のユーザーの ID と一致するかを確かめる。
 * 「.」はファイル名と拡張子の区切りにしか使えないため、「../」などは通らない。
 */
export function isValidStoragePath(path, userId) {
  if (typeof path !== 'string' || typeof userId !== 'string' || userId === '') return false
  const m = path.match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)\.(pdf|jpg|jpeg|png|webp)$/)
  if (!m) return false
  return m[1] === userId
}

/**
 * Vercel Serverless Function: POST /api/pro-docs-draft
 * AI重説ドラフト生成の専用エンドポイント。PDFを document ブロックとして Claude へ渡す。
 * ANTHROPIC_API_KEY はサーバー環境変数のみで参照（クライアントに露出しない）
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

  const { address, propertyType, ageYears, pdfs, files, group, runId, referenceFiles, referenceMode } = body

  // 認証ゲート（admin系APIと同じ流儀）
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

  // 5) 回数チェック。同一 runId の2回目以降（g2〜g5）は継続中の生成として通す。
  const { data: runRows, error: runErr } = await supabaseAdmin
    .from('juusetsu_runs')
    .select('id, user_id, regenerate_count')
    .eq('id', runId)
    .limit(1)

  if (runErr) {
    return res.status(500).json({ error: '生成回数の確認に失敗しました' })
  }

  const existingRun = runRows && runRows.length > 0 ? runRows[0] : null

  if (existingRun) {
    if (existingRun.user_id !== userId) {
      return res.status(403).json({ error: '不正なリクエストです' })
    }
    // 作り直し（既存 runId で g1 から再開）のときだけ加算する。g2〜g5 と group 未指定は対象外。
    if (group === 'g1' && UNLIMITED_EMAILS.indexOf(userEmail) === -1) {
      const regenerated = Number(existingRun.regenerate_count) || 0
      if (regenerated >= MAX_REGENERATE) {
        return res.status(403).json({
          error: '作り直しの上限に達しました',
          code: 'regenerate_limit',
          used: regenerated,
          limit: MAX_REGENERATE,
        })
      }
      const { error: regenErr } = await supabaseAdmin
        .from('juusetsu_runs')
        .update({ regenerate_count: regenerated + 1 })
        .eq('id', runId)
      if (regenErr) {
        return res.status(500).json({ error: '生成回数の確認に失敗しました' })
      }
    }
  } else {
    // 新規生成
    if (UNLIMITED_EMAILS.indexOf(userEmail) === -1) {
      const { count, error: countErr } = await supabaseAdmin
        .from('juusetsu_runs')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)

      if (countErr) {
        return res.status(500).json({ error: '生成回数の確認に失敗しました' })
      }

      const used = count || 0
      if (used >= FREE_LIMIT) {
        return res.status(403).json({
          error: '無料でお試しいただける回数の上限に達しました',
          code: 'limit_reached',
          used: used,
          limit: FREE_LIMIT,
        })
      }
    }

    const { error: insertErr } = await supabaseAdmin.from('juusetsu_runs').insert({
      id: runId,
      user_id: userId,
      address: address,
      property_type: propertyType,
    })
    // 23505 = ユニーク制約違反。同時実行で既に入っている場合はそのまま続行する。
    if (insertErr && insertErr.code !== '23505') {
      return res.status(500).json({ error: '生成の記録に失敗しました' })
    }
  }

  const rawPdfs = Array.isArray(pdfs) ? pdfs : []
  // Storage 経由の書類（{ name, path, mediaType }）。送られていなければ空で、従来の pdfs だけの処理になる
  const rawFiles = Array.isArray(files) ? files : []
  // 参考重説（過去の重要事項説明書）。files と同じ形で、書類とは別に受け取る。送られていなければ空で、今までどおりの処理になる
  const rawReferenceFiles = Array.isArray(referenceFiles) ? referenceFiles : []
  // 参考重説の区分。参考重説があるのに区分が正しくなければ、写す項目が少ない安全な方（別の部屋）として扱う
  const safeReferenceMode =
    referenceMode === 'same_room' || referenceMode === 'other_room' ? referenceMode : 'other_room'

  if (rawPdfs.length + rawFiles.length + rawReferenceFiles.length > MAX_FILES) {
    return res.status(400).json({ error: '書類のページ数が多すぎます（画像化したページを含めて最大100件）' })
  }

  // data が文字列でない要素、および許可されていない形式の要素は無視する
  const validPdfs = rawPdfs
    .filter((f) => f && typeof f.data === 'string' && f.data.length > 0)
    .map((f) => {
      // mediaType 未指定は従来どおり PDF として扱う（後方互換）
      const mediaType =
        typeof f.mediaType === 'string' && f.mediaType !== ''
          ? f.mediaType
          : 'application/pdf'
      return { name: f.name, data: f.data, mediaType: mediaType }
    })
    .filter((f) => ALLOWED_MEDIA_TYPES.indexOf(f.mediaType) !== -1)

  let totalChars = 0
  for (const f of validPdfs) {
    totalChars = totalChars + f.data.length
  }
  if (totalChars > MAX_TOTAL_BASE64_CHARS) {
    return res.status(400).json({ error: 'PDFの合計サイズが上限を超えています' })
  }

  // Storage 経由の書類：先にすべての指定を確かめる（取り出して base64 にし、pdfs の書類の後ろにつなぐのは generateGroup の中で行う）
  // 参考重説も同じ確かめ方をし、件数と合計サイズは書類と合わせて数える
  if (rawFiles.length > 0 || rawReferenceFiles.length > 0) {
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
  }

  // ここから先（Storage から1件ずつ取り出す → 該当カテゴリがなければ skipped → Anthropic を呼んで ai_usage_events に記録する）は
  // lib/juusetsu-generate.js の generateGroup で行う。順番とブラウザへの返事の中身は今までと同じ
  const result = await generateGroup({
    supabaseAdmin: supabaseAdmin,
    apiKey: apiKey,
    fetchImpl: fetch,
    address: address,
    propertyType: propertyType,
    ageYears: ageYears,
    group: group,
    validPdfs: validPdfs,
    files: rawFiles,
    referenceFiles: rawReferenceFiles,
    referenceMode: safeReferenceMode,
  })
  return res.status(result.status).json(result.body)
}
