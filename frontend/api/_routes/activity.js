// Live-workout heartbeat. The Docker server kept presence in memory for the admin
// dashboard's "training now" column; serverless has no shared memory, so this is a
// stateless no-op that keeps the client's fire-and-forget calls happy.
import { json, wrap } from '../_lib/http.js'
import { readSession } from '../_lib/auth.js'
import { store } from '../_lib/store.js'

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  const user = readSession(req, db)
  if (!user) return json(res, 401, { error: 'not signed in' })
  json(res, 200, { ok: true })
})