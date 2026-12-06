# MediCare HMS — Production Deployment Guide

**Document ID:** `12-deployment-guide.md`  
**Project Name:** MediCare HMS  
**Last Updated:** 2026-12-06  
**Prepared By:** Senior DevOps Engineer  
**Deployment Status:** **DO NOT DEPLOY YET** — Foundation + Module 1 verified; full deployment requires completion of Modules 2–12, Gemini AI, end-to-end QA, and explicit stakeholder approval.

---

## 1. Deployment Architecture Overview

MediCare HMS deploys as two decoupled services behind an HTTPS reverse proxy (e.g., Nginx, Caddy, Cloudflare, or managed PaaS routing):

- **Frontend (`/client`):** Static Vite production bundle (`dist/`) served via CDN / Nginx / static host.
- **Backend (`/server`):** Node.js (`>= 20 LTS`) Express REST API running behind HTTPS termination with `TRUST_PROXY=true`.
- **Database:** Managed MongoDB cluster (e.g., MongoDB Atlas with TLS, authentication, IP allowlisting, and automated backups).

> **Important Cookie/Origin Requirement:** Deploy frontend and backend under the **same site** (e.g., `https://app.medicare.example.com` and `https://api.medicare.example.com` or `/api/v1` reverse-proxied on the same origin) so `HttpOnly; SameSite=Lax; Secure` cookies work reliably across all browsers.

---

## 2. Pre-Deployment Checklist (Go / No-Go Gate)

- [ ] All planned MediCare HMS modules (1–12) and Gemini AI features are implemented and tested.
- [ ] `npm audit --omit=dev` shows zero unmitigated critical/high vulnerabilities (including `zod` upgrade check).
- [ ] Managed MongoDB cluster provisioned with TLS, strong DB credentials, and automated daily snapshots.
- [ ] Production secrets generated securely (`JWT_SECRET >= 32` random chars, `GEMINI_API_KEY` restricted, `MONGO_URI` stored in host secret manager—never in Git).
- [ ] HTTPS certificate active; `NODE_ENV=production`, `TRUST_PROXY=true`, and exact `CLIENT_URL` configured.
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
