# MediCare HMS — Production Operations README

**Document ID:** `15-production-readme.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.2 (Sprints 1–13 Complete; Live Gemini Smoke Test Pending Key)
**Last Updated:** 2026-12-08

---

## 1. Overview

**MediCare HMS** is a decoupled full-stack JavaScript hospital management platform:
- **Client (`/client`):** React.js + Vite (JSX), Tailwind CSS, shadcn/ui component patterns, React Router.
- **Server (`/server`):** Node.js + Express.js REST API, MongoDB + Mongoose, `HttpOnly` JWT cookie auth, 6-role RBAC (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`), Zod validation, Helmet, CORS, and append-only `AuditLog`.

> **Release Scope Notice:** Modules **1–13** (including clinical workflows, Billing/Settings, Bed/Admissions, Reports/Recharts, and the Google Gemini AI Suite) are implemented and verified (`67/67` backend, `60/60` frontend, `vite build`, `TS_COUNT=0`, staging replica-set transaction rollback). Before live production cutover, configure a valid `GEMINI_API_KEY`, run one live AI smoke test, mount a persistent volume for `FILE_STORAGE_DIR`, and match `COOKIE_SAME_SITE` / `TRUST_PROXY` to your reverse proxy topology.

---

## 2. Prerequisites

- **Node.js:** `>= 20 LTS` (verified on `v24.18.0`)
- **npm:** `>= 10` (verified on `11.16.0`)
- **MongoDB:** Managed MongoDB 7.x+ / Atlas cluster with TLS enabled

---

## 3. Production Build & Startup

### Backend (`/server`)
```bash
cd server
npm ci --omit=dev
# Configure environment variables via secret manager or .env (see docs/14-environment-variables.md)
NODE_ENV=production npm start
```

### Frontend (`/client`)
```bash
cd client
npm ci
npm run build
# Serve client/dist/ behind your HTTPS reverse proxy or static CDN
```

---

## 4. Verification Commands

| Check | Directory | Command | Purpose |
| :--- | :--- | :--- | :--- |
| Backend Integration, Security & AI Suites | `/server` | `npm test` | Runs all `15` suites (`67/67` passing). |
| Frontend Component & Route Tests | `/client` | `npm test` | Runs Vitest + React Testing Library across `13` files (`60/60` passing). |
| Frontend Production Build | `/client` | `npm run build` | Builds optimized static bundle in `client/dist/`. |
| Dependency Security Audit | `/server`, `/client` | `npm audit --omit=dev` | Checks production dependency advisories. |

---

## 5. Health Monitoring & Logging

- **Readiness Endpoint:** `GET /api/v1/health`
  - Returns `200 OK` (`status: "ok", database: "connected"`) when MongoDB is connected.
  - Returns `503 Service Unavailable` (`status: "degraded", database: "disconnected"`) if MongoDB connection drops.
- **Request Tracing:** Every response includes `X-Request-Id` (and `requestId` in JSON error payloads) for log correlation.
- **Audit Trail:** Authentication events, RBAC denials (`AUTH_RBAC_DENIED`), and staff governance changes (`USER_CREATED`, `USER_UPDATED`, `USER_ROLE_CHANGED`, `USER_STATUS_CHANGED`) are persisted in the append-only `auditlogs` MongoDB collection.

---

## 6. Backup, Secret Rotation & Incident Handling

- **Database Backups:** Enable automated daily point-in-time snapshots on MongoDB; `User`, `AuditLog`, and future clinical/billing collections rely on soft-deactivation (`isActive: false`) rather than hard deletion.
- **Emergency Session Revocation:**
  - Single user: Super Admin sets `isActive: false` or changes role (`tokenVersion` increments, invalidating cookies immediately).
  - Global emergency: Rotate `JWT_SECRET` and restart `/server` to invalidate all active JWT cookies system-wide.
- **Documentation Index:** See [12-test-report.md](./12-test-report.md), [12-security-audit.md](./12-security-audit.md), [12-deployment-guide.md](./12-deployment-guide.md), and [14-environment-variables.md](./14-environment-variables.md).
