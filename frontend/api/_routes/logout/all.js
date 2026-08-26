import { json, wrap } from '../../_lib/http.js'
import { readSession, sessionVersion, clearSessionCookie } from '../../_lib/auth.js'
import { store } from '../../_lib/store.js'

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  const user = readSession(req, db)
  if (!user) return json(res, 401, { error: 'not signed in' })
  user.sv = sessionVersion(user) + 1
  await store.saveDb(db)
  json(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie })
})