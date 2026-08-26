import { json, wrap } from '../_lib/http.js'
import { clearSessionCookie } from '../_lib/auth.js'

export default wrap(async (req, res) => {
  json(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie })
})