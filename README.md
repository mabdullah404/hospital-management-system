# MediCare HMS — AI-Powered Hospital Management System

MediCare HMS is a modular, full-stack JavaScript Hospital Management System built with **React.js + Vite (JSX)**, **Tailwind CSS + shadcn/ui**, **Node.js + Express.js**, **MongoDB + Mongoose**, **JWT HTTP-only Cookie Authentication**, **6-Role RBAC**, and planned server-side **Google Gemini API** integration.

---

## Project Structure

```text
medicare-hms/
├── docs/
│   ├── 01-project-brief.md
│   ├── 02-software-requirements.md
│   ├── 03-roles-permissions.md
│   ├── 04-user-journeys-use-cases.md
│   ├── 05-system-architecture.md
│   ├── 06-database-design.md
│   ├── 07-api-documentation.md
│   ├── openapi.yaml
│   ├── 08-ui-ux-design.md
│   ├── 09-development-roadmap.md
│   ├── 10-implementation-log.md
│   ├── 12-test-report.md
│   ├── 12-security-audit.md
│   ├── 12-deployment-guide.md
│   ├── 14-environment-variables.md
│   └── 15-production-readme.md
├── client/
├── server/
├── .gitignore
└── README.md
```

---

## Current Implementation Status

- **Completed & Verified:**
  - Decoupled `/client` and `/server` JavaScript-only architecture
  - HTTP-only JWT cookie authentication (`/api/v1/auth/*`) with `tokenVersion` revocation
  - 6-Role Least-Privilege RBAC (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`)
  - **Module 1: User and Staff Management** (CRUD, role assignment, status toggle, Last Super Admin guard, Super Admin UI)
  - OWASP ASVS security audit fixes + automated backend (`15/15`) and frontend (`5/5`) test suites
- **Pending Next Approved Modules:** Modules 2–12 (Patients, Doctors, Departments, Appointments, Medical Records, Prescriptions, Labs, Pharmacy, Billing/Payments, Admissions, Reports, and Gemini AI).

---

## Quick Start (Development)

### 1. Backend (`/server`)
```bash
cd server
npm install
# Copy server/.env.example to server/.env and set MONGO_URI, JWT_SECRET,
# SUPER_ADMIN_PASSWORD and SEED_DEFAULT_PASSWORD
npm run seed:demo # Optional: idempotently seeds synthetic accounts and related demo records
npm run dev    # Starts Express API on http://localhost:5000
npm test       # Runs Node test + Supertest + mongodb-memory-server suite
```

### 2. Frontend (`/client`)
```bash
cd client
npm install
npm run dev    # Starts Vite SPA on http://localhost:5173 (proxies /api -> localhost:5000)
npm test       # Runs Vitest + React Testing Library suite
npm run build  # Builds production bundle into client/dist/
```

---

## Development Demo Accounts

Demo accounts are synthetic and seeded only for local/development use. Before running `npm run seed:demo`,
set `SUPER_ADMIN_PASSWORD` and `SEED_DEFAULT_PASSWORD` in `server/.env`. They must be distinct, strong
passwords. The seed stores only bcrypt hashes and never resets an existing account's password.

The sole primary Super Admin is `mabdullah539629@gmail.com` and uses `SUPER_ADMIN_PASSWORD`.
All non-admin demo accounts use `SEED_DEFAULT_PASSWORD`. No other Super Admin demo accounts are
created by the seed.

| ভূমিকা | Demo email |
|---|---|
| সুপার অ্যাডমিন | `mabdullah539629@gmail.com` |
| ডাক্তার | `doctor@medicare.local` |
| ডাক্তার | `farhana.cardiology@medicare.local` |
| ডাক্তার | `mahmud.orthopedic@medicare.local` |
| ডাক্তার | `tasnim.pediatrics@medicare.local` |
| নার্স | `nurse@medicare.local` |
| নার্স | `nusrat.nurse@medicare.local` |
| রিসেপশনিস্ট | `receptionist@medicare.local` |
| রিসেপশনিস্ট | `mehrin.reception@medicare.local` |
| হিসাবরক্ষক | `accountant@medicare.local` |
| হিসাবরক্ষক | `sakib.accountant@medicare.local` |
| রোগী | `patient@medicare.local` |
| রোগী | `saria.patient@medicare.local` |
| রোগী | `imran.patient@medicare.local` |
| রোগী | `nafisa.patient@medicare.local` |

`npm run seed:demo` seeds synthetic accounts, profiles, appointments, prescriptions, lab results,
an admission, an invoice and its payment. Seed scripts are idempotent and are blocked when
`NODE_ENV=production`. Do not use demo records as clinical or financial information.

Production Super Admin accounts are provisioned manually, never at startup. In a trusted operator
environment, set the required production configuration (`NODE_ENV`, `MONGO_URI`, `JWT_SECRET`,
`CLIENT_URL`, and `GEMINI_API_KEY`) plus `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD`, then run
`npm run provision:super-admin` from `server/`. The command hashes the password, creates only a
missing `super_admin`, and leaves existing credentials unchanged.

---

## Documentation Index

- [01-project-brief.md](./docs/01-project-brief.md) — Project Brief & Problem Statement
- [02-software-requirements.md](./docs/02-software-requirements.md) — Software Requirements Specification (SRS)
- [03-roles-permissions.md](./docs/03-roles-permissions.md) — 6-Role RBAC & Least-Privilege Matrix
- [04-user-journeys-use-cases.md](./docs/04-user-journeys-use-cases.md) — User Journeys, Use Cases & Lifecycles
- [05-system-architecture.md](./docs/05-system-architecture.md) — System Architecture & Security Layers
- [06-database-design.md](./docs/06-database-design.md) — MongoDB & Mongoose Schema Blueprint
- [07-api-documentation.md](./docs/07-api-documentation.md) & [openapi.yaml](./docs/openapi.yaml) — REST API & OpenAPI 3.0.3 Draft
- [08-ui-ux-design.md](./docs/08-ui-ux-design.md) — UI/UX Wireframes, Design System & Visual Previews
- [09-development-roadmap.md](./docs/09-development-roadmap.md) — Sprint Breakdown & Master Checklist
- [10-implementation-log.md](./docs/10-implementation-log.md) — Implementation History & Verification Log
- [12-test-report.md](./docs/12-test-report.md) — QA Audit & Test Report
- [12-security-audit.md](./docs/12-security-audit.md) — OWASP ASVS Security Audit
- [12-deployment-guide.md](./docs/12-deployment-guide.md) — Production Deployment Guide
- [14-environment-variables.md](./docs/14-environment-variables.md) — Environment Variable Reference
- [15-production-readme.md](./docs/15-production-readme.md) — Production Operations README
