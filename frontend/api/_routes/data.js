import { json, wrap } from '../_lib/http.js'
import { readSession } from '../_lib/auth.js'
import { store } from '../_lib/store.js'

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  const user = readSession(req, db)
  if (!user) return json(res, 401, { error: 'not signed in' })
  if (req.method === 'GET') {
    try {
      const state = await store.readState(user.id)
      json(res, 200, { state })
    } catch { json(res, 200, { state: null }) }
    return
  }
  if (!req.body?.state || typeof req.body.state !== 'object') return json(res, 400, { error: 'state required' })
  delete req.body.state.active              // in-progress workouts stay device-local
  await store.writeState(user.id, req.body.state)
  json(res, 200, { ok: true, ts: req.body.state._ts || null })
})