import { Buffer } from 'node:buffer'
import { verifyAuthenticationResponse } from '@simplewebauthn/server'
import { json, wrap } from '../../_lib/http.js'
import { takeChallenge, clearChallengeCookie, sessionCookie } from '../../_lib/auth.js'
import { ORIGIN, RP_ID, ADMIN_UIDS } from '../../_lib/env.js'
import { store } from '../../_lib/store.js'

const isAdmin = user => !!user && (user.admin === true || ADMIN_UIDS.includes(user.id))
const b64uToBuf = s => Buffer.from(s, 'base64url')

export default wrap(async (req, res) => {
  const c = takeChallenge(req)
  if (!c) return json(res, 400, { error: 'challenge expired — try again' })
  const db = await store.loadDb()
  const cred = db.creds.find(x => x.id === req.body?.credential?.id)
  if (!cred) return json(res, 404, { error: 'unknown passkey — create a profile first' })
  let verification
  try {
    verification = await verifyAuthenticationResponse({
      response: req.body.credential,
      expectedChallenge: c.challenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      requireUserVerification: false,
      credential: {
        id: cred.id,
        publicKey: b64uToBuf(cred.publicKey),
        counter: cred.counter,
        transports: cred.transports
      }
    })
  } catch (e) { return json(res, 400, { error: 'verification failed: ' + e.message }) }
  if (!verification.verified) return json(res, 400, { error: 'not verified' })
  cred.counter = verification.authenticationInfo.newCounter
  await store.saveDb(db)
  const user = db.users.find(u => u.id === cred.userId)
  if (!user) return json(res, 500, { error: 'user missing' })
  if (user.disabled) return json(res, 403, { error: 'this account has been disabled' })
  json(res, 200, { user: { id: user.id, name: user.name, admin: isAdmin(user) } }, {
    'Set-Cookie': [sessionCookie(user), clearChallengeCookie]
  })
})