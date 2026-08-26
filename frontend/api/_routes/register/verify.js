import { Buffer } from 'node:buffer'
import { verifyRegistrationResponse } from '@simplewebauthn/server'
import { json, wrap } from '../../_lib/http.js'
import { takeChallenge, clearChallengeCookie, sessionCookie } from '../../_lib/auth.js'
import { ORIGIN, RP_ID, INVITE_ONLY, ADMIN_UIDS } from '../../_lib/env.js'
import { store } from '../../_lib/store.js'

const isAdmin = user => !!user && (user.admin === true || ADMIN_UIDS.includes(user.id))

export default wrap(async (req, res) => {
  const c = takeChallenge(req)
  if (!c || !c.uid) return json(res, 400, { error: 'challenge expired — try again' })
  let verification
  try {
    verification = await verifyRegistrationResponse({
      response: req.body?.credential,
      expectedChallenge: c.challenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      requireUserVerification: false
    })
  } catch (e) { return json(res, 400, { error: 'verification failed: ' + e.message }) }
  if (!verification.verified) return json(res, 400, { error: 'not verified' })

  const db = await store.loadDb()
  const { credential } = verification.registrationInfo
  if (db.creds.find(x => x.id === credential.id)) return json(res, 409, { error: 'credential already registered' })
  let invite = null
  if (INVITE_ONLY) {
    invite = db.invites.find(i => i.code === c.code && !i.usedBy && !i.revoked)
    if (!invite) return json(res, 403, { error: 'invite code is no longer valid — ask for a new one' })
  }
  const user = { id: c.uid, name: c.name, created: new Date().toISOString() }
  if (invite) { user.invitedBy = invite.code; invite.usedBy = user.id; invite.usedAt = user.created }
  db.users.push(user)
  db.creds.push({
    id: credential.id, userId: user.id,
    publicKey: Buffer.from(credential.publicKey).toString('base64url'),
    counter: credential.counter || 0,
    transports: req.body?.credential?.response?.transports || []
  })
  await store.saveDb(db)
  json(res, 200, { user: { id: user.id, name: user.name, admin: isAdmin(user) } }, {
    'Set-Cookie': [sessionCookie(user), clearChallengeCookie]
  })
})