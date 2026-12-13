# 🏥 MediCare HMS — Hospital Management System

<p align="center">
  <strong>A full-stack, role-based Hospital Management System (HMS) built with React (JSX), Vite, Tailwind CSS, Node.js, Express, and MongoDB.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/JavaScript-ES2024%20(JSX)-F7DF1E?style=flat-square&logo=javascript&logoColor=black" alt="JavaScript" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Node.js-Express%204-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js & Express" />
  <img src="https://img.shields.io/badge/MongoDB-Mongoose%208-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB & Mongoose" />
  <img src="https://img.shields.io/badge/Auth-HttpOnly%20JWT-0F766E?style=flat-square" alt="HttpOnly JWT" />
  <img src="https://img.shields.io/badge/AI-Google%20Gemini-4285F4?style=flat-square&logo=google&logoColor=white" alt="Google Gemini" />
</p>

---

## Table of Contents

- [1. Overview & Objectives](#1-overview--objectives)
- [2. Key Features](#2-key-features)
- [3. Six-Role Access Control (RBAC)](#3-six-role-access-control-rbac)
- [4. Screenshots](#4-screenshots)
- [5. System Architecture](#5-system-architecture)
- [6. Technology Stack](#6-technology-stack)
- [7. Project Structure](#7-project-structure)
- [8. Local Setup & Installation](#8-local-setup--installation)
- [9. Environment Variables](#9-environment-variables)
- [10. Development & Seed Commands](#10-development--seed-commands)
- [11. Database Configuration](#11-database-configuration)
- [12. Authentication & Authorization Overview](#12-authentication--authorization-overview)
- [13. API Overview](#13-api-overview)
- [14. Testing & Build](#14-testing--build)
- [15. Deployment Guide (Render)](#15-deployment-guide-render)
- [16. Security Considerations](#16-security-considerations)
- [17. Roadmap & Future Improvements](#17-roadmap--future-improvements)
- [18. Contributing](#18-contributing)
- [19. License](#19-license)
- [20. Author & Documentation Index](#20-author--documentation-index)

---

## 1. Overview & Objectives

**MediCare HMS** is a modular, production-oriented Hospital Management System designed for multi-role clinical, administrative, diagnostic, pharmacy, inpatient, and financial operations—paired with a Bengali-first public hospital portal.

### Core Objectives
- **Unified Clinical & Operational Workflows:** Connect appointments, triage vitals, Electronic Medical Records (EMR), prescriptions, diagnostic labs, pharmacy dispensing, bed admissions, and billing in one coherent system.
- **Strict Six-Role RBAC & PHI Isolation:** Enforce least-privilege access server-side across every endpoint, isolating clinical Protected Health Information (PHI) from administrative, accounting, and front-desk roles.
- **Financial & Stock Integrity:** Perform all monetary calculations in integer minor units, maintain append-only payment/refund ledgers, and deduct pharmacy stock atomically with rollback protection.
- **Advisory Server-Side AI:** Integrate Google Gemini exclusively through the backend with PII sanitization, doctor review gates, per-user rate limiting, and graceful `503` degradation when offline.

---

## 2. Key Features

- **Public Hospital Portal (`/`, `/doctors`, `/doctors/:id`):** Bengali healthcare landing page with live doctor search, department filtering, public doctor profiles, chamber schedules, FAQ, and dynamic hospital contact/footer settings.
- **Authentication & Profile Management (`/login`, `/register`, `/app/profile`):** HttpOnly JWT cookie sessions, patient-only public self-registration with linked provisional MRN, password reset (via optional SMTP), session invalidation via `tokenVersion`, activity history, and ImgBB-backed avatar uploads.
- **User, Department & Doctor Administration:** Super Admin provisioning for all staff/admin roles (`doctor`, `receptionist`, `nurse`, `accountant`, `super_admin`), department archiving guards, and doctor profile/schedule management.
- **Appointments & Triage:** Asia/Dhaka slot generation, overlap & concurrent booking protection, check-in, and triage lifecycle transitions.
- **EMR & Prescriptions:** Nurse vitals capture, doctor Draft/Finalized clinical encounters with author-only addenda, `RX-YYYY-NNNN` prescription numbering, and immutable finalized records.
- **Laboratory & Pharmacy:** Configurable nurse lab-publishing gate, authorized private attachment uploads/downloads, medication catalog pricing, negative-stock guards, and atomic dispensing.
- **Wards, Beds & Admissions:** Ward/bed status board (`Available`, `Occupied`, `Cleaning`, `Maintenance`), atomic bed assignment/transfer, billing-clearance gate, and discharge workflow.
- **Billing, Payments & Reports:** Service catalog pricing, Draft/Issued/Paid/Void/Refunded invoices, Stripe Checkout & webhook support, role-scoped analytics (Recharts), and immutable non-PHI audit logs.
- **Gemini AI Assist (`AiAssistPanel`):** Lab report summary, encounter notes summary, patient prescription explanation, symptom-to-department appointment assistant, and non-identifiable hospital analytics.

---

## 3. Six-Role Access Control (RBAC)

MediCare HMS enforces exactly **six canonical roles** (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`):

| Role | Primary Responsibilities | Strict Boundaries |
|---|---|---|
| **Super Admin** (`super_admin`) | Staff/admin provisioning, departments, doctors, wards/beds, service catalog, hospital settings, operational overview, all-domain audit logs | No clinical PHI access, no Invoice CRUD (`403`), no Admission workflows (`403`) |
| **Doctor** (`doctor`) | Assigned patient EMR, clinical encounters & addenda, prescriptions, lab orders/publishing, appointment completion, AI clinical summaries | Restricted to care-scope / assigned patients; cannot access other doctors' appointment stats |
| **Receptionist** (`receptionist`) | Walk-in/portal patient registration, appointment booking/rescheduling/check-in, bed assignment/transfer/discharge, invoice payment collection | Cannot view clinical EMR/labs/prescriptions; cannot void, discount, or refund invoices |
| **Nurse** (`nurse`) | Triage vitals, sample collection, conditional lab result entry (when enabled), ward bed cleaning/maintenance, pharmacy stock & dispensing | Forbidden from AI-004/AI-005 clinical summaries (`403`) and financial/reports endpoints (`403`) |
| **Accountant** (`accountant`) | Invoice creation/issuance, discounts, voids, refunds, payment ledger, medication unit pricing, hospital currency/tax settings, financial reports, billing audit logs | Cannot access clinical PHI; audit log queries locked server-side to `domain=billing` |
| **Patient** (`patient`) | Public self-registration, doctor discovery, self-booking/rescheduling/cancelling, viewing own finalized prescriptions, published lab reports, and invoices | Strict ownership isolation (`IDOR` protection); cannot access staff/admin routes or draft clinical notes |

---

## 4. Screenshots

> Captured directly from the running MediCare HMS application (`1366×768`):

| Public Bengali Homepage | Super Admin Dashboard |
|---|---|
| ![MediCare HMS Public Bengali Homepage](./docs/assets/public-homepage.png) | ![MediCare HMS Super Admin Dashboard](./docs/assets/super-admin-dashboard.png) |

| Doctor Dashboard | Patient Dashboard |
|---|---|
| ![MediCare HMS Doctor Dashboard](./docs/assets/doctor-dashboard.png) | ![MediCare HMS Patient Dashboard](./docs/assets/patient-dashboard.png) |

---

## 5. System Architecture

```mermaid
flowchart LR
  Browser["React 19 + Vite SPA (JSX)"] -->|"Same-Origin /api/v1 (HttpOnly JWT Cookie)"| Proxy["Render Rewrite / Vite Proxy"]
  Proxy --> API["Express 4 REST API"]
  API --> Auth["Auth, RBAC & Zod Middleware"]
  Auth --> Services["Domain Services (Atomic & Audit Logged)"]
  Services --> Mongo[("MongoDB + Mongoose 8")]
  Services --> Gemini["Google Gemini API (Server-Side)"]
  Services --> Stripe["Stripe Checkout & Webhooks"]
  Services --> ImgBB["ImgBB Avatar Upload API"]
  Services --> Storage["Local Private File Storage (Lab PDFs/Images)"]
```

---

## 6. Technology Stack

### Frontend (`/client`)
- **Framework & Build:** React 19 (JavaScript/JSX only), Vite 6, React Router DOM 7
- **Styling & UI:** Tailwind CSS 3, `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge`
- **Motion, Charts & Feedback:** `framer-motion`, `recharts`, `react-toastify`
- **Testing:** Vitest 5, React Testing Library, `@testing-library/jest-dom`, `jsdom`

### Backend (`/server`)
- **Runtime & HTTP:** Node.js (ES Modules), Express 4
- **Database & Validation:** MongoDB, Mongoose 8, Zod 3
- **Security & Auth:** `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `helmet`, `cors`, `express-rate-limit`
- **Integrations & Uploads:** `@google/genai`, `stripe`, `multer`, `nodemailer`, ImgBB HTTP API
- **Testing:** Node.js built-in test runner (`node --test`), `supertest`, `mongodb-memory-server`

---

## 7. Project Structure

```text
hospital-management-system/
├── client/                         # React + Vite frontend (JavaScript/JSX)
│   ├── src/
│   │   ├── components/             # Reusable UI, layout, billing, reports, AI panels
│   │   ├── context/                # AuthContext & LanguageContext
│   │   ├── pages/                  # Public pages & 6-role feature modules
│   │   ├── routes/                 # ProtectedRoute & RoleRoute guards
│   │   ├── services/               # Fetch API client & domain API modules
│   │   └── utils/                  # Role metadata, money formatting, helpers
│   ├── tests/                      # 13 Vitest suites
│   └── package.json
├── server/                         # Node.js + Express REST API (JavaScript ESM)
│   ├── src/
│   │   ├── config/                 # Environment validation & MongoDB connection
│   │   ├── controllers/            # HTTP request handlers
│   │   ├── errors/                 # Normalized AppError hierarchy
│   │   ├── middlewares/            # Auth, RBAC, Zod validation, rate limits, sanitizer
│   │   ├── models/                 # Mongoose schemas & append-only guards
│   │   ├── routes/                 # /api/v1/* Express routers
│   │   ├── seeds/                  # Idempotent dev & Super Admin provisioning scripts
│   │   ├── services/               # Business logic, Gemini, Stripe, ImgBB, audit logs
│   │   └── validators/             # Strict Zod request schemas
│   ├── tests/                      # 19 Node + Supertest integration suites
│   ├── .env.example
│   └── package.json
├── docs/                           # Architecture, SRS, OpenAPI, QA, security & deploy docs
│   └── assets/                     # Preview screenshots
└── README.md
```

---

## 8. Local Setup & Installation

### Prerequisites
- **Node.js** `>= 18` (LTS recommended) and **npm**
- **MongoDB** (local replica set or MongoDB Atlas connection URI)

### 1. Clone & Configure Backend
```bash
git clone https://github.com/mabdullah404/hospital-management-system.git
cd hospital-management-system/server
npm install
cp .env.example .env
```
Edit `server/.env` and set your local `MONGO_URI` and a strong `JWT_SECRET` (minimum 32 characters).

### 2. Install Frontend Dependencies
```bash
cd ../client
npm install
```

---

## 9. Environment Variables

Configure `server/.env` using [`server/.env.example`](./server/.env.example) as the template. **Never commit `.env` files or real credentials.**

| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | Yes | `development`, `test`, or `production` |
| `PORT` | No | Express port (default `5000`) |
| `MONGO_URI` | Yes | MongoDB connection string |
| `JWT_SECRET` | Yes | Strong random secret (`>= 32` chars; non-placeholder) |
| `JWT_EXPIRES_IN` | No | Session TTL (default `8h`) |
| `COOKIE_NAME` | No | Session cookie name (default `medicare_token`) |
| `COOKIE_SAME_SITE` | No | `lax` (same-origin) or `none` (cross-site HTTPS) |
| `CLIENT_URL` | Yes (prod) | Allowed frontend origin(s), comma-separated |
| `TRUST_PROXY` | No | Set `true` behind Render/reverse proxy |
| `FILE_STORAGE_DIR` | No | Private directory for lab attachments (default `./storage/private`) |
| `GEMINI_API_KEY` | Yes (prod) | Server-side Google Gemini key (optional in dev; returns `503` if unset) |
| `GEMINI_MODEL` | No | Gemini model override (default `gemini-3.5-flash-lite`) |
| `IMGBB_API_KEY` | Optional | Server-side ImgBB key for user avatar uploads |
| `STRIPE_SECRET_KEY` | Optional | Stripe secret key for online invoice checkout |
| `STRIPE_PUBLISHABLE_KEY` | Optional | Stripe publishable key exposed via `/settings/public` |
| `STRIPE_WEBHOOK_SECRET` | Optional | Stripe webhook signing secret for `/api/v1/webhooks/stripe` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Optional | Complete SMTP config required to enable password-reset emails |
| `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` | Provisioning | Used only by explicit Super Admin provisioning/reset scripts |

Frontend (`client/`):
- `VITE_API_BASE_URL` (optional; defaults to `/api/v1`, which works with Vite's local `/api` proxy and Render's `/api/*` rewrite rule).

---

## 10. Development & Seed Commands

### Backend (`/server`)
```bash
npm run dev                        # Start Express API with --watch on http://localhost:5000
npm start                          # Start Express API in standard mode
npm test                           # Run all backend Node integration & security tests
npm run seed:demo                  # Idempotently seed synthetic dev data (blocked in production)
npm run provision:super-admin      # Provision primary Super Admin in production (never overwrites existing)
npm run reset:super-admin-password # Explicitly rotate primary Super Admin password in production
```

### Frontend (`/client`)
```bash
npm run dev      # Start Vite dev server on http://localhost:5173 (proxies /api -> localhost:5000)
npm test         # Run Vitest unit & component tests
npm run build    # Build production bundle into client/dist/
npm run preview  # Preview production build locally
```

---

## 11. Database Configuration

- **ODM:** Mongoose 8 (`server/src/config/db.js`).
- **Transactions:** Patient portal registration, pharmacy multi-item dispensing, and inpatient bed assignment/transfer/discharge use MongoDB sessions/atomic updates with compensating rollback where applicable; a **MongoDB replica set** (e.g., MongoDB Atlas) is recommended for full multi-document transaction support.
- **Seed Safety:** All development seed scripts (`seed`, `seed:patients`, `seed:departments`, `seed:doctors`, `seed:appointments`, `seed:demo`) are idempotent and refuse to run when `NODE_ENV=production`.
- **Super Admin Provisioning:** No default password is hardcoded in source control. Provision the primary Super Admin (`mabdullah539629@gmail.com`) by setting `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` in a trusted operator environment and running `npm run provision:super-admin`.

---

## 12. Authentication & Authorization Overview

1. **HttpOnly Cookie Sessions:** `POST /api/v1/auth/login` and `/register` issue a signed JWT inside an `HttpOnly` cookie (`medicare_token`). Tokens are never exposed in JSON response payloads.
2. **Public Session Probe:** `GET /api/v1/auth/session` returns `200 { authenticated: false | true, user }` so public pages inspect session state without triggering `401` console errors.
3. **Immediate Revocation:** `requireAuth` checks `user.isActive` and matches `decoded.tokenVersion === user.tokenVersion` against MongoDB on every protected request; password changes, role updates, and account deactivation immediately invalidate prior tokens.
4. **Public Registration Boundary:** `POST /api/v1/auth/register` uses `.strict()` Zod validation, always assigns `role: "patient"`, and rejects role/status escalation (`400`). Non-patient staff and admin accounts can only be created by an authenticated `super_admin` via `POST /api/v1/users`.

---

## 13. API Overview

All REST endpoints are mounted under `/api/v1` in [`server/src/app.js`](./server/src/app.js) (see [`docs/07-api-documentation.md`](./docs/07-api-documentation.md) and [`docs/openapi.yaml`](./docs/openapi.yaml) for full schemas):

| Prefix | Scope |
|---|---|
| `/api/v1/health` | API & MongoDB health check |
| `/api/v1/auth` | Session probe, patient registration, login, logout, password change/reset |
| `/api/v1/users` | Self-profile (`/me`, `/me/avatar`, `/me/activity`) & Super Admin user CRUD |
| `/api/v1/patients` | Patient directory, registration, and self-profile (`/me`) |
| `/api/v1/departments` | Department CRUD and archiving guards |
| `/api/v1/doctors` | Public doctor directory (`/public`, `/public/:id`) & admin doctor/schedule management |
| `/api/v1/appointments` | Availability slots, booking, check-in, triage, cancellation |
| `/api/v1/vitals` & `/api/v1/encounters` | Nurse vitals, doctor EMR encounters, and addenda |
| `/api/v1/prescriptions` | Draft/Finalized prescriptions (`RX-YYYY-NNNN`) |
| `/api/v1/labs` & `/api/v1/files` | Lab orders, results, publishing, and authorized attachment access |
| `/api/v1/pharmacy` | Medication catalog, stock adjustments, and atomic dispensing |
| `/api/v1/wards` & `/api/v1/admissions` | Ward/bed board, admission lifecycle, transfer, billing clearance, discharge |
| `/api/v1/services` & `/api/v1/settings` | Service catalog, public hospital info (`/public`), and global settings |
| `/api/v1/invoices` & `/api/v1/webhooks/stripe` | Billing, payments, refunds, voids, Stripe Checkout & webhook |
| `/api/v1/reports` | Admin overview, financial reports, appointment analytics, audit logs |
| `/api/v1/ai` | Gemini AI endpoints (`report-summary`, `notes-summary`, `prescription-explanation`, `appointment-assistant`, `hospital-analytics`) |

---

## 14. Testing & Build

Latest verified local test and build runs:

- **Backend Integration & Security Suite (`cd server && npm test`):** **86 / 86 passed** (`19` suites using `mongodb-memory-server` and `supertest`, `0` failed, `0` skipped).
- **Frontend Unit & Component Suite (`cd client && npm test`):** **64 / 64 passed** (`13` test files using Vitest + React Testing Library, `0` failed, `0` skipped).
- **Frontend Production Build (`cd client && npm run build`):** Builds cleanly into `client/dist/` (`0` errors; single-bundle `> 500 kB` chunk advisory noted).
- **Language Check:** `0` TypeScript/TSX files across the codebase (pure JavaScript/JSX).

---

## 15. Deployment Guide (Render)

Recommended two-service Render layout (see [`docs/12-deployment-guide.md`](./docs/12-deployment-guide.md)):

1. **Backend Web Service (`server/`):**
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Environment:** Set `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (exact frontend origin without trailing slash), `TRUST_PROXY=true`, `GEMINI_API_KEY`, and optional `IMGBB_API_KEY` / `STRIPE_*` / `SMTP_*`.
   - **Storage Note:** Render Free filesystems are ephemeral; mount a persistent disk at `FILE_STORAGE_DIR` for durable lab attachment storage in production.

2. **Frontend Static Site (`client/`):**
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`
   - **Environment:** `VITE_API_BASE_URL=/api/v1`
   - **Redirects / Rewrites (in exact order):**
     1. `/api/*` → `https://<your-backend-service>.onrender.com/api/*` (`Rewrite`) — keeps `HttpOnly` cookies first-party same-origin on mobile Chrome/Safari.
     2. `/*` → `/index.html` (`Rewrite`) — SPA fallback.

---

## 16. Security Considerations

- **No Client-Exposed Secrets:** `GEMINI_API_KEY`, `IMGBB_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `JWT_SECRET` remain strictly server-side.
- **Hardening Middleware:** `helmet`, strict CORS origin allowlist with `credentials: true`, `express.json({ limit: '100kb' })`, `sanitizeRequest` NoSQL/prototype-pollution stripping, and auth/AI rate limiters.
- **Audit Privacy:** `AuditLog` is append-only and excludes clinical PHI, passwords, tokens, raw AI prompts, and AI responses.
- **Known Operational Notes:** Live external Gemini/Stripe calls require valid provider keys; cross-role logout followed immediately by a different-role login in the same browser tab can briefly redirect through `/unauthorized` if `ProtectedRoute` preserves the prior `from` path.

---

## 17. Roadmap & Future Improvements

- **Completed (Sprints 1–13 & Post-Sprint Hardening):** Core 6-role RBAC, Patients, Departments, Doctors, Appointments, EMR, Prescriptions, Labs, Pharmacy, Billing/Settings, Wards/Admissions, Reports/Analytics, Gemini AI Suite, Public Hospital Portal, ImgBB Avatar Upload, Stripe Checkout/Webhook integration, and Responsive UI fixes.
- **Planned / Optional Enhancements:**
  - Persistent in-app notification center (`/api/v1/notifications`).
  - Route-level `React.lazy` code-splitting to reduce the main Vite JS bundle size.
  - Replacing remaining `window.confirm` prompts in admin tables with accessible `Modal` confirmations and adding explicit expired-JWT automated tests.

---

## 18. Contributing

1. Fork the repository and create a feature branch from `main`.
2. Keep all code in **JavaScript / JSX** (no TypeScript/TSX).
3. Add or update backend (`server/tests/`) and frontend (`client/tests/`) tests for any behavioral change.
4. Ensure `cd server && npm test`, `cd client && npm test`, and `cd client && npm run build` pass before opening a pull request.

---

## 19. License

A formal open-source license file has **not yet been specified** in this repository.

---

## 20. Author & Documentation Index

- **Author:** MD Abdullah Al Mamun (`mabdullah404`)
- **GitHub:** [https://github.com/mabdullah404/hospital-management-system](https://github.com/mabdullah404/hospital-management-system)

### Internal Documentation
- [`docs/01-project-brief.md`](./docs/01-project-brief.md) — Project Brief & Objectives
- [`docs/03-roles-permissions.md`](./docs/03-roles-permissions.md) — Six-Role RBAC Matrix
- [`docs/05-system-architecture.md`](./docs/05-system-architecture.md) — System Architecture
- [`docs/06-database-design.md`](./docs/06-database-design.md) — MongoDB & Mongoose Schema Design
- [`docs/07-api-documentation.md`](./docs/07-api-documentation.md) & [`docs/openapi.yaml`](./docs/openapi.yaml) — REST API & OpenAPI Specification
- [`docs/12-deployment-guide.md`](./docs/12-deployment-guide.md) — Production Deployment Guide
- [`docs/12-security-audit.md`](./docs/12-security-audit.md) — Security Audit
- [`docs/12-test-report.md`](./docs/12-test-report.md) — QA & Test Report
- [`docs/14-environment-variables.md`](./docs/14-environment-variables.md) — Environment Variables Reference
