# MediCare HMS — Production Deployment Guide

**Document ID:** `12-deployment-guide.md`  
**Project Name:** MediCare HMS  
**Last Updated:** 2026-12-08
**Prepared By:** Senior DevOps Engineer  
**Deployment Status:** **READY AFTER REQUIRED CONFIGURATION & LIVE GEMINI SMOKE TEST** — Modules 1–13 (`BE 67/67`, `FE 60/60`, `vite build`, `QA-010`, and staging replica-set transaction rollback) verified; final production go-live requires configuring a live `GEMINI_API_KEY`, persistent `FILE_STORAGE_DIR` volume, and matching `COOKIE_SAME_SITE` / `TRUST_PROXY` proxy settings.

---

## 1. Deployment Architecture Overview

MediCare HMS deploys as two decoupled services behind an HTTPS reverse proxy (e.g., Nginx, Caddy, Cloudflare, or managed PaaS routing):

- **Frontend (`/client`):** Static Vite production bundle (`dist/`) served via CDN / Nginx / static host.
- **Backend (`/server`):** Node.js (`>= 20 LTS`) Express REST API running behind HTTPS termination with `TRUST_PROXY=true`.
- **Database:** Managed MongoDB cluster (e.g., MongoDB Atlas with TLS, authentication, IP allowlisting, and automated backups).

> **Important Cookie, Proxy & Storage Requirements:**
> - Deploy frontend and backend under the **same site** (e.g., `/api/v1` reverse-proxied on the frontend origin) with `COOKIE_SAME_SITE=lax` (default). Only set `COOKIE_SAME_SITE=none` when cross-site HTTPS deployment is unavoidable.
> - Set `TRUST_PROXY=true` **only** when running behind an actual trusted reverse proxy/load balancer.
> - Mount a persistent volume at `FILE_STORAGE_DIR` (`./storage/private` default) so `StoredFile` lab attachments survive container restarts/redeploys.

---

## 2. Pre-Deployment Checklist (Go / No-Go Gate)

- [x] All planned MediCare HMS modules (1–13, including Gemini AI Suite) are implemented and tested (`67/67` BE, `60/60` FE, `vite build`).
- [ ] `npm audit --omit=dev` shows zero unmitigated critical/high vulnerabilities (including `zod` upgrade check).
- [x] Staging replica-set MongoDB connection & multi-document transaction rollback verified (`TX_ROLLED_BACK=true`, `COUNT_AFTER_ABORT=0`); ensure production cluster has TLS, strong credentials, and daily snapshots.
- [ ] Production secrets generated securely (`JWT_SECRET >= 32` random chars, live `GEMINI_API_KEY` smoke-tested, `MONGO_URI` stored in host secret manager—never in Git).
- [ ] HTTPS certificate active; `NODE_ENV=production`, `TRUST_PROXY` (matched to actual proxy topology), `COOKIE_SAME_SITE`, persistent `FILE_STORAGE_DIR` volume, and exact `CLIENT_URL` configured.
- [ ] Explicit **Stakeholder Deployment Approval** obtained.

---

## 3. Step-by-Step Deployment Procedure

### Step 1: Provision MongoDB
1. Create a production MongoDB database (e.g., MongoDB Atlas M10+ or self-hosted replica set with auth + TLS).
2. Create a dedicated least-privilege database user (`readWrite` on `medicare_hms_prod`).
3. Ensure Mongoose indexes are built (`User` unique `email` and `{ role: 1, isActive: 1 }`).

### Step 2: Configure & Start Backend (`/server`)
1. Copy `server/.env.example` values into your host's environment/secret manager (see [14-environment-variables.md](./14-environment-variables.md)).
2. Install production dependencies only:
   - `npm ci --omit=dev` (inside `/server`)
3. Start the server under a process manager (`pm2`, `systemd`, or container entrypoint):
   - `NODE_ENV=production node src/server.js`
4. Verify health endpoint returns `200 OK` with `"database": "connected"`:
   - `GET https://<api-host>/api/v1/health`

### Step 3: Build & Publish Frontend (`/client`)
1. Set build-time variable `VITE_API_BASE_URL` (e.g., `/api/v1` if reverse-proxied on same origin, or `https://api.medicare.example.com/api/v1`).
2. Install and build:
   - `npm ci && npm run build` (inside `/client`)
3. Deploy the generated `client/dist/` directory to Nginx or your static hosting provider, configuring SPA fallback (`try_files $uri /index.html;`) for React Router paths (`/login`, `/app/*`).

### Step 4: Reverse Proxy (Nginx Example Pattern)
Configure Nginx to terminate TLS (`443`), forward `/api/` to `http://127.0.0.1:5000`, set `X-Forwarded-For` and `X-Forwarded-Proto $scheme`, and serve `client/dist` for `/`.

---

## 4. Post-Deployment Verification & Rollback

1. **Smoke Checks:**
   - `GET /api/v1/health` → `200 OK` (`database: connected`).
   - Confirm `X-Powered-By` is absent and `HttpOnly; Secure; SameSite=Lax` flags appear on `Set-Cookie` after login.
   - Verify unauthenticated `GET /api/v1/auth/me` returns `401`.
2. **Rollback Plan:**
   - Retain previous release artifact/container tag and previous `client/dist` snapshot.
   - If healthcheck fails or error rate spikes, revert to prior backend build + static bundle and inspect server logs via `X-Request-Id`.
   - Never run development seed scripts (`seedUsers.js`) in production (`NODE_ENV=production` explicitly blocks `seedUsers.js`).
