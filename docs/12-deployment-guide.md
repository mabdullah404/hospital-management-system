# MediCare HMS — Render Free Demo/Staging Deployment

This guide covers a synthetic-data demo/staging deployment only. Render Free is not an
appropriate host for real patient data or production healthcare workloads.

## Render services

### Backend Web Service

| Setting | Value |
| --- | --- |
| Root Directory | `server` |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/api/v1/health` |

Set these variables in the backend service:

| Variable | Value / purpose |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGO_URI` | MongoDB Atlas connection string; store as a secret |
| `JWT_SECRET` | Strong random secret, at least 32 characters |
| `CLIENT_URL` | Exact HTTPS origin of the Render Static Site, without a trailing slash |
| `GEMINI_API_KEY` | Server-side key; required by the current production configuration |
| `TRUST_PROXY` | `true` behind Render's proxy |
| `COOKIE_SAME_SITE` | `none` for separate default `*.onrender.com` frontend/API hosts; both must use HTTPS |
| `PORT` | Render supplies this automatically; the server binds to `0.0.0.0` |

The default Render host suffix is a public suffix, so separately named `*.onrender.com` frontend and
API services are cross-site: production defaults to `COOKIE_SAME_SITE=none` when it is unset.
Production enables `Secure` cookies.
Credentialed CORS is restricted to `CLIENT_URL`; keep both services on HTTPS and use the exact
frontend origin in that setting. A custom-domain setup under the same registrable domain may use
`lax` after confirming browser site behavior. Do not put backend secrets in frontend variables.

### Frontend Static Site

| Setting | Value |
| --- | --- |
| Root Directory | `client` |
| Build Command | `npm ci && npm run build` |
| Publish Directory | `dist` |
| Build-time environment | `VITE_API_BASE_URL=https://<backend-service>.onrender.com/api/v1` |

Add a Static Site rewrite rule:

| Source | Destination | Action |
| --- | --- | --- |
| `/*` | `/index.html` | Rewrite |

Use the absolute backend URL at build time. No API proxy rewrite is required. The `VITE_*` value is
public browser configuration, not a secret.

## Database, uploads, and demo data

- Use MongoDB Atlas with TLS and a dedicated least-privilege database user. The Atlas network
  access list must allow the Render service's outbound connections. Render Free does not provide
  fixed outbound IPs; any broad Atlas allowlist weakens security and is acceptable only for a
  disposable demo database with synthetic data.
- Render Free filesystems are ephemeral. Lab attachment files can disappear on restart or deploy;
  database metadata does not make the file contents persistent. Do not upload real records.
- Free services may sleep and have limited availability. This is demo/staging behavior, not a
  production availability commitment.
- `npm run seed:demo` is an explicit development seed, guarded against `NODE_ENV=production`.
  Never run it against production data.

## One-time Super Admin provisioning

Provisioning is a separate manual command; it is not part of application startup. In the Render
backend service's **Environment** settings, set `SUPER_ADMIN_EMAIL` to the primary email
`mabdullah539629@gmail.com` and set `SUPER_ADMIN_PASSWORD` to a new secret chosen by you. Save the
secret as an environment variable, not a command argument.

From the backend service Shell (when available), run the command from the `server/` service root.
If Shell access is unavailable, run it from a trusted operator environment configured with the
production runtime variables (`NODE_ENV`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`, and
`GEMINI_API_KEY`); do not copy credentials into logs or shell history.

- If the primary account is missing, run `npm run provision:super-admin`. It hashes the password,
  creates only the missing canonical `super_admin`, preserves an existing password, and rejects
  conflicting Super Admin accounts or an email assigned to another role.
- If the account already exists but its password is unknown, run
  `npm run reset:super-admin-password`. It hashes the newly chosen password and increments
  `tokenVersion` to invalidate active sessions. This reset command never creates an account.

Neither command runs at application startup. Remove `SUPER_ADMIN_PASSWORD` from the service
environment after the one-time operation, unless you are intentionally performing another reset.

Self-service email password reset is available only after all `SMTP_*` settings in
`server/.env.example` are configured with a real provider and delivery is verified. Until then, the
forgot-password page directs users to contact an administrator. No email delivery provider is
preconfigured by the repository.

## Deployment verification

1. Confirm `GET https://<backend-service>.onrender.com/api/v1/health` returns HTTP 200 and reports
   a connected database.
2. Verify login, `HttpOnly; Secure` cookie flags, CORS from the configured frontend origin, and the
   Super Admin route using the provisioned account.
3. Check frontend deep links such as `/login` and `/app/dashboard` load through the SPA rewrite.
4. Confirm all test/build commands pass before publishing. Do not infer test status from this guide.

This deployment is not cleared for real healthcare use: Render Free upload persistence and uptime
limitations remain blockers, and the demo contains intentionally synthetic clinical and financial
records.
