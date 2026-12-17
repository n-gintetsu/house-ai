/**
 * AI重説ドラフトの生成回数（無料枠・作り直し）のチェックと記録。サーバー専用。src/ から import しないこと。
 * api/pro-docs-draft.js の回数チェック（97〜166行）を、書き方を変えずに写したもの。受付（api/pro-docs-start.js）だけが使う。
 * 受付は「g1 を呼んだとき」と同じ扱いなので、group には 'g1' を渡す。
 * process.env は読まない（FREE_LIMIT などは呼び出し側が読んで渡す）。
 * 返すもの：{ ok: true } か { ok: false, status, body }（今の API がブラウザに返していた status と JSON そのもの）
 */
export async function checkAndCountRun({
  supabaseAdmin,
  runId,
  userId,
  userEmail,
  address,
  propertyType,
  group,
  freeLimit: FREE_LIMIT,
  unlimitedEmails: UNLIMITED_EMAILS,
  maxRegenerate: MAX_REGENERATE,
}) {
  // 5) 回数チェック。同一 runId の2回目以降（g2〜g5）は継続中の生成として通す。
  const { data: runRows, error: runErr } = await supabaseAdmin
    .from('juusetsu_runs')
    .select('id, user_id, regenerate_count')
    .eq('id', runId)
    .limit(1)

  if (runErr) {
    return { ok: false, status: 500, body: { error: '生成回数の確認に失敗しました' } }
  }

  const existingRun = runRows && runRows.length > 0 ? runRows[0] : null

  if (existingRun) {
    if (existingRun.user_id !== userId) {
      return { ok: false, status: 403, body: { error: '不正なリクエストです' } }
    }
    // 作り直し（既存 runId で g1 から再開）のときだけ加算する。g2〜g5 と group 未指定は対象外。
    if (group === 'g1' && UNLIMITED_EMAILS.indexOf(userEmail) === -1) {
      const regenerated = Number(existingRun.regenerate_count) || 0
      if (regenerated >= MAX_REGENERATE) {
        return { ok: false, status: 403, body: {
          error: '作り直しの上限に達しました',
          code: 'regenerate_limit',
          used: regenerated,
          limit: MAX_REGENERATE,
        } }
      }
      const { error: regenErr } = await supabaseAdmin
        .from('juusetsu_runs')
        .update({ regenerate_count: regenerated + 1 })
        .eq('id', runId)
      if (regenErr) {
        return { ok: false, status: 500, body: { error: '生成回数の確認に失敗しました' } }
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
        return { ok: false, status: 500, body: { error: '生成回数の確認に失敗しました' } }
      }

      const used = count || 0
      if (used >= FREE_LIMIT) {
        return { ok: false, status: 403, body: {
          error: '無料でお試しいただける回数の上限に達しました',
          code: 'limit_reached',
          used: used,
          limit: FREE_LIMIT,
        } }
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
      return { ok: false, status: 500, body: { error: '生成の記録に失敗しました' } }
    }
  }

  return { ok: true }
}
