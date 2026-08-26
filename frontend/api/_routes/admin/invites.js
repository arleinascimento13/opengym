import { json, wrap } from '../../_lib/http.js'
import { readSession } from '../../_lib/auth.js'
import { INVITE_ONLY, ADMIN_UIDS } from '../../_lib/env.js'
import { store } from '../../_lib/store.js'

const isAdmin = user => !!user && (user.admin === true || ADMIN_UIDS.includes(user.id))

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  const caller = readSession(req, db)
  if (!caller || !isAdmin(caller)) return json(res, 401, { error: 'not signed in or not an admin' })
  const invites = db.invites.map(i => ({
    ...i, usedByName: i.usedBy ? (db.users.find(u => u.id === i.usedBy) || {}).name || null : null
  }))
  json(res, 200, { invites, invite_only: INVITE_ONLY })
})