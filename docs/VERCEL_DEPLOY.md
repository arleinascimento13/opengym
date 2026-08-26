# Deploy to Vercel (free tier)

This branch (`vercel-serverless`) turns the app into a **static frontend + serverless API**
that runs entirely on Vercel's free Hobby plan. No Docker, no VPS — just git push.

## What works, what doesn't

| Feature | Status |
|---|---|
| Passkey sign-in (WebAuthn) | ✅ |
| Workouts, routines, plan, progress, stats, history, library | ✅ |
| Sync across devices (state stored in Turso) | ✅ |
| Guest mode | ✅ |
| Admin dashboard (users, invites, disable) | ✅ (no live "training now" column) |
| Invite-only signup (`INVITE_ONLY`) | ✅ |
| Exercise images/GIFs | ✅ served from jsDelivr CDN |
| Push notifications | ❌ no server-side scheduler on Hobby — the UI hides them (`notifications:false`) |
| AI Coach | ❌ needs a long-running process — all Coach UI hides itself |

The Docker stack in the repo root (`api/`, `web/`, `docker-compose.yml`) is untouched and
keeps working for self-hosting — this branch only adds a second way to run the frontend.

## Architecture

```
frontend/            ← Vercel project root (rootDirectory)
├── api/
│   ├── index.js     ← the ONLY function — dispatches every /api/* route by method+path
│   │                  (Hobby allows ≤12 functions per deploy; one function sidesteps that)
│   ├── _routes/     ← route logic, bundled into index.js — never becomes functions
│   ├── _lib/        ← shared helpers (env, http, auth, Turso store) — never becomes functions
│   └── routes.test.js
├── vercel.json      ← build command (CDN media) + rewrite /api/(.*) → /api/index
└── src/             ← the React app, unchanged except two capability gates
```

State that the Docker server kept in `./data` now lives in a **Turso** database
(SQLite over HTTPS, free tier: 500 MB). One table, `kv(key, value)` — `db` holds the whole
`db.json` blob, `state:<uid>` one row per user. Passkey challenges travel in a signed,
5-minute cookie instead of server memory, so every function stays stateless.

## Setup (once, ~10 minutes)

### 1. Create the Turso database

1. Sign up at [turso.tech](https://turso.tech) (GitHub login).
2. Create a database: **Databases → Create database** → name it `opengym`.
3. Copy the **URL** (e.g. `libsql://opengym-<org>.turso.io`) and the **auth token**
   (the long `eyJ…` value shown right after creation).

### 2. Create the Vercel project

1. Push this branch to GitHub.
2. In Vercel: **Add New → Project → Import** the repo.
3. **Root Directory:** `frontend`
4. **Framework Preset:** Vite (it will detect it; `vercel.json` overrides the build command).
5. **Environment Variables** (Production + Preview + Development):

| Variable | Value |
|---|---|
| `TURSO_URL` | your `libsql://…` URL |
| `TURSO_AUTH_TOKEN` | the Turso auth token |
| `SESSION_SECRET` | **generate once**: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` — keep it stable across deploys, or every redeploy signs everyone out |
| `RP_ID` | your domain, e.g. `opengym.vercel.app` (or `opengym-<hash>.vercel.app`; use your custom domain if you add one) |
| `ORIGIN` | `https://` + the same domain, e.g. `https://opengym.vercel.app` |
| `RP_NAME` | `openGym` (shown in the passkey prompt) |

Optional: `ADMIN_UIDS`, `INVITE_ONLY`, `SESSION_DAYS` (same meaning as
[.env.example](../.env.example) — admins are matched by user id, which you can read from the
Turso `db` row after registering your first profile).

> **Passkeys are bound to the exact hostname.** `RP_ID`/`ORIGIN` must match the domain your
> users actually open. Changing them later means every profile has to register a new passkey.

6. **Deploy.** First deploy fails? Check the function logs — 99% of issues are a missing
   env var (`TURSO_URL`/`SESSION_SECRET`) or `RP_ID` not matching the deployment domain.

### 3. Verify

1. Open the deployment URL. The login screen should load.
2. Create a profile with a passkey.
3. Load the starter plan, log a workout, refresh the page — progress must persist.

## Everyday deploys

Just `git push` — Vercel builds and ships the branch. That's the whole story.

## Local development

The frontend dev server proxies `/api` to `127.0.0.1:3000` (see `vite.config.js`), i.e. the
Docker API. To exercise the serverless API locally you need `vercel dev` (logged-in CLI) with
the env vars above — the same Turso database and the same `RP_ID`/`ORIGIN` rules apply
(`vercel dev` serves on `localhost`, so for local testing set `RP_ID=localhost`,
`ORIGIN=http://localhost:3000`).

## Costs & limits (Hobby, as of 2026)

- **$0.** Static hosting, 100 GB bandwidth, 100k function invocations/month — far beyond a
  personal gym tracker.
- Turso free tier: 500 MB storage — plenty for years of workout logs.
- Function timeout is 10 s; passkey verification + one Turso round trip fits comfortably.
- Cron is once per day on Hobby — which is exactly why push reminders don't ship here.