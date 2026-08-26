// Public config the login screen needs before anyone is signed in. Same contract as the
// Docker server: `coach` is absent (the serverless build has no Coach), and `notifications`
// is false because nothing on the serverless side can schedule push — the UI hides the
// whole Notifications card instead of offering switches that never fire.
import { json, wrap } from '../_lib/http.js'
import { INVITE_ONLY, NOTIFICATIONS } from '../_lib/env.js'

export default wrap(async (req, res) => {
  json(res, 200, { invite_only: INVITE_ONLY, notifications: NOTIFICATIONS })
})