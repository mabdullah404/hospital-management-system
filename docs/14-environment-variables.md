# MediCare HMS — Environment Variable Guide

**Document ID:** `14-environment-variables.md`  
**Project Name:** MediCare HMS  
**Last Updated:** 2026-12-06  
**Prepared By:** Senior DevOps Engineer  

---

## Security Rules for Environment Variables

1. **Never commit `.env` files** to Git (enforced by root `.gitignore`).
2. **Never place secrets in `/client/.env`** — Vite embeds every `VITE_*` variable into public browser JavaScript bundles.
3. **Fail-Fast Validation:** Outside `NODE_ENV=test`, `/server/src/config/env.js` throws at startup if `MONGO_URI` is missing, `JWT_SECRET` is missing/under 32 chars/placeholder, or `CLIENT_URL` is missing in `production`.

---

## 1. Backend Variables (`/server/.env`)

Reference template: [server/.env.example](../server/.env.example)

| Variable | Required | Default | Example / Format | Security & Usage Notes |
| :--- | :---: | :--- | :--- | :--- |
| `NODE_ENV` | Yes | `development` | `development` \| `production` \| `test` | Enables `Secure` cookies, CSP, `trustProxy`, and strict `CLIENT_URL` validation when `production`. |
| `PORT` | No | `5000` | `5000` | Express HTTP listening port. |
| `MONGO_URI` | **Yes** | — | `mongodb+srv://user:pass@cluster/medicare_hms` | MongoDB connection string. Use TLS and least-privilege DB user in prod. |
| `JWT_SECRET` | **Yes** | — | 64-char hex/base64 random string | **Minimum 32 chars**; placeholders rejected at boot. Rotate to invalidate all existing sessions. |
| `JWT_EXPIRES_IN` | No | `8h` | `8h` (supports `s`, `m`, `h`, `d`) | Controls both JWT `exp` claim and HTTP-only cookie `maxAge`. |
| `COOKIE_NAME` | No | `medicare_token` | `medicare_token` | Name of the `HttpOnly` session cookie. |
| `COOKIE_SAME_SITE` | No | `lax` | `lax` \| `strict` \| `none` | Cookie `SameSite` policy. Keep `lax` for same-site/reverse-proxy hosting; use `none` only when cross-site HTTPS deployment requires it (`Secure` is auto-enabled for `none`). |
| `FILE_STORAGE_DIR` | No (Prod PVC rec.) | `./storage/private` | `/var/data/medicare/private` | Local directory for uploaded `StoredFile` lab attachments. Mount a persistent volume in containerized/cloud production. |
| `CLIENT_URL` | **Yes (Prod)** | `http://localhost:5173` | `https://app.medicare.example.com` | Allowed CORS origin(s). Supports comma-separated list for multiple allowed frontends. |
| `TRUST_PROXY` | No | `false` | `true` \| `false` | Enables Express `trust proxy = 1`. Enable (`true`) **only** when deployed behind an actual trusted reverse proxy/load balancer. |
| `GEMINI_API_KEY` | **Yes (Prod)** / Optional (Dev/Test) | — | Server-only Google AI key | Used exclusively by backend `@google/genai` gateway. Missing/placeholder key fails startup in `production`; dev/test starts cleanly and returns `503` on `/api/v1/ai/*`. **Never expose to `/client`.** |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | `gemini-3.5-flash-lite` | Optional model override for server-side Gemini calls (`gemini-2.5-flash` deprecated for new users). |
| `SEED_DEFAULT_PASSWORD` | Dev Only | `MediCare@2026` | Strong dev password | Optional override for `npm run seed` (`seedUsers.js` refuses to run in `production`). |

### Generating a Strong `JWT_SECRET`
Run either command locally and store the output only in your server `.env` or host secret vault:
- Node.js: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- OpenSSL: `openssl rand -hex 48`

---

## 2. Frontend Variables (`/client/.env`)

Reference template: [client/.env.example](../client/.env.example)

| Variable | Required | Default | Example / Format | Notes |
| :--- | :---: | :--- | :--- | :--- |
| `VITE_API_BASE_URL` | No | `/api/v1` | `/api/v1` or `https://api.medicare.example.com/api/v1` | Public API base URL. Use `/api/v1` when Vite proxy or reverse proxy shares the same origin. |
