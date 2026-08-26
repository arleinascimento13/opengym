import { generateAuthenticationOptions } from '@simplewebauthn/server'
import { json, wrap } from '../../_lib/http.js'
import { challengeCookie } from '../../_lib/auth.js'
import { RP_ID } from '../../_lib/env.js'

export default wrap(async (req, res) => {
  const options = await generateAuthenticationOptions({
    rpID: RP_ID, userVerification: 'preferred', allowCredentials: []
  })
  res.setHeader('Set-Cookie', challengeCookie({ challenge: options.challenge }))
  json(res, 200, { cid: 'cookie', options })
})