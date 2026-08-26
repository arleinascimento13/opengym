import { json, wrap } from '../_lib/http.js'
import { readSession } from '../_lib/auth.js'
import { ADMIN_UIDS } from '../_lib/env.js'
import { store } from '../_lib/store.js'

const isAdmin = user => !!user && (user.admin === true || ADMIN_UIDS.includes(user.id))

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  const user = readSession(req, db)
  if (!user) return json(res, 401, { error: 'not signed in' })
  json(res, 200, { user: { id: user.id, name: user.name, admin: isAdmin(user) } })
})