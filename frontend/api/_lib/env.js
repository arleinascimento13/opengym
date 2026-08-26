// Serverless build of the openGym API (Vercel). Same env contract as the Docker server
// (api/server.js) plus what a stateless runtime needs: Turso as the data store and a
// deployment-stable SESSION_SECRET so cookies survive redeploys.
export const RP_ID = process.env.RP_ID || 'localhost'
export const ORIGIN = process.env.ORIGIN || 'http://localhost:3000'
export const RP_NAME = process.env.RP_NAME || 'openGym'
export const INVITE_ONLY = /^(1|true|yes|on)$/i.test(process.env.INVITE_ONLY || '')
export const ADMIN_UIDS = (process.env.ADMIN_UIDS || '').split(',').map(s => s.trim()).filter(Boolean)
export const SESSION_DAYS = Math.max(1, +(process.env.SESSION_DAYS || 90) || 90)
// Secure cookies require HTTPS; over plain http://localhost the flag would drop the cookie
export const SECURE = /^https:/i.test(ORIGIN)
export const NOTIFICATIONS = /^(1|true|yes|on)$/i.test(process.env.NOTIFICATIONS || '')