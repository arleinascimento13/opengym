import crypto from 'node:crypto'
import { generateRegistrationOptions } from '@simplewebauthn/server'
import { json, wrap } from '../../_lib/http.js'
import { challengeCookie } from '../../_lib/auth.js'
import { RP_ID, RP_NAME, INVITE_ONLY } from '../../_lib/env.js'
import { store } from '../../_lib/store.js'

export default wrap(async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 40)
  if (!name) return json(res, 400, { error: 'name required' })
  const code = String(req.body?.code || '').trim().toUpperCase()
  if (INVITE_ONLY) {
    const db = await store.loadDb()
    if (!db.invites.some(i => i.code === code && !i.usedBy && !i.revoked))
      return json(res, 403, { error: 'a valid invite code is required' })
  }
  const uid = crypto.randomBytes(12).toString('base64url')
  const options = await generateRegistrationOptions({
    rpName: RP_NAME, rpID: RP_ID,
    userID: Buffer.from(uid), userName: name, userDisplayName: name,
    attestationType: 'none',
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
    excludeCredentials: []
  })
  // The challenge (plus what this step decided) goes into a signed cookie; the frontend's
  // `cid` is passed back by the client but the cookie is what the verify step trusts.
  res.setHeader('Set-Cookie', challengeCookie({ challenge: options.challenge, name, uid, code }))
  json(res, 200, { cid: 'cookie', options })
})