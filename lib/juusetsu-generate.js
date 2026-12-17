/**
 * AI重説ドラフトの「1グループをAIに作らせる部分」の共通部品。
 * api/pro-docs-draft.js から、Storage から書類を取り出す所・添付ブロックを作る所・プロンプトを組み立てる所・
 * Anthropic を呼ぶ所・ai_usage_events に記録する所を、書き方を変えずに移したもの。
 * サーバー専用（Buffer・service_role のクライアント・APIキーを扱う）。src/（ブラウザ）から import しないこと。
 * supabaseAdmin・apiKey・fetchImpl は呼び出し側から渡す（ここでは createClient も process.env も使わない）。
 * res には触らず、ブラウザに返す status と JSON（body）を返す。
 */
import { buildGroupSchema, COMMON_SYSTEM_PROMPT } from './juusetsu-schema.js'

// 後から1行で変更できるようにここへ集約する
export const MODEL = 'claude-sonnet-4-6'
const MAX_TOKENS = 3000
// 参考重説が入ると g4（建物・管理）の返答が4000を超えて途中で切れることがあったため8000にする
const MAX_TOKENS_GROUP = 8000
export const ALLOWED_MEDIA_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]
// Storage 経由（files）で受け取る書類の置き場所と、取り出した元のバイト数の合計の上限
const STORAGE_BUCKET = 'juusetsu-docs'
const MAX_STORAGE_TOTAL_BYTES = 20 * 1024 * 1024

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
 * Storage 経由の書類（files）と参考重説（referenceFiles）を、1件ずつ順に取り出して base64 にする。
 * 書類は validPdfs（pdfs で受け取った書類）の後ろにつなぎ、参考重説は validReferenceFiles に分けて持つ。
 * path・形式のチェックは呼び出し側（api/pro-docs-draft.js）で済ませてから呼ぶこと。
 * 失敗したときは { ok: false, status, body }（ブラウザに返す status と JSON）を返す。
 */
export async function loadStorageDocuments({ supabaseAdmin, files: rawFiles, referenceFiles: rawReferenceFiles, validPdfs }) {
  const validReferenceFiles = []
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
      return { ok: false, status: 400, body: { error: '書類の読み込みに失敗しました。もう一度書類を追加してください' } }
    }
    const buffer = Buffer.from(await blob.arrayBuffer())
    storageBytes = storageBytes + buffer.length
    if (storageBytes > MAX_STORAGE_TOTAL_BYTES) {
      return { ok: false, status: 400, body: { error: '書類の合計サイズが上限（20MB）を超えています' } }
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
  return { ok: true, validPdfs: validPdfs, validReferenceFiles: validReferenceFiles }
}

/**
 * Anthropic に送る中身（anthropicBody）を組み立てる。外への通信はしない。
 * group を指定したときに、その物件種別に該当するカテゴリがなければ { skipped: true } を返す。
 * referenceMode は呼び出し側で確かめ済みの値（same_room / other_room）を渡す。
 */
export function buildAnthropicRequest({ address, propertyType, ageYears, group, validPdfs, validReferenceFiles, referenceMode: safeReferenceMode }) {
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
      return { skipped: true }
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

  return { skipped: false, isGroupMode: isGroupMode, anthropicBody: anthropicBody }
}

/**
 * Anthropic を呼び、使った量を ai_usage_events に記録する。
 * ブラウザに返す status と body（今までの /api/pro-docs-draft の返事そのもの）と、Anthropic の返事（data）を返す。
 * signal（AbortController の signal）は打ち切り用で、渡されたときだけ fetch に付ける（送る url・headers・body は変わらない）。
 */
export async function callAnthropicAndRecord({ supabaseAdmin, apiKey, anthropicBody, isGroupMode, group, fetchImpl, signal }) {
  const anthropicRes = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(anthropicBody),
    ...(signal ? { signal: signal } : {}),
  })

  const data = await anthropicRes.json().catch(() => ({}))

  if (!anthropicRes.ok) {
    const msg =
      data?.error?.message != null
        ? String(data.error.message)
        : 'Claude API request failed'
    return { status: anthropicRes.status, body: { error: msg }, data: data }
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
    return { status: 502, body: { error: 'AIの返答が長すぎて途中で切れました。もう一度お試しください', code: 'max_tokens' }, data: data }
  }

  return { status: 200, data: data, body: {
    text,
    usage: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cache_creation_input_tokens: cacheCreationInputTokens,
      cache_read_input_tokens: cacheReadInputTokens,
    },
  } }
}

/**
 * 1グループ分を作る。Storage から1件ずつ取り出す → 組み立てる（該当カテゴリがなければ skipped）→ Anthropic を呼んで記録する、の順。
 * この順番は今までの /api/pro-docs-draft と同じ（skipped のグループでも先に書類を取り出す）。
 * 返すのは、ブラウザに返す status と body。
 */
export async function generateGroup({ supabaseAdmin, apiKey, fetchImpl, address, propertyType, ageYears, group, validPdfs, files, referenceFiles, referenceMode }) {
  const loaded = await loadStorageDocuments({
    supabaseAdmin: supabaseAdmin,
    files: files,
    referenceFiles: referenceFiles,
    validPdfs: validPdfs,
  })
  if (!loaded.ok) {
    return { status: loaded.status, body: loaded.body }
  }
  const built = buildAnthropicRequest({
    address: address,
    propertyType: propertyType,
    ageYears: ageYears,
    group: group,
    validPdfs: loaded.validPdfs,
    validReferenceFiles: loaded.validReferenceFiles,
    referenceMode: referenceMode,
  })
  if (built.skipped) {
    return { status: 200, body: { text: null, skipped: true } }
  }
  const result = await callAnthropicAndRecord({
    supabaseAdmin: supabaseAdmin,
    apiKey: apiKey,
    anthropicBody: built.anthropicBody,
    isGroupMode: built.isGroupMode,
    group: group,
    fetchImpl: fetchImpl,
  })
  return { status: result.status, body: result.body }
}
