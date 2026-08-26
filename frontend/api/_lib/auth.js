// Sessions + passkey challenges, ported from api/server.js to be stateless: both live in
// signed cookies instead of server memory/disk, which is what a serverless runtime requires.
// The cookie formats are byte-for-byte the Docker server's (HMAC-SHA256 over base64url
// payload, "payload.mac"), so an exported session from a self-hosted instance keeps working.
import crypto from 'node:crypto'
import { SESSION_DAYS, SECURE } from './env.js'
import { cookieValue } from './http.js'

// A deployment-stable secret is the whole ballgame on serverless: without one, every
// redeploy would sign every session out and invalidate every in-flight passkey challenge.
let SECRET = process.env.SESSION_SECRET
if (!SECRET) {
  console.warn('[vercel-api] SESSION_SECRET is not set — sessions will not survive redeploys. Set it in Vercel project env vars.')
  SECRET = crypto.randomBytes(32).toString('hex')
}
export const setSecret = s => { SECRET = s }   // tests only

export function sign(payload) {
  const mac = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url')
  return payload + '.' + mac
}
export function verifySig(token) {
  const i = token.lastIndexOf('.')
  if (i < 0) return null
  const payload = token.slice(0, i), mac = token.slice(i + 1)
  const expect = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url')
  try {
    if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return null
  } catch { return null }
  return payload
}

/* ---------- sessions ---------- */
// Session payload is `<uid>:<expiry>:<version>`; the version is the user's `sv` counter so
// "sign out everywhere" revokes every cookie ever issued. Same as api/server.js.
export const sessionVersion = user => user.sv || 0

export function makeSession(user) {
  const exp = Date.now() + SESSION_DAYS * 86400000
  return sign(user.id + ':' + exp + ':' + sessionVersion(user))
}

export function readSession(req, db) {
  const tok = cookieValue(req, 'gymsid')
  if (!tok) return null
  const payload = verifySig(tok)
  if (!payload) return null
  const [uid, exp, ver] = payload.split(':')
  if (!uid || +exp < Date.now()) return null
  const user = db.users.find(u => u.id === uid) || null
  if (!user) return null
  if (user.disabled) return null
  const claimed = ver === undefined ? 0 : Number(ver)
  if (!Number.isInteger(claimed) || claimed !== sessionVersion(user)) return null
  return user
}

export function sessionCookie(user) {
  return `gymsid=${makeSession(user)}; Path=/; Max-Age=${SESSION_DAYS * 86400}; HttpOnly;${SECURE ? ' Secure;' : ''} SameSite=Lax`
}
export const clearSessionCookie = `gymsid=; Path=/; Max-Age=0; HttpOnly;${SECURE ? ' Secure;' : ''} SameSite=Lax`

/* ---------- passkey challenges ---------- */
// The Docker server held challenges in an in-memory Map; serverless has no shared memory,
// so the challenge (and whatever the options step decided) travels in a short-lived signed
// cookie and comes back in the verify step. The frontend's `cid` field is passed through
// untouched but is no longer meaningful — the cookie is the source of truth.
export function challengeCookie(data) {
  const payload = JSON.stringify({ ...data, exp: Date.now() + 5 * 60000 })
  return `gymch=${sign(payload)}; Path=/; Max-Age=300; HttpOnly;${SECURE ? ' Secure;' : ''} SameSite=Lax`
}
export const clearChallengeCookie = `gymch=; Path=/; Max-Age=0; HttpOnly;${SECURE ? ' Secure;' : ''} SameSite=Lax`

export function takeChallenge(req) {
  const tok = cookieValue(req, 'gymch')
  const payload = tok && verifySig(tok)
  if (!payload) return null
  try {
    const c = JSON.parse(payload)
    if (c.exp < Date.now()) return null
    return c
  } catch { return null }
}