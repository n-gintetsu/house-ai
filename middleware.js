export const config = {
  matcher: '/((?!api).*)',
}

export default function middleware(request) {
  const { pathname } = request.nextUrl || new URL(request.url)

  // 専用サブドメイン（AI重説の単独公開）: Basic認証なし。重説ページとログイン系以外は重説ページへ転送
  const reqUrl = new URL(request.url)
  if (reqUrl.hostname === 'juusetsu.house-ai.co.jp') {
    const juusetsuAllowed =
      pathname === '/pro/docs' || pathname === '/pro/docs/' ||
      pathname === '/login' || pathname === '/login/' ||
      pathname === '/signup' || pathname === '/signup/' ||
      pathname === '/ws-legal' || pathname === '/ws-legal/' ||
      pathname.startsWith('/auth/') ||
      pathname.startsWith('/assets/') ||
      /\.(js|mjs|css|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf)$/i.test(pathname)
    if (juusetsuAllowed) return
    return Response.redirect(new URL('/pro/docs' + reqUrl.search, reqUrl), 302)
  }
  if (
    pathname.startsWith('/api') ||
    pathname.startsWith('/assets/') ||
    /\.(js|mjs|css|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf)$/i.test(pathname) ||
    pathname === '/workspace' ||
    pathname === '/workspace/' ||
    pathname === '/login' ||
    pathname === '/login/' ||
    pathname === '/signup' ||
    pathname === '/signup/' ||
    pathname === '/ws-legal' ||
    pathname === '/ws-legal/' ||
    pathname.startsWith('/auth/') ||
    pathname === '/houses' ||
    pathname === '/houses/' ||
    pathname === '/clients' ||
    pathname === '/clients/' ||
    pathname === '/settings' ||
    pathname === '/settings/' ||
    pathname.startsWith('/house/') ||
    pathname.startsWith('/meeting/')
  ) return

  const authHeader = request.headers.get('authorization')

  if (authHeader) {
    const [scheme, encoded] = authHeader.split(' ')
    if (scheme === 'Basic' && encoded) {
      const decoded = atob(encoded)
      const colonIndex = decoded.indexOf(':')
      const user = decoded.slice(0, colonIndex)
      const pass = decoded.slice(colonIndex + 1)
      const expectedUser = process.env.BASIC_AUTH_USER
      const expectedPass = process.env.BASIC_AUTH_PASS
      if (expectedUser && expectedPass && user === expectedUser && pass === expectedPass) {
        return
      }
    }
  }

  return new Response('Unauthorized', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="house-ai"',
    },
  })
}
