import { createClient } from '@supabase/supabase-js'
import { timingSafeEqual } from 'node:crypto'

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

// 読むだけの関数を3つ呼んで、記録を1行入れるだけなので短くてよい
export const config = { maxDuration: 60 }

// 今回は試し運転だけ（数えて記録するだけで、何も消さない・書き換えない）
const MODE = 'dry_run'
const LOG_TABLE = 'juusetsu_cleanup_log'
const MESSAGE_MAX = 200

// Authorization ヘッダーが `Bearer ${CRON_SECRET}` と完全に一致するか。
// timingSafeEqual は長さが違うと例外を投げるため、先に長さを比べる
function isAuthorized(req) {
  const secret = process.env.CRON_SECRET
  if (typeof secret !== 'string' || secret === '') return false
  const header = req.headers && typeof req.headers.authorization === 'string' ? req.headers.authorization : ''
  const expected = Buffer.from('Bearer ' + secret)
  const actual = Buffer.from(header)
  if (actual.length !== expected.length) return false
  return timingSafeEqual(actual, expected)
}

function shortMessage(err) {
  const msg = err && typeof err.message === 'string' ? err.message : String(err)
  return msg.slice(0, MESSAGE_MAX)
}

// rpc を1つ呼ぶ。失敗しても止めず、errors に { step, message } を入れて空の配列を返す
async function callRpc(step, fn, args, errors) {
  try {
    const { data, error } = await supabaseAdmin.rpc(fn, args)
    if (error) {
      errors.push({ step: step, message: shortMessage(error) })
      return []
    }
    return Array.isArray(data) ? data : []
  } catch (e) {
    errors.push({ step: step, message: shortMessage(e) })
    return []
  }
}

/**
 * Vercel Cron: GET /api/juusetsu-cleanup（毎日 18:00 UTC ＝ 日本時間 3:00）
 * AI重説の30日自動削除の試し運転。消す予定の下書き・書類・住所を数えて juusetsu_cleanup_log に1行記録するだけ。
 * 削除・更新は一切しない。応答には件数だけを返す（ID・住所・ファイル名は返さない・console にも出さない）
 */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')

  // 認証（CRON_SECRET が未設定、または一致しなければ何もしない）
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unauthorized' })
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const errors = []

  const jobs = await callRpc('jobs', 'juusetsu_cleanup_job_candidates', { p_limit: 10, p_days: 30 }, errors)
  const files = await callRpc('files', 'juusetsu_cleanup_unused_files', { p_limit: 50, p_days: 31 }, errors)
  const runs = await callRpc('runs', 'juusetsu_cleanup_run_candidates', { p_limit: 50, p_days: 30 }, errors)

  const pickText = (list, key, max) => list
    .map((row) => (row && typeof row[key] === 'string' ? row[key] : ''))
    .filter((v) => v !== '')
    .slice(0, max)

  const sampleRunIds = pickText(jobs, 'run_id', 10).concat(pickText(runs, 'run_id', 10))
  const sampleFilePaths = pickText(files, 'file_name', 20)

  const summary = {
    mode: MODE,
    jobs_planned: jobs.length,
    files_planned: files.length,
    runs_planned: runs.length,
    errors_count: errors.length,
  }

  const { error: logErr } = await supabaseAdmin.from(LOG_TABLE).insert({
    mode: MODE,
    jobs_planned: summary.jobs_planned,
    files_planned: summary.files_planned,
    runs_planned: summary.runs_planned,
    sample_run_ids: sampleRunIds,
    sample_file_paths: sampleFilePaths,
    errors: errors,
    finished_at: new Date().toISOString(),
  })
  if (logErr) {
    // 失敗の詳細（details）には入れようとした行が含まれることがあるため、code だけを出す
    console.error('[juusetsu-cleanup] log insert failed', { code: logErr.code || null })
    return res.status(500).json({ error: 'log_insert_failed' })
  }

  return res.status(200).json(summary)
}
