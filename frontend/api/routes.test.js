import { describe, it, expect, beforeAll, vi } from 'vitest'
import { setSecret, makeSession } from './_lib/auth.js'

// The default store talks to Turso over the network; these routes don't need real
// storage to prove their request/response plumbing, so the store is stubbed per test.
vi.mock('./_lib/store.js', () => ({
  store: {
    loadDb: vi.fn(async () => ({ users: [{ id: 'u1', name: 'Alice' }], creds: [], subs: [], invites: [] })),
    readState: vi.fn(async () => null),
    writeState: vi.fn(async () => {})
  }
}))

const makeRes = () => {
  const res = { _code: 200, _body: '', headers: {} }
  res.setHeader = (k, v) => { res.headers[k] = v }
  res.status = c => { res._code = c; return res }
  res.end = b => { res._body = b }
  return res
}
const req = (method, url, body, cookie) => ({
  body, method, url, headers: cookie ? { cookie } : {}
})
const cookie = () => `gymsid=${makeSession({ id: 'u1', name: 'Alice' })}`

beforeAll(() => { setSecret('test-secret-that-is-exactly-thirty-two-bytes-long!') })

describe('router (single function)', () => {
  it('dispatches GET /api/health', async () => {
    const { default: handler } = await import('./index.js')
    const res = makeRes()
    await handler(req('GET', '/api/health'), res)
    expect(res._code).toBe(200)
    expect(JSON.parse(res._body).ok).toBe(true)
  })
  it('returns 404 for an unknown route', async () => {
    const { default: handler } = await import('./index.js')
    const res = makeRes()
    await handler(req('GET', '/api/nope'), res)
    expect(res._code).toBe(404)
  })
  it('dispatches POST /api/register/options and validates the name', async () => {
    const { default: handler } = await import('./index.js')
    const res = makeRes()
    await handler(req('POST', '/api/register/options', {}), res)
    expect(res._code).toBe(400)
  })
  it('rejects an unauthenticated GET /api/data through the router', async () => {
    const { default: handler } = await import('./index.js')
    const res = makeRes()
    await handler(req('GET', '/api/data'), res)
    expect(res._code).toBe(401)
  })
})

describe('login/options', () => {
  it('returns auth options and mints a challenge cookie', async () => {
    const { default: handler } = await import('./_routes/login/options.js')
    const res = makeRes()
    await handler(req('POST', '/api/login/options', {}), res)
    expect(res._code).toBe(200)
    const data = JSON.parse(res._body)
    expect(data.cid).toBe('cookie')
    expect(data.options.challenge).toBeTruthy()
    expect(res.headers['Set-Cookie']).toContain('gymch=')
    expect(res.headers['Set-Cookie']).toContain('HttpOnly')
  })
})

describe('data (sync)', () => {
  it('rejects an unauthenticated read', async () => {
    const { default: handler } = await import('./_routes/data.js')
    const res = makeRes()
    await handler(req('GET', '/api/data'), res)
    expect(res._code).toBe(401)
  })
  it('serves the stored state to a signed-in user', async () => {
    const { store } = await import('./_lib/store.js')
    store.readState.mockResolvedValueOnce({ workouts: [{ d: '2026-01-01' }], _ts: 9 })
    const { default: handler } = await import('./_routes/data.js')
    const res = makeRes()
    await handler(req('GET', '/api/data', null, cookie()), res)
    expect(res._code).toBe(200)
    const data = JSON.parse(res._body)
    expect(data.state.workouts[0].d).toBe('2026-01-01')
    expect(data.state._ts).toBe(9)
  })
  it('stores a PUT for a signed-in user, dropping the in-progress workout', async () => {
    const { store } = await import('./_lib/store.js')
    const { default: handler } = await import('./_routes/data.js')
    const res = makeRes()
    const state = { routines: [{ id: 'r1' }], active: { exIdx: 0 }, _ts: 42 }
    await handler(req('PUT', '/api/data', { state }, cookie()), res)
    expect(res._code).toBe(200)
    expect(JSON.parse(res._body)).toEqual({ ok: true, ts: 42 })
    expect(store.writeState).toHaveBeenCalledWith('u1', { routines: [{ id: 'r1' }], _ts: 42 })
  })
  it('rejects a PUT without state', async () => {
    const { default: handler } = await import('./_routes/data.js')
    const res = makeRes()
    await handler(req('PUT', '/api/data', {}, cookie()), res)
    expect(res._code).toBe(400)
  })
})

describe('config', () => {
  it('advertises the serverless capabilities (no coach, no push)', async () => {
    const { default: handler } = await import('./_routes/config.js')
    const res = makeRes()
    await handler(req('GET', '/api/config'), res)
    expect(res._code).toBe(200)
    expect(JSON.parse(res._body)).toEqual({ invite_only: false, notifications: false })
  })
})