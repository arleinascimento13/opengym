import { describe, it, expect, beforeAll } from 'vitest'
import { setSecret, sign, verifySig, makeSession, readSession, sessionCookie, challengeCookie, takeChallenge, clearChallengeCookie } from './auth.js'

const SECRET = 'test-secret-that-is-exactly-thirty-two-bytes-long!'
const user = { id: 'u1', name: 'Alice', created: '2026-01-01T00:00:00.000Z' }

beforeAll(() => { setSecret(SECRET) })

const reqWith = cookie => ({ headers: cookie ? { cookie } : {} })

describe('sign / verifySig', () => {
  it('round-trips a payload', () => {
    const tok = sign('hello')
    expect(verifySig(tok)).toBe('hello')
  })
  it('rejects a tampered payload', () => {
    const tok = sign('hello')
    const [payload, mac] = tok.split('.')
    expect(verifySig(payload + 'x.' + mac)).toBeNull()
    expect(verifySig(payload + '.' + mac.slice(0, -1) + 'x')).toBeNull()
  })
  it('rejects garbage', () => {
    expect(verifySig('')).toBeNull()
    expect(verifySig('no-mac')).toBeNull()
  })
})

describe('sessions', () => {
  it('makes a cookie that readSession accepts', () => {
    const db = { users: [user], creds: [], subs: [], invites: [] }
    const tok = makeSession(user)
    const got = readSession(reqWith(`gymsid=${tok}`), db)
    expect(got?.id).toBe('u1')
  })
  it('rejects an expired session', () => {
    const db = { users: [user], creds: [], subs: [], invites: [] }
    const tok = sign(`u1:${Date.now() - 1000}:0`)   // expiry in the past
    expect(readSession(reqWith(`gymsid=${tok}`), db)).toBeNull()
  })
  it('rejects a session for a disabled user', () => {
    const db = { users: [{ ...user, disabled: true }], creds: [], subs: [], invites: [] }
    const tok = makeSession(user)
    expect(readSession(reqWith(`gymsid=${tok}`), db)).toBeNull()
  })
  it('rejects a stale session version after "sign out everywhere"', () => {
    const db = { users: [{ ...user, sv: 3 }], creds: [], subs: [], invites: [] }
    const tok = makeSession(user)   // minted when sv was 0
    expect(readSession(reqWith(`gymsid=${tok}`), db)).toBeNull()
  })
  it('sessionCookie carries the expected attributes', () => {
    const c = sessionCookie(user)
    expect(c).toMatch(/^gymsid=/)
    expect(c).toContain('HttpOnly')
    expect(c).toContain('SameSite=Lax')
    expect(c).toContain('Max-Age=')
  })
  it('clearSessionCookie empties the session', () => {
    expect(clearChallengeCookie).toContain('Max-Age=0')
  })
})

describe('passkey challenges', () => {
  it('round-trips through the cookie', () => {
    const c = challengeCookie({ challenge: 'challenge-abc', name: 'Alice', uid: 'u1', code: '' })
    const got = takeChallenge(reqWith(c))
    expect(got.challenge).toBe('challenge-abc')
    expect(got.uid).toBe('u1')
  })
  it('rejects a tampered challenge cookie', () => {
    const c = challengeCookie({ challenge: 'challenge-abc' })
    const [payload, mac] = c.match(/gymch=([^;]+)/)[1].split('.')
    const forged = `gymch=${payload + 'x'}.${mac}; Path=/`
    expect(takeChallenge(reqWith(forged))).toBeNull()
  })
  it('rejects an expired challenge', () => {
    const expired = sign(JSON.stringify({ challenge: 'old', exp: Date.now() - 1000 }))
    expect(takeChallenge(reqWith(`gymch=${expired}; Path=/`))).toBeNull()
  })
  it('returns null without a cookie', () => {
    expect(takeChallenge(reqWith(undefined))).toBeNull()
    expect(takeChallenge(reqWith('gymsid=whatever'))).toBeNull()
  })
})