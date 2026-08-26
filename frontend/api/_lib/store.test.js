import { describe, it, expect } from 'vitest'
import { makeStore } from './store.js'

// A client-shaped fake that stores the kv table in a Map — enough to exercise every
// code path in makeStore without a network round trip.
function fakeClient() {
  const kv = new Map()
  return {
    _kv: kv,
    async execute(q) {
      if (typeof q === 'string') return { rows: [] }          // DDL
      const { sql, args } = q
      if (sql.startsWith('SELECT')) {
        const v = kv.get(args[0])
        return { rows: v === undefined ? [] : [{ value: v }] }
      }
      kv.set(args[0], args[1])                                 // INSERT ... ON CONFLICT
      return { rows: [] }
    }
  }
}

const store = () => makeStore({ client: fakeClient() })

describe('kv', () => {
  it('round-trips a value', async () => {
    const s = store()
    await s.kvSet('k', 'v1')
    expect(await s.kvGet('k')).toBe('v1')
    await s.kvSet('k', 'v2')
    expect(await s.kvGet('k')).toBe('v2')
  })
  it('returns null for a missing key', async () => {
    expect(await store().kvGet('nope')).toBeNull()
  })
})

describe('db', () => {
  it('returns the default shape when empty', async () => {
    const db = await store().loadDb()
    expect(db).toEqual({ users: [], creds: [], subs: [], invites: [] })
  })
  it('round-trips users through saveDb/loadDb', async () => {
    const s = store()
    const db = await s.loadDb()
    db.users.push({ id: 'u1', name: 'Alice' })
    db.creds.push({ id: 'c1', userId: 'u1' })
    await s.saveDb(db)
    const got = await s.loadDb()
    expect(got.users[0].name).toBe('Alice')
    expect(got.creds[0].userId).toBe('u1')
  })
  it('recovers subs/invites on old rows', async () => {
    const s = store()
    await s.kvSet('db', JSON.stringify({ users: [], creds: [] }))
    const db = await s.loadDb()
    expect(db.subs).toEqual([])
    expect(db.invites).toEqual([])
  })
  it('falls back to the default shape on corrupted json', async () => {
    const s = store()
    await s.kvSet('db', '{{{ not json')
    const db = await s.loadDb()
    expect(db.users).toEqual([])
  })
})

describe('user state', () => {
  it('returns null for a user with no state', async () => {
    expect(await store().readState('u1')).toBeNull()
  })
  it('round-trips a state blob', async () => {
    const s = store()
    await s.writeState('u1', { workouts: [{ d: '2026-01-01' }], _ts: 123 })
    const got = await s.readState('u1')
    expect(got.workouts[0].d).toBe('2026-01-01')
    expect(got._ts).toBe(123)
  })
  it('keeps users isolated', async () => {
    const s = store()
    await s.writeState('u1', { name: 'one' })
    await s.writeState('u2', { name: 'two' })
    expect((await s.readState('u1')).name).toBe('one')
    expect((await s.readState('u2')).name).toBe('two')
  })
})