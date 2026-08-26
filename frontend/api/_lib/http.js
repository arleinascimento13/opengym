// Tiny response/request helpers for Vercel Node functions. Vercel parses JSON request
// bodies into req.body automatically (Content-Type: application/json), so no body reader
// is needed — the one thing the Docker server had that the platform now does for us.
export function json(res, code, obj, extraHeaders) {
  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')
  if (extraHeaders) for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v)
  res.status(code).end(JSON.stringify(obj))
}

export function cookieValue(req, name) {
  const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map(c => {
    const i = c.indexOf('='); return i < 0 ? ['', ''] : [c.slice(0, i).trim(), c.slice(i + 1).trim()]
  }))
  return cookies[name] || null
}

// Wrap a handler so an unexpected throw becomes a 500 instead of a platform error page.
export const wrap = fn => async (req, res) => {
  try { await fn(req, res) }
  catch (e) {
    console.error(req.method, req.url, e)
    if (!res.headersSent) json(res, 500, { error: 'server error' })
  }
}