import { json, wrap } from '../_lib/http.js'
import { store } from '../_lib/store.js'

export default wrap(async (req, res) => {
  const db = await store.loadDb()
  json(res, 200, { ok: true, users: db.users.length })
})