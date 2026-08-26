import { json, wrap } from '../../../_lib/http.js'
import { readSession } from '../../../_lib/auth.js'
import { ADMIN_UIDS } from '../../../_lib/env.js'
import { store } from '../../../_lib/store.js'

const isAdmin = user => !!user && (user.admin === true || ADMIN_UIDS.includes(user.id))

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  const caller = readSession(req, db)
  if (!caller || !isAdmin(caller)) return json(res, 401, { error: 'not signed in or not an admin' })
  const inv = db.invites.find(i => i.code === String(req.body?.code || '').toUpperCase())
  if (!inv) return json(res, 404, { error: 'no such code' })
  if (inv.usedBy) return json(res, 400, { error: 'already used — cannot revoke' })
  db.invites = db.invites.filter(i => i.code !== inv.code)
  await store.saveDb(db)
  json(res, 200, { ok: true })
})