/**
 * AI重説ドラフトを、サーバーで g1 から最後のグループまで作る本体（ジョブ）。サーバー専用。src/ から import しないこと。
 * - 書類は、ジョブを始めたとき（再開のときも）に1回だけ Storage から取り出し、全グループで使い回す（再開のときは空の配列から取り出し直す）
 * - グループの順番・やり直しのルール・下書きの足し方は、src/ProDocsPage.jsx の generateDraft と同じ結果になるようにする
 * - juusetsu_jobs への書き込みは、毎回 worker_token が自分の値と一致することを条件にし、0件しか更新できなければその場で止まる
 * - process.env は読まない（apiKey などは呼び出し側の API が読んで渡す）
 */
import { GROUPS } from './juusetsu-schema.js'
import { loadStorageDocuments, buildAnthropicRequest, callAnthropicAndRecord } from './juusetsu-generate.js'
import { parseDraftText, mergeGroupResult, describeErrorMessage } from './juusetsu-parse.js'

export const JOBS_TABLE = 'juusetsu_jobs'
// status が queued／running のまま heartbeat_at がこれより古い行は、止まったとみなす
export const STALE_AFTER_MS = 10 * 60 * 1000
// Anthropic を呼ぶときの打ち切りまでの時間。打ち切ったら、やり直さない（今の 504 と同じ扱い）
export const ANTHROPIC_TIMEOUT_MS = 280 * 1000
// 自動のやり直しの待ち時間（1回目2秒、2回目8秒）。長さがそのまま最大のやり直し回数になる（src/ProDocsPage.jsx と同じ）
export const RETRY_WAITS = [2000, 8000]
export const RETRY_HTTP_STATUSES = [429, 500, 503, 529]
// 今のブラウザで、API から JSON の返事がないとき（関数が落ちた 500・時間切れの 504）に出る文
const DEFAULT_ERROR_MESSAGE = 'ドラフト生成に失敗しました'

const JOB_COLUMNS = 'id, user_id, status, current_group, groups_done, failed_groups, draft, error, request, confidences, worker_token, heartbeat_at, updated_at, created_at, expires_at'

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * error 列に入れる文字列を作る。{ status, code, message } を JSON の文字列にする。
 * message は今のブラウザ（describeApiError や JSON の読み取りの失敗）が出すのと同じ文にする。
 */
export function encodeJobError(err) {
  return JSON.stringify({
    status: err && typeof err.status === 'number' ? err.status : null,
    code: err && typeof err.code === 'string' && err.code !== '' ? err.code : null,
    message: err && typeof err.message === 'string' ? err.message : DEFAULT_ERROR_MESSAGE,
  })
}

/** error 列の文字列を { status, code, message } に戻す。読めなければ message にそのまま入れる。空なら null */
export function decodeJobError(text) {
  if (typeof text !== 'string' || text === '') return null
  try {
    const v = JSON.parse(text)
    if (v && typeof v === 'object') return v
  } catch (e) {
    // 下でそのまま返す
  }
  return { status: null, code: null, message: text }
}

/** 止まったとみなす行か（status が queued／running で、heartbeat_at が10分以上前） */
export function isStaleJob(row, nowMs) {
  if (!row || (row.status !== 'queued' && row.status !== 'running')) return false
  const t = Date.parse(row.heartbeat_at)
  if (!Number.isFinite(t)) return false
  return t < nowMs - STALE_AFTER_MS
}

/** ジョブの行（自分のものだけ）を読む。見つからなければ null */
export async function readJob({ supabaseAdmin, runId, userId }) {
  const { data, error } = await supabaseAdmin
    .from(JOBS_TABLE)
    .select(JOB_COLUMNS)
    .eq('id', runId)
    .eq('user_id', userId)
    .limit(1)
  if (error) throw error
  return Array.isArray(data) && data.length > 0 ? data[0] : null
}

/**
 * 受付：ジョブの行を取る。
 * - 行がなければ insert する（draft は空、confidences は []）
 * - 行があれば、終わっている（done／failed）か、止まっている（queued／running で heartbeat_at が10分以上前）ときだけ取り直す。
 *   作り直しなので draft は前のジョブのものを残し、進み具合・失敗したグループ・エラー・confidences は空に戻す
 *   （confidences は今のブラウザと同じく、生成のたびに空から集め直す）
 * - 動いている最中なら 409 already_running
 * 返すもの：{ ok: true, created, previous } か { ok: false, status, body }
 */
export async function claimJobForStart({ supabaseAdmin, runId, userId, request, workerToken, nowMs }) {
  const nowIso = new Date(nowMs).toISOString()
  const { error: insertErr } = await supabaseAdmin.from(JOBS_TABLE).insert({
    id: runId,
    user_id: userId,
    status: 'queued',
    current_group: null,
    groups_done: [],
    failed_groups: [],
    draft: null,
    error: null,
    request: request,
    confidences: [],
    worker_token: workerToken,
    heartbeat_at: nowIso,
    updated_at: nowIso,
  })
  if (!insertErr) {
    return { ok: true, created: true, previous: null }
  }
  // 23505 = ユニーク制約違反（同じ runId の行がすでにある）。それ以外は失敗
  if (insertErr.code !== '23505') {
    return { ok: false, status: 500, body: { error: '生成の受付に失敗しました' } }
  }

  const { data: rows, error: selectErr } = await supabaseAdmin
    .from(JOBS_TABLE)
    .select(JOB_COLUMNS)
    .eq('id', runId)
    .limit(1)
  if (selectErr || !Array.isArray(rows) || rows.length === 0) {
    return { ok: false, status: 500, body: { error: '生成の受付に失敗しました' } }
  }
  const previous = rows[0]
  if (previous.user_id !== userId) {
    return { ok: false, status: 403, body: { error: '不正なリクエストです' } }
  }

  const patch = {
    status: 'queued',
    current_group: null,
    groups_done: [],
    failed_groups: [],
    error: null,
    request: request,
    confidences: [],
    worker_token: workerToken,
    heartbeat_at: nowIso,
    updated_at: nowIso,
  }
  // 1) 終わっている行を取り直す
  const { data: doneRows, error: doneErr } = await supabaseAdmin
    .from(JOBS_TABLE)
    .update(patch)
    .eq('id', runId)
    .eq('user_id', userId)
    .in('status', ['done', 'failed'])
    .select('id')
  if (doneErr) {
    return { ok: false, status: 500, body: { error: '生成の受付に失敗しました' } }
  }
  if (Array.isArray(doneRows) && doneRows.length > 0) {
    return { ok: true, created: false, previous: previous }
  }
  // 2) 止まっている行を取り直す
  const staleIso = new Date(nowMs - STALE_AFTER_MS).toISOString()
  const { data: staleRows, error: staleErr } = await supabaseAdmin
    .from(JOBS_TABLE)
    .update(patch)
    .eq('id', runId)
    .eq('user_id', userId)
    .in('status', ['queued', 'running'])
    .lt('heartbeat_at', staleIso)
    .select('id')
  if (staleErr) {
    return { ok: false, status: 500, body: { error: '生成の受付に失敗しました' } }
  }
  if (Array.isArray(staleRows) && staleRows.length > 0) {
    return { ok: true, created: false, previous: previous }
  }
  return { ok: false, status: 409, body: { error: 'この生成はまだ動いています', code: 'already_running', runId: runId } }
}

/**
 * 受付で取った行を元に戻す（回数のチェックで 403／500 になったとき）。
 * 自分が insert した行は消し、取り直した行は取る前の値に戻す。どちらも worker_token が自分の値のときだけ
 */
export async function releaseJobClaim({ supabaseAdmin, runId, workerToken, created, previous }) {
  if (created) {
    const { error } = await supabaseAdmin
      .from(JOBS_TABLE)
      .delete()
      .eq('id', runId)
      .eq('worker_token', workerToken)
    if (error) console.error('[juusetsu-job] 受付の取り消しに失敗しました', { runId: runId, message: error.message })
    return
  }
  const { error } = await supabaseAdmin
    .from(JOBS_TABLE)
    .update({
      status: previous.status,
      current_group: previous.current_group,
      groups_done: previous.groups_done,
      failed_groups: previous.failed_groups,
      error: previous.error,
      request: previous.request,
      confidences: previous.confidences,
      worker_token: previous.worker_token,
      heartbeat_at: previous.heartbeat_at,
      updated_at: previous.updated_at,
    })
    .eq('id', runId)
    .eq('worker_token', workerToken)
  if (error) console.error('[juusetsu-job] 受付の取り消しに失敗しました', { runId: runId, message: error.message })
}

/**
 * 進み具合の API：止まった行の持ち主を取り直す。
 * 読んだときの worker_token のままで、まだ止まっている（heartbeat_at が10分以上前）ときだけ取り直せる。取れたら true
 */
export async function claimStaleJob({ supabaseAdmin, row, workerToken, nowMs }) {
  const nowIso = new Date(nowMs).toISOString()
  const staleIso = new Date(nowMs - STALE_AFTER_MS).toISOString()
  let query = supabaseAdmin
    .from(JOBS_TABLE)
    .update({ worker_token: workerToken, heartbeat_at: nowIso, updated_at: nowIso })
    .eq('id', row.id)
    .in('status', ['queued', 'running'])
    .lt('heartbeat_at', staleIso)
  query = typeof row.worker_token === 'string' ? query.eq('worker_token', row.worker_token) : query.is('worker_token', null)
  const { data, error } = await query.select('id')
  if (error) throw error
  return Array.isArray(data) && data.length > 0
}

/**
 * ジョブを動かす（受付からも、進み具合の API の再開からも呼ぶ）。
 * groups_done に入っているグループは飛ばし、残りを GROUPS の順に直列で作る。
 * 例外は外に出さない（最後に failed として書けるときは書く）。返すもの：{ result: 'done' | 'failed' | 'lost' }
 */
export async function runJob(opts) {
  try {
    return await runJobInner(opts)
  } catch (e) {
    console.error('[juusetsu-job] ジョブが途中で失敗しました', { runId: opts.runId, message: e && e.message ? e.message : String(e) })
    try {
      const nowIso = new Date((opts.now || Date.now)()).toISOString()
      await opts.supabaseAdmin
        .from(JOBS_TABLE)
        .update({
          status: 'failed',
          error: encodeJobError({ status: 500, code: null, message: DEFAULT_ERROR_MESSAGE }),
          heartbeat_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', opts.runId)
        .eq('worker_token', opts.workerToken)
    } catch (e2) {
      // 書けなければ、止まった行として進み具合の API が見つけて再開する
    }
    return { result: 'failed' }
  }
}

async function runJobInner({ supabaseAdmin, apiKey, fetchImpl, runId, workerToken, sleep, timeoutMs, now, setTimer, clearTimer }) {
  const doSleep = typeof sleep === 'function' ? sleep : defaultSleep
  const limitMs = typeof timeoutMs === 'number' ? timeoutMs : ANTHROPIC_TIMEOUT_MS
  const getNow = typeof now === 'function' ? now : Date.now
  const startTimer = typeof setTimer === 'function' ? setTimer : setTimeout
  const stopTimer = typeof clearTimer === 'function' ? clearTimer : clearTimeout

  // 自分が持ち主のときだけ書く。0件なら false（ほかの処理に取られたので止まる）
  const write = async (patch) => {
    const nowIso = new Date(getNow()).toISOString()
    const { data, error } = await supabaseAdmin
      .from(JOBS_TABLE)
      .update(Object.assign({}, patch, { heartbeat_at: nowIso, updated_at: nowIso }))
      .eq('id', runId)
      .eq('worker_token', workerToken)
      .select('id')
    if (error) throw error
    return Array.isArray(data) && data.length > 0
  }
  const lost = () => {
    console.error('[juusetsu-job] ほかの処理に持ち主を取られたため止まります', { runId: runId })
    return { result: 'lost' }
  }

  if (!(await write({ status: 'running' }))) return lost()

  const { data: rows, error: readErr } = await supabaseAdmin
    .from(JOBS_TABLE)
    .select(JOB_COLUMNS)
    .eq('id', runId)
    .eq('worker_token', workerToken)
    .limit(1)
  if (readErr) throw readErr
  if (!Array.isArray(rows) || rows.length === 0) return lost()
  const job = rows[0]
  const request = job.request && typeof job.request === 'object' ? job.request : {}
  let draft = job.draft
  let confidences = Array.isArray(job.confidences) ? job.confidences.slice() : []
  const groupsDone = Array.isArray(job.groups_done) ? job.groups_done.slice() : []
  const failedGroups = Array.isArray(job.failed_groups) ? job.failed_groups.slice() : []

  // 書類を1回だけ取り出す（再開のときも、空の配列から取り出し直す）
  let loaded
  try {
    loaded = await loadStorageDocuments({
      supabaseAdmin: supabaseAdmin,
      files: Array.isArray(request.files) ? request.files : [],
      referenceFiles: Array.isArray(request.referenceFiles) ? request.referenceFiles : [],
      validPdfs: [],
    })
  } catch (e) {
    loaded = { ok: false, status: 500, body: {} }
  }
  if (!loaded.ok) {
    const err = { status: loaded.status, code: loaded.body ? loaded.body.code : null, message: describeErrorMessage(loaded.body) }
    console.error('[juusetsu-job] 書類の読み込みに失敗しました', { runId: runId, status: err.status, message: err.message })
    if (!(await write({ status: 'failed', current_group: null, error: encodeJobError(err) }))) return lost()
    return { result: 'failed' }
  }

  // 1グループを1回だけ作る。返すもの：{ ok: true, skipped, draft, confidences } か { ok: false, error: { kind, status, code, message } }
  const runGroupOnce = async (groupId) => {
    const built = buildAnthropicRequest({
      address: request.address,
      propertyType: request.propertyType,
      ageYears: request.ageYears,
      group: groupId,
      validPdfs: loaded.validPdfs,
      validReferenceFiles: loaded.validReferenceFiles,
      referenceMode: request.referenceMode,
    })
    if (built.skipped) return { ok: true, skipped: true }

    const controller = new AbortController()
    const timer = startTimer(() => controller.abort(), limitMs)
    let result
    try {
      result = await callAnthropicAndRecord({
        supabaseAdmin: supabaseAdmin,
        apiKey: apiKey,
        anthropicBody: built.anthropicBody,
        isGroupMode: built.isGroupMode,
        group: groupId,
        fetchImpl: fetchImpl,
        signal: controller.signal,
      })
    } catch (e) {
      stopTimer(timer)
      if (controller.signal.aborted) {
        return { ok: false, error: { kind: 'http', status: 504, code: 'timeout', message: DEFAULT_ERROR_MESSAGE } }
      }
      // 今の流れでは、例外は関数が落ちた 500（JSON なし）としてブラウザに届き、やり直しの対象になる
      return { ok: false, error: { kind: 'http', status: 500, code: null, message: DEFAULT_ERROR_MESSAGE, detail: e && e.message ? e.message : String(e) } }
    }
    stopTimer(timer)
    if (controller.signal.aborted) {
      return { ok: false, error: { kind: 'http', status: 504, code: 'timeout', message: DEFAULT_ERROR_MESSAGE } }
    }
    if (result.status !== 200) {
      const body = result.body || {}
      return { ok: false, error: { kind: 'http', status: result.status, code: body.code ? body.code : null, message: describeErrorMessage(body) } }
    }
    const text = (result.body && result.body.text) || ''
    let parsed
    try {
      parsed = parseDraftText(text)
    } catch (err) {
      return {
        ok: false,
        error: {
          kind: text.trim() === '' ? 'empty' : 'parse',
          status: 200,
          code: text.trim() === '' ? 'empty' : 'parse',
          message: err && err.message ? err.message : String(err),
          stopReason: result.data && result.data.stop_reason ? result.data.stop_reason : '',
          rawText: text,
        },
      }
    }
    try {
      const merged = mergeGroupResult(draft, parsed, confidences)
      return { ok: true, skipped: false, draft: merged.draft, confidences: merged.confidences }
    } catch (err) {
      // 今のブラウザでも、読めた後の処理で投げられた失敗は種類がなく、やり直しの対象外
      return { ok: false, error: { kind: '', status: 200, code: null, message: err && err.message ? err.message : String(err) } }
    }
  }

  // 失敗の原因をログに残す（今のブラウザの logGroupFailure と同じ中身）
  const logGroupFailure = (groupId, err, note) => {
    const raw = err && typeof err.rawText === 'string' ? err.rawText : ''
    console.error('[juusetsu-job] グループの生成に失敗しました', {
      runId: runId,
      group: groupId,
      note: note,
      status: err && err.status ? err.status : null,
      kind: err && err.kind ? err.kind : 'unknown',
      code: err && err.code ? err.code : null,
      stop_reason: err && err.stopReason ? err.stopReason : null,
      message: err && err.message ? err.message : String(err),
      detail: err && err.detail ? err.detail : null,
      text_head: raw.slice(0, 300),
      text_tail: raw.length > 300 ? raw.slice(-300) : '',
    })
  }

  // 今の runGroupWithRetry と同じルールでやり直す（allowRetry が false のときはやり直さない＝g1）
  const runGroupWithRetry = async (groupId, allowRetry) => {
    let attempt = 0
    let maxTokensRetried = 0
    for (;;) {
      if (attempt > 0) {
        if (!(await write({}))) return { lost: true }
      }
      const outcome = await runGroupOnce(groupId)
      if (outcome.ok) return outcome
      const err = outcome.error
      let retry = false
      if (allowRetry && attempt < RETRY_WAITS.length) {
        if (err.kind === 'parse' || err.kind === 'empty') {
          retry = true
        } else if (err.kind === 'http' && RETRY_HTTP_STATUSES.indexOf(err.status) !== -1) {
          retry = true
        } else if (err.kind === 'http' && err.status === 502 && err.code === 'max_tokens' && maxTokensRetried < 1) {
          // 返事が途中で切れたときは、同じ指示だとまた切れやすいため1回まで
          maxTokensRetried = maxTokensRetried + 1
          retry = true
        }
      }
      if (!retry) {
        logGroupFailure(groupId, err, !allowRetry ? '先頭グループの失敗（やり直さない）' : attempt > 0 ? 'やり直し' + attempt + '回の後も失敗' : '失敗（やり直しの対象外）')
        return outcome
      }
      const wait = RETRY_WAITS[attempt]
      attempt = attempt + 1
      logGroupFailure(groupId, err, wait / 1000 + '秒後にやり直します（' + attempt + '回目）')
      await doSleep(wait)
    }
  }

  for (let index = 0; index < GROUPS.length; index++) {
    const groupId = GROUPS[index].id
    if (groupsDone.indexOf(groupId) !== -1) continue
    if (!(await write({ current_group: groupId }))) return lost()

    // g1（先頭グループ）はやり直さない。g2 以降は失敗したら決まった回数までやり直す
    const outcome = await runGroupWithRetry(groupId, index !== 0)
    if (outcome.lost) return lost()

    if (outcome.ok) {
      if (!outcome.skipped) {
        draft = outcome.draft
        confidences = outcome.confidences
      }
      groupsDone.push(groupId)
      if (!(await write({ draft: draft, confidences: confidences, groups_done: groupsDone }))) return lost()
      continue
    }

    // 先頭グループの失敗は全体の失敗（下書きは変えない）
    if (index === 0) {
      if (!(await write({ status: 'failed', current_group: null, error: encodeJobError(outcome.error) }))) return lost()
      return { result: 'failed' }
    }
    // g2 以降は失敗しても次へ進む
    failedGroups.push(groupId)
    groupsDone.push(groupId)
    if (!(await write({ failed_groups: failedGroups, groups_done: groupsDone }))) return lost()
  }

  if (!(await write({ status: 'done', current_group: null }))) return lost()
  return { result: 'done' }
}
