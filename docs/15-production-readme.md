# MediCare HMS — Production Operations README

**Document ID:** `15-production-readme.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.0 (Foundation + Module 1 Verified; Modules 2–12 Pending)  
**Last Updated:** 2026-12-06  

---

## 1. Overview

**MediCare HMS** is a decoupled full-stack JavaScript hospital management platform:
- **Client (`/client`):** React.js + Vite (JSX), Tailwind CSS, shadcn/ui component patterns, React Router.
- **Server (`/server`):** Node.js + Express.js REST API, MongoDB + Mongoose, `HttpOnly` JWT cookie auth, 6-role RBAC (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`), Zod validation, Helmet, CORS, and append-only `AuditLog`.

> **Release Scope Notice:** Currently verified for **Authentication, RBAC Foundation, and Module 1 (User & Staff Management)**. Modules 2–12 and Google Gemini AI features are under sequential development; do not promote to live clinical production until all planned modules and QA gates pass.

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
| Backend Integration, Security & Perf Tests | `/server` | `npm test` | Runs `auth.test.js`, `users.test.js`, and `security-db-perf.test.js` (`15/15` passing). |
| Frontend Component & Route Tests | `/client` | `npm test` | Runs Vitest + React Testing Library suite (`5/5` passing). |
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
