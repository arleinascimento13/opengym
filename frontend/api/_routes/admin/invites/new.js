import crypto from 'node:crypto'
import { json, wrap } from '../../../_lib/http.js'
import { readSession } from '../../../_lib/auth.js'
import { ADMIN_UIDS } from '../../../_lib/env.js'
import { store } from '../../../_lib/store.js'

const isAdmin = user => !!user && (user.admin === true || ADMIN_UIDS.includes(user.id))

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  const caller = readSession(req, db)
  if (!caller || !isAdmin(caller)) return json(res, 401, { error: 'not signed in or not an admin' })
  // 16 hex chars = 64 bits — the code itself is the thing that isn't worth guessing (see
  // api/server.js). Codes already in db keep working: validation is an exact string compare.
  let code
  do { code = crypto.randomBytes(8).toString('hex').toUpperCase() } while (db.invites.some(i => i.code === code))
  const invite = { code, note: String(req.body?.note || '').slice(0, 60), createdBy: caller.id, created: new Date().toISOString() }
  db.invites.push(invite)
  await store.saveDb(db)
  json(res, 200, { invite })
})