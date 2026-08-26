// Single serverless function for the whole API. Vercel's Hobby plan allows at most 12
// functions per deployment, so instead of one file per route every /api/* request is
// rewritten here (see vercel.json) and dispatched by method + path, exactly like the
// Docker server's routes map in api/server.js. Route logic lives in _routes/ (files
// starting with _ are bundled but never become functions themselves).
import { json, wrap } from './_lib/http.js'
import { ORIGIN, RP_ID } from './_lib/env.js'
import health from './_routes/health.js'
import config from './_routes/config.js'
import me from './_routes/me.js'
import registerOptions from './_routes/register/options.js'
import registerVerify from './_routes/register/verify.js'
import loginOptions from './_routes/login/options.js'
import loginVerify from './_routes/login/verify.js'
import logout from './_routes/logout.js'
import logoutAll from './_routes/logout/all.js'
import data from './_routes/data.js'
import activity from './_routes/activity.js'
import adminUsers from './_routes/admin/users.js'
import adminUser from './_routes/admin/user.js'
import adminUserDisable from './_routes/admin/user/disable.js'
import adminInvites from './_routes/admin/invites.js'
import adminInvitesNew from './_routes/admin/invites/new.js'
import adminInvitesRevoke from './_routes/admin/invites/revoke.js'

const routes = {
  'GET /api/health': health,
  'GET /api/config': config,
  'GET /api/me': me,
  'POST /api/register/options': registerOptions,
  'POST /api/register/verify': registerVerify,
  'POST /api/login/options': loginOptions,
  'POST /api/login/verify': loginVerify,
  'POST /api/logout': logout,
  'POST /api/logout/all': logoutAll,
  'GET /api/data': data,
  'PUT /api/data': data,
  'POST /api/activity': activity,
  'GET /api/admin/users': adminUsers,
  'GET /api/admin/user': adminUser,
  'POST /api/admin/user/disable': adminUserDisable,
  'GET /api/admin/invites': adminInvites,
  'POST /api/admin/invites/new': adminInvitesNew,
  'POST /api/admin/invites/revoke': adminInvitesRevoke
}

export default wrap(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const handler = routes[req.method + ' ' + url.pathname]
  if (!handler) return json(res, 404, { error: 'not found' })
  await handler(req, res)
})

// Keep the passkey origin check honest: fail loudly at deploy time if the env vars that
// every browser session depends on are missing, instead of surfacing confusing 500s.
if (!RP_ID || RP_ID === 'localhost' && !process.env.VERCEL) {
  console.warn('[vercel-api] RP_ID is not set — passkeys will be bound to localhost. Set RP_ID and ORIGIN to your deployment domain.')
}
if (!/^https:\/\//i.test(ORIGIN) && process.env.VERCEL) {
  console.warn('[vercel-api] ORIGIN is not an https URL — passkey sign-in will fail on Vercel. Set ORIGIN=https://<your domain>.')
}