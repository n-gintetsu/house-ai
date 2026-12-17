/**
 * AI重説ドラフトの、AIの返事を読む部品と、1グループ分の答えを下書きに足す部品。
 * ブラウザ（src/）からもサーバーからも使えるように、サーバー専用のもの（Supabase・Buffer・APIキーなど）は import しない。
 * それぞれ src/ProDocsPage.jsx の generateDraft・describeApiError と同じ結果になるように写したもの。
 */

// AIの返事の本文を JSON として読む。```json の囲みを外して読めないときだけ、
// 本文の最初の「{」から最後の「}」までを取り出して読み直す。それでも読めなければ最初の失敗をそのまま投げる
export const parseDraftText = (text) => {
  const clean = text.replace(/```json|```/g, '').trim()
  try {
    return JSON.parse(clean)
  } catch (firstErr) {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start === -1 || end <= start) throw firstErr
    try {
      return JSON.parse(text.slice(start, end + 1))
    } catch (secondErr) {
      throw firstErr
    }
  }
}

/**
 * 1グループ分の答え（parsed）を下書きに足す。src/ProDocsPage.jsx の generateDraft（767〜786行）と同じ結果になる。
 * confidences は、この生成でここまでに集めた confidence の配列。渡された配列は変えずに、足した後の配列を返す。
 * 返すもの：{ draft, confidences }
 */
export function mergeGroupResult(prevDraft, parsed, confidences) {
  const nextConfidences = Array.isArray(confidences) ? confidences.slice() : []
  if (parsed.meta && typeof parsed.meta.confidence === 'number') {
    nextConfidences.push(parsed.meta.confidence)
  }
  const merged = {}
  for (const k of Object.keys(parsed)) {
    if (k !== 'meta') merged[k] = parsed[k]
  }
  let avg = 0
  if (nextConfidences.length > 0) {
    let sum = 0
    for (const c of nextConfidences) {
      sum = sum + c
    }
    avg = Math.round(sum / nextConfidences.length)
  }
  const warnings = (parsed.meta && parsed.meta.warnings) || []
  // 返ってきたキーだけを上書きし、既に埋まったカテゴリは保持する
  const draft = Object.assign({}, prevDraft || {}, merged, {
    meta: { confidence: avg, warnings: warnings },
  })
  return { draft: draft, confidences: nextConfidences }
}

/**
 * API の失敗の返事（data）から、画面に出す文を作る。src/ProDocsPage.jsx の describeApiError（477〜497行）が作る Error の message と同じ文を返す。
 */
export function describeErrorMessage(data) {
  const code = data ? data.code : ''
  if (code === 'no_token' || code === 'invalid_token') {
    return 'ログインの有効期限が切れました。再度ログインしてください'
  }
  if (code === 'limit_reached') {
    const used = data ? data.used : null
    const limit = data ? data.limit : null
    const suffix =
      typeof used === 'number' && typeof limit === 'number'
        ? `（${used}/${limit}回）`
        : ''
    return '無料でお試しいただける回数の上限に達しました' + suffix
  }
  if (code === 'unsupported_property_type') {
    return (data && data.error) || '現在この機能は土地の売買・交換用の書式のみに対応しています'
  }
  return (data && data.error) || 'ドラフト生成に失敗しました'
}
