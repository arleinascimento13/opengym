import { json, wrap } from '../../_lib/http.js'
import { readSession } from '../../_lib/auth.js'
import { ADMIN_UIDS } from '../../_lib/env.js'
import { store } from '../../_lib/store.js'

const isAdmin = user => !!user && (user.admin === true || ADMIN_UIDS.includes(user.id))

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  const caller = readSession(req, db)
  if (!caller || !isAdmin(caller)) return json(res, 401, { error: 'not signed in or not an admin' })
  const id = req.query?.id || null
  const u = db.users.find(x => x.id === id)
  if (!u) return json(res, 404, { error: 'no such user' })
  const S = (await store.readState(u.id)) || {}
  json(res, 200, {
    user: { id: u.id, name: u.name, created: u.created || null, disabled: !!u.disabled, admin: isAdmin(u), invitedBy: u.invitedBy || null },
    unit: S.unit || 'kg',
    lastSync: S._ts || null,
    routines: (S.routines || []).map(r => ({ id: r.id, name: r.name, emoji: r.emoji, count: (r.ex || []).length })),
    bodyweight: S.bodyweight || [],
    workouts: (S.workouts || []).slice().reverse()   // newest first for display
  })
})