// Data store for the serverless build: Turso (libSQL over HTTPS) holds the same blobs the
// Docker server kept in ./data — one row for db.json ("db") and one per user state file
// ("state:<uid>"). Everything the API mutates goes through these functions, so swapping the
// backend later (Postgres, D1, …) is a one-file change.
import { createClient } from '@libsql/client'

// Fresh copy every time — never share the array references: a caller that pushes into
// `db.users` must not mutate what every later fallback returns (shallow spread would).
const emptyDb = () => ({ users: [], creds: [], subs: [], invites: [] })

export function makeStore(deps = {}) {
  let client = deps.client || null
  let schemaReady = null

  const turso = () => {
    if (client) return client
    const url = process.env.TURSO_URL
    if (!url) throw new Error('TURSO_URL is not set — create a Turso database and add it to Vercel env vars')
    client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN })
    return client
  }

  const ready = () => {
    if (!schemaReady) {
      schemaReady = turso().execute('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
        .catch(e => { schemaReady = null; throw e })
    }
    return schemaReady
  }

  const kvGet = async key => {
    await ready()
    const r = await turso().execute({ sql: 'SELECT value FROM kv WHERE key = ?', args: [key] })
    return r.rows[0]?.value ?? null
  }
  const kvSet = async (key, value) => {
    await ready()
    await turso().execute({
      sql: 'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      args: [key, value]
    })
  }

  const loadDb = async () => {
    const raw = await kvGet('db')
    if (!raw) return emptyDb()
    try {
      const db = JSON.parse(raw)
      db.subs = db.subs || []
      db.invites = db.invites || []
      return db
    } catch { return emptyDb() }
  }
  const saveDb = db => kvSet('db', JSON.stringify(db))

  const readState = async uid => {
    const raw = await kvGet('state:' + uid)
    return raw ? JSON.parse(raw) : null
  }
  const writeState = (uid, state) => kvSet('state:' + uid, JSON.stringify(state))

  return { kvGet, kvSet, loadDb, saveDb, readState, writeState }
}

export const store = makeStore()