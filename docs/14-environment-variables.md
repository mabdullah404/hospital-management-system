# MediCare HMS — Environment Variables

Use the committed example files as templates. Never commit `.env` files or put backend secrets in
the Vite client environment. Every `VITE_*` value is embedded in the public frontend bundle.

## Backend (`server/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Yes in deployment | Set to `production` for Render deployment; demo seed commands refuse production. |
| `PORT` | Render supplies it | Express listens on this port and binds to `0.0.0.0`. Local default is `5000`. |
| `MONGO_URI` | Yes | MongoDB connection string. Use Atlas TLS, a least-privilege user, and an appropriate network access list. |
| `JWT_SECRET` | Yes | Random secret of at least 32 characters; never reuse the example placeholder. |
| `JWT_EXPIRES_IN` | No | Session lifetime; default `8h`. |
| `COOKIE_NAME` | No | HTTP-only auth cookie name; default `medicare_token`. |
| `COOKIE_SAME_SITE` | Render: `none` | Defaults to `lax` locally and `none` in production for separate frontend/API origins. Production cookies are `Secure`; set `lax` only when both services share a site. |
| `CLIENT_URL` | Required in production | Exact frontend HTTPS origin allowed by credentialed CORS. Comma-separated origins are supported. |
| `TRUST_PROXY` | Render: `true` | Enables one trusted proxy hop so Express can honor Render's forwarded HTTPS information. |
| `GEMINI_API_KEY` | Required by current production config | Server-side AI key. It is not needed in the frontend and must not be exposed there. |
| `GEMINI_MODEL` | No | Optional server-side model override. |
| `FILE_STORAGE_DIR` | No | Local lab attachment storage path. Render Free storage is ephemeral and cannot persist these files. |
| `SUPER_ADMIN_EMAIL` | Provisioning command only | Must be `mabdullah539629@gmail.com`, the only permitted primary Super Admin. |
| `SUPER_ADMIN_PASSWORD` | Provisioning/reset command / dev seed | Password chosen by the operator. Provisioning hashes it and never resets an existing account. The separate explicit reset command uses it to rotate the password. |
| `SEED_DEFAULT_PASSWORD` | Development only | Password for synthetic non-admin demo accounts. Never use demo accounts in production. |
| `SMTP_HOST` | Optional | SMTP host for user-requested password reset emails. |
| `SMTP_PORT` | Optional | SMTP port; defaults to `587` when SMTP is configured. |
| `SMTP_SECURE` | Optional | Set `true` for implicit TLS, otherwise SMTP STARTTLS is required. |
| `SMTP_USER` | Optional | SMTP authentication username. |
| `SMTP_PASSWORD` | Optional | SMTP authentication password; backend only. |
| `SMTP_FROM` | Optional | Verified sender address for reset messages. |

### Primary Super Admin

The account is created only when an operator explicitly runs
`npm run provision:super-admin` from `server/` with the validated production settings
(`NODE_ENV`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL`, and `GEMINI_API_KEY`) and the two provisioning
variables available in the process environment. The command does not run at startup. Existing
accounts are left unchanged; conflicting roles, inactive accounts, and additional Super Admin
accounts are rejected. Use `npm run reset:super-admin-password` only when intentionally rotating
the primary password. That command requires the account to already exist and revokes existing
sessions. Do not include passwords in command arguments, logs, or source control.

Self-service reset links require all SMTP values above. When SMTP is not configured, the forgot
password endpoint returns a clear service-unavailable message without revealing whether an email
belongs to an account. Reset tokens are random, stored only as hashes, expire after one hour, and can
be used once. Configure and verify a mail provider before telling users email reset is available.

### Render Free notes

Render supplies `PORT`; do not hardcode a port. Set `TRUST_PROXY=true`, `COOKIE_SAME_SITE=none`,
configure `CLIENT_URL` to the exact static-site origin, and keep both services on HTTPS. Use MongoDB Atlas because Render Free
does not provide a persistent database. Atlas must allow the backend's outbound connections; any
wide-open network rule is a demo-only compromise, not a production security posture.

## Frontend (`client/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Render: Yes | Absolute API URL, e.g. `https://<backend-service>.onrender.com/api/v1`. The default `/api/v1` is for local development with the Vite proxy or a same-origin reverse proxy. |

Never put JWT secrets, MongoDB credentials, Gemini keys, or passwords in `VITE_*` variables.
