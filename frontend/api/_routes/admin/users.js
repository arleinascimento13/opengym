import { json, wrap } from '../../_lib/http.js'
import { readSession } from '../../_lib/auth.js'
import { INVITE_ONLY, ADMIN_UIDS } from '../../_lib/env.js'
import { store } from '../../_lib/store.js'

const isAdmin = user => !!user && (user.admin === true || ADMIN_UIDS.includes(user.id))
function requireAdmin(req, db) {
  const user = readSession(req, db)
  if (!user) return null
  if (!isAdmin(user)) return null
  return user
}

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  if (!requireAdmin(req, db)) return json(res, 401, { error: 'not signed in or not an admin' })
  const users = []
  for (const u of db.users) {
    const S = (await store.readState(u.id)) || {}
    const workouts = S.workouts || []
    const last = workouts[workouts.length - 1]
    users.push({
      id: u.id, name: u.name, created: u.created || null,
      disabled: !!u.disabled, admin: isAdmin(u), invitedBy: u.invitedBy || null,
      workouts: workouts.length,
      lastWorkout: last ? last.d : null,
      lastSync: S._ts || null,
      hasPush: db.subs.some(s => s.userId === u.id),
      live: null
    })
  }
  json(res, 200, { users, invite_only: INVITE_ONLY, now: Date.now() })
})