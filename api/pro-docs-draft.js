import { createClient } from '@supabase/supabase-js'
import { buildGroupSchema, COMMON_SYSTEM_PROMPT } from '../lib/juusetsu-schema.js'

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

// 後から1行で変更できるようにここへ集約する
const MODEL = 'claude-sonnet-4-6'
const MAX_TOKENS = 3000
// 参考重説が入ると g4（建物・管理）の返答が4000を超えて途中で切れることがあったため8000にする
const MAX_TOKENS_GROUP = 8000
const MAX_FILES = 100
const ALLOWED_MEDIA_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]
const MAX_TOTAL_BASE64_CHARS = 4300000
// Storage 経由（files）で受け取る書類の置き場所と、取り出した元のバイト数の合計の上限
const STORAGE_BUCKET = 'juusetsu-docs'
const MAX_STORAGE_TOTAL_BYTES = 20 * 1024 * 1024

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
 * 重説ドラフト生成用のシステムプロンプト。
 * 汎用利用させないため文言はサーバー側に固定する（/api/claude のような自由入力は受け付けない）。
 */
function buildSystemPrompt(address, propertyType, ageYears, pdfCount) {
  return `あなたは不動産取引の重要事項説明書作成を支援するAIアシスタントです。
プロの宅建士・不動産業者向けに重要事項説明書のドラフトを生成してください。
以下の情報を元に分析し、必ず以下のJSON形式のみで返答してください。前後に説明文は不要です。

物件所在地: ${address}
物件種別: ${propertyType}
築年数: ${ageYears || '不明'}
アップロード書類数: ${pdfCount}件

重要：
- 確認できた項目はstatusを"ai_filled"に設定
- 推定・参考値の項目はstatusを"requires_check"に設定
- AIで判断不可の項目はstatusを"attorney_required"に設定
- cautionがある場合のみ文字列、ない場合はnull

JSON形式:
{
  "meta": { "confidence": 数値0-100, "warnings": [文字列配列] },
  "property_info": { "address": "文字列", "structure": "文字列", "floor_area": "文字列", "built_year": "文字列", "status": "ai_filled|requires_check", "caution": null或いは文字列 },
  "rights": { "owner": "文字列", "mortgage": "文字列", "status": "requires_check|attorney_required", "caution": null或いは文字列 },
  "zoning": { "use_district": "文字列", "building_coverage": "文字列", "floor_area_ratio": "文字列", "status": "ai_filled|requires_check", "caution": null或いは文字列 },
  "hazard": { "flood": "文字列", "landslide": "文字列", "tsunami": "文字列", "status": "requires_check", "caution": null或いは文字列 },
  "road_access": { "frontage": "文字列", "road_type": "文字列", "setback": "文字列", "status": "requires_check", "caution": null或いは文字列 },
  "management": { "fee": "文字列", "repair_fund": "文字列", "arrears": "文字列", "manager": "文字列", "status": "requires_check|attorney_required", "caution": null或いは文字列 },
  "restrictions": { "pet": "文字列", "renovation": "文字列", "other": "文字列", "status": "requires_check", "caution": null或いは文字列 },
  "transaction": { "price": "文字列", "deposit": "文字列", "payment": "文字列", "status": "attorney_required", "caution": "取引当事者間で決定してください。AIは入力できません。" },
  "attorney_note": "宅建士による最終確認・署名・押印が必ず必要です。本ドラフトは参考資料であり、法的効力はありません。"
}

添付されたPDFの内容から読み取れた項目は必ずstatusを"ai_filled"にし、実際に読み取った値を記載してください。PDFに記載がない項目を推測で埋めないでください。`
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

  // Storage 経由の書類：先にすべての指定を確かめてから、順に取り出して base64 にし、pdfs の書類の後ろにつなぐ
  // 参考重説も同じ確かめ方をし、件数と合計サイズは書類と合わせて数える
  const validReferenceFiles = []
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

    let storageBytes = 0
    const allStorageFiles = rawFiles.concat(rawReferenceFiles)
    for (let i = 0; i < allStorageFiles.length; i++) {
      const f = allStorageFiles[i]
      // 書類の後ろに参考重説が並ぶ。参考重説は validReferenceFiles に分けて持つ
      const isReference = i >= rawFiles.length
      const { data: blob, error: downloadErr } = await supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .download(f.path)
      if (downloadErr || !blob) {
        return res.status(400).json({ error: '書類の読み込みに失敗しました。もう一度書類を追加してください' })
      }
      const buffer = Buffer.from(await blob.arrayBuffer())
      storageBytes = storageBytes + buffer.length
      if (storageBytes > MAX_STORAGE_TOTAL_BYTES) {
        return res.status(400).json({ error: '書類の合計サイズが上限（20MB）を超えています' })
      }
      const entry = {
        name: typeof f.name === 'string' ? f.name : '',
        data: buffer.toString('base64'),
        mediaType: f.mediaType,
      }
      if (isReference) {
        validReferenceFiles.push(entry)
      } else {
        validPdfs.push(entry)
      }
    }
  }

  const safePropertyType =
    typeof propertyType === 'string' && propertyType !== ''
      ? propertyType
      : '不明'
  const safeAgeYears =
    typeof ageYears === 'string' || typeof ageYears === 'number'
      ? ageYears
      : ''

  // group 指定時はグループ単位の生成。未指定なら従来どおり全体を1回で生成する。
  const isGroupMode = typeof group === 'string' && group !== ''
  let groupSchema = null
  if (isGroupMode) {
    groupSchema = buildGroupSchema(group, safePropertyType)
    if (!groupSchema) {
      // その物件種別に該当カテゴリが無いグループはAIを呼ばずにスキップする
      return res.status(200).json({ text: null, skipped: true })
    }
  }

  // 書類1件を、AIに渡す添付ブロック（PDF は document、画像は image）にする
  const toAttachmentBlock = (f) => {
    if (f.mediaType === 'application/pdf') {
      return {
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: f.data,
        },
      }
    }
    return {
      type: 'image',
      source: {
        type: 'base64',
        media_type: f.mediaType,
        data: f.data,
      },
    }
  }

  // 公式ドキュメントの推奨どおり、添付ブロックをテキストより前に置く
  // 参考重説があるときは、参考重説 → 今回の書類 の順に並べ、それぞれの直前に固定の見出しの文章を置く。
  // 見出しはキャッシュの区切りより前に入るため、毎回同じ文言にする（可変の情報を入れない）
  const hasReference = validReferenceFiles.length > 0
  const content = []
  if (hasReference) {
    content.push({ type: 'text', text: 'ここから参考重説（過去に作成された重要事項説明書）です。' })
    for (const f of validReferenceFiles) {
      content.push(toAttachmentBlock(f))
    }
    if (validPdfs.length > 0) {
      content.push({ type: 'text', text: 'ここから今回の取引のために取得した書類です。' })
    }
  }
  for (const f of validPdfs) {
    content.push(toAttachmentBlock(f))
  }
  // グループ生成時は最後の添付ブロック（PDF・画像を問わない）にキャッシュの区切りを置く。
  // ここを間違えるとプロンプトキャッシュが効かずコストが跳ねる。
  if (isGroupMode && content.length > 0) {
    content[content.length - 1].cache_control = { type: 'ephemeral' }
  }

  const toFileNames = (list) => list
    .map((f) => {
      const name = typeof f.name === 'string' && f.name !== '' ? f.name : '名称不明'
      return f.mediaType === 'application/pdf' ? name : name + '（画像）'
    })
    .join('、')
  const fileNames = toFileNames(validPdfs)

  // 参考重説があるときだけ、件数・ファイル名と区分の行を足す（キャッシュの区切りより後ろの文章なので可変でよい）
  const referenceNames = toFileNames(validReferenceFiles)
  const referenceLines = hasReference
    ? `
参考重説: ${validReferenceFiles.length}件${referenceNames ? `（${referenceNames}）` : ''}
参考重説の区分: ${safeReferenceMode === 'same_room' ? '同じ部屋の過去の重説' : '同じマンションの別の部屋の重説'}`
    : ''

  const propertyLines = `物件所在地: ${address}
物件種別: ${safePropertyType}
築年数: ${safeAgeYears || '不明'}
添付書類: ${validPdfs.length}件${fileNames ? `（${fileNames}）` : ''}${referenceLines}`

  content.push({
    type: 'text',
    text: isGroupMode
      ? `${propertyLines}

添付のPDFを読み取り、以下のカテゴリについて重要事項説明書のドラフトをJSON形式で生成してください。

${groupSchema}`
      : `${propertyLines}

添付のPDFを読み取り、重要事項説明書のドラフトをJSON形式で生成してください。`,
  })

  const anthropicBody = {
    model: MODEL,
    max_tokens: isGroupMode ? MAX_TOKENS_GROUP : MAX_TOKENS,
    // 書類から値を写す作業なので、答えのばらつきを抑えるため 0 にする。API version 2026-10-21 以降や Claude 4.7 以降のモデルに上げるときは、temperature を送ると 400 エラーになるので、この行を消すこと
    temperature: 0,
    // グループ生成時はキャッシュを効かせるため可変情報を含まない共通プロンプトを使う
    system: isGroupMode
      ? COMMON_SYSTEM_PROMPT
      : buildSystemPrompt(
          address,
          safePropertyType,
          safeAgeYears,
          validPdfs.length
        ),
    messages: [{ role: 'user', content }],
  }

  const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(anthropicBody),
  })

  const data = await anthropicRes.json().catch(() => ({}))

  if (!anthropicRes.ok) {
    const msg =
      data?.error?.message != null
        ? String(data.error.message)
        : 'Claude API request failed'
    return res.status(anthropicRes.status).json({ error: msg })
  }

  const contentOut = Array.isArray(data?.content) ? data.content : []
  const text = contentOut
    .filter((c) => c?.type === 'text' && typeof c?.text === 'string')
    .map((c) => c.text)
    .join('')

  const usage = (data && data.usage) || {}
  const inputTokens = 'input_tokens' in usage ? usage.input_tokens : null
  const outputTokens = 'output_tokens' in usage ? usage.output_tokens : null
  const cacheCreationInputTokens = 'cache_creation_input_tokens' in usage ? usage.cache_creation_input_tokens : null
  const cacheReadInputTokens = 'cache_read_input_tokens' in usage ? usage.cache_read_input_tokens : null

  try {
    await supabaseAdmin.from('ai_usage_events').insert({
      source_tool: 'main',
      feature: isGroupMode ? 'pro_docs_draft_' + group : 'pro_docs_draft',
      model: MODEL,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cache_creation_input_tokens: cacheCreationInputTokens,
      cache_read_input_tokens: cacheReadInputTokens,
    })
  } catch (e) {
    console.error('[ai_usage_events] insert failed:', e)
  }

  // 返答が max_tokens で途中で切れた場合は、壊れた JSON を成功として返さずエラーにする（使った分は上で記録済み）
  if (data && data.stop_reason === 'max_tokens') {
    return res.status(502).json({ error: 'AIの返答が長すぎて途中で切れました。もう一度お試しください', code: 'max_tokens' })
  }

  return res.status(200).json({
    text,
    usage: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cache_creation_input_tokens: cacheCreationInputTokens,
      cache_read_input_tokens: cacheReadInputTokens,
    },
  })
}
