import { createClient } from '@supabase/supabase-js'
import { GROUPS } from '../lib/juusetsu-schema.js'

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
)

const JOBS_TABLE = 'juusetsu_jobs'
// 一覧に出す件数
const LIST_LIMIT = 10
// 一覧の要約を作るのに読む列（draft・error・worker_token は読まない）
const LIST_COLUMNS = 'id, status, request, groups_done, failed_groups, created_at, updated_at'

// 1件の要約。住所・物件種別は request から取り、書類の一覧などほかの中身は返さない
function summarize(row) {
  const request = row.request && typeof row.request === 'object' ? row.request : {}
  return {
    runId: row.id,
    status: row.status,
    address: typeof request.address === 'string' ? request.address : '',
    propertyType: typeof request.propertyType === 'string' ? request.propertyType : '',
    groupsDone: Array.isArray(row.groups_done) ? row.groups_done.length : 0,
    groupsTotal: GROUPS.length,
    failedCount: Array.isArray(row.failed_groups) ? row.failed_groups.length : 0,
    created_at: row.created_at || null,
    updated_at: row.updated_at || null,
  }
}

/**
 * Vercel Serverless Function: GET /api/pro-docs-list
 * AI重説ドラフトの、本人の最近の生成（juusetsu_jobs）を created_at の新しい順に最大10件、要約だけ返す。
 * service_role で読むので、必ず user_id で本人の行に絞る。
 */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // 認証ゲート（api/pro-docs-status.js と同じ）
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

  const { data, error } = await supabaseAdmin
    .from(JOBS_TABLE)
    .select(LIST_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(LIST_LIMIT)
  if (error) {
    return res.status(500).json({ error: '最近の生成の読み込みに失敗しました' })
  }

  const rows = Array.isArray(data) ? data : []
  return res.status(200).json({ runs: rows.map(summarize) })
}
