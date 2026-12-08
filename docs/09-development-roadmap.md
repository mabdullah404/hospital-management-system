# MediCare HMS — Development Roadmap & Execution Plan

**Document ID:** `09-development-roadmap.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.2  
**Status:** Reconciled — Updated per Stakeholder Final Implementation Decisions  
**Date:** 2026-12-06  
**Prepared By:** Senior Technical Project Manager  
**References:** [01-project-brief.md](./01-project-brief.md), [02-software-requirements.md](./02-software-requirements.md), [03-roles-permissions.md](./03-roles-permissions.md), [04-user-journeys-use-cases.md](./04-user-journeys-use-cases.md), [05-system-architecture.md](./05-system-architecture.md), [06-database-design.md](./06-database-design.md), [07-api-documentation.md](./07-api-documentation.md), [08-ui-ux-design.md](./08-ui-ux-design.md)

> **Revision Note (v1.2):** Finalized `User.permissions.canPublishLabResults` (default `false`, `super_admin`-only toggle via `PATCH /users/:id/permissions`, backend-enforced), **Recharts** for Reports & AI Hospital Analytics (`FE-018`/`FE-023`), and **integer minor-unit money (`amountMinor` + `currencyCode` + `HospitalSettings.minorUnitDigits`)** across `DB`/`BE`/`FE`/`QA` tasks—clearing all remaining open roadmap questions. Builds on v1.1.

---

## 1. MVP Definition

### 1.1 MediCare HMS v1.0 Confirmed Full Scope
MediCare HMS v1.0 delivers the complete 12-module hospital operations platform and 5 Gemini AI capabilities adhering strictly to all architectural and security constraints (JavaScript-only `.js`/`.jsx`, separate `/client` and `/server`, `HttpOnly` JWT cookie auth, 6-role least-privilege RBAC, server-only Google Gemini API, and synthetic dummy seed data):

1. **Identity & Access Foundation + Module 1 (Completed):** Login/logout, `HttpOnly` JWT sessions with `tokenVersion` revocation, 6-role RBAC (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`), and Super Admin User & Staff CRUD.
2. **Patient Onboarding & Portal Provisioning (Module 2):** Receptionist patient registration (unique MRN) with optional `createPortalAccount: true`, public self-registration, and role-based PHI masking.
3. **Facility Hierarchy (Modules 3 & 4 — Ordered by Dependency):** **Department Management** implemented *before* **Doctor Management** because `DoctorProfile.departmentId` requires an existing `Department`.
4. **Outpatient Scheduling, EMR, Rx & Lab Diagnostics (Modules 5–8):** Conflict-free slot booking, Nurse triage/vitals, SOAP encounters (`Draft` → `Finalized` + addendums), digital prescriptions, and Lab Orders with PDF/image uploads (`StoredFile`) and publishing by `Doctor` and authorized `Nurse` (`AuditLog` tracked).
5. **Pharmacy Inventory & Dispensing (Module 9):** `Medication` collection CRUD, stock adjustments, and atomic dispense queue within the 6 canonical roles.
6. **Configurable Billing, Inpatient Admissions & Reports (Modules 10–12):** `HospitalSettings` (configurable currency, tax, bed cleaning, partial-payment discharge), `ServiceCatalog`, `Invoice` + `PaymentTransaction`, `Ward`/`Bed`/`Admission` lifecycle, and operational/financial/audit reports.
7. **Assistive Gemini AI Suite (All 5 Features Confirmed):**
   - **Medical Report Summarizer** (`doctor`, requires doctor review)
   - **Doctor Notes Summarizer** (`doctor`, requires doctor review)
   - **Prescription Explanation** (`patient` own, `doctor`)
   - **AI Appointment Assistant** (`patient`, `receptionist`)
   - **AI Hospital Analytics** (`super_admin`, `accountant` — strictly aggregated non-identifiable data only)

---

## 2. Development Phases

| Phase | Focus Area | Primary Deliverables | Gate Outcome |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Project & Environment Setup | Separate `/client` & `/server` workspaces, `.env.example`, `.gitignore`, MongoDB connector, Express/Vite skeletons | Clean JS-only repos booting locally |
| **Phase 1** | Core Identity, RBAC & Facility Config | `User`, `Department`, `DoctorProfile`, `ServiceCatalog`, `AuditLog` schemas; HTTP-only auth; Admin UI; Dev seed v1 | Authenticated 6-role shell & RBAC active |
| **Phase 2** | Intake, Scheduling & Triage | `Patient`, `Appointment`, `Vitals` schemas; MRN & slot availability APIs; Public site, Receptionist & Nurse UIs | Patient booked, checked-in & triaged |
| **Phase 3** | Clinical EMR, Rx & Diagnostics | `Encounter`, `Prescription`, `LabOrder` schemas; Consultation Split View; Lab result flow; Patient Portal records | End-to-end outpatient care complete |
| **Phase 4** | Billing, Finance & Gemini AI | `Invoice`, `PaymentTransaction` engine; Accountant UI; Reports; Server Gemini Gateway + `AiAssistPanel` | Full billing & AI workflows live |
| **Phase 5** | Inpatient/Pharmacy (Conditional) & QA Hardening | `Ward`/`Bed`/`Admission` (+ optional Pharmacy/Files); Full RBAC/IDOR tests; Responsive QA; Release sign-off | Verified, demo-ready MVP |

---

## 3. Sprint Breakdown (6 Sprints)

*Assumes 1-week focused engineering sprints (adjustable to 2-week sprints for larger teams). Tasks are ordered by dependency and priority (`P0` = Critical Path, `P1` = High Value, `P2` = Conditional/Enhancement).*

| Sprint | Sprint Goal | Key Task IDs | Exit Milestone |
| :--- | :--- | :--- | :--- |
| **Sprint 1** | Workspace setup, DB foundation, Auth, RBAC, Admin & Facility Catalog | `DB-001`–`DB-004`, `DB-011`, `BE-001`–`BE-008`, `FE-001`–`FE-008` | Users log in via HTTP-only cookies; Super Admin manages staff & catalog |
| **Sprint 2** | Public site, Patient registration, Doctor schedules, Appointments & Nurse Triage | `DB-005`–`DB-006`, `BE-009`–`BE-012`, `FE-009`–`FE-013` | Conflict-free booking → Check-in → Nurse vitals → `Ready_For_Doctor` |
| **Sprint 3** | Clinical Encounters, Addendums, Prescriptions, Labs & Patient Records Portal | `DB-007`–`DB-008`, `BE-013`–`BE-015`, `FE-014`–`FE-016` | Doctor consults & finalizes EMR/Rx/Labs; Patient views own published records |
| **Sprint 4** | Billing Engine, Simulated Payments, Accountant Ledger & Reports | `DB-010`, `BE-019`–`BE-021`, `FE-017`–`FE-018` | Receptionist bills/collects; Accountant reconciles/voids/refunds; Reports live |
| **Sprint 5** | Google Gemini AI Gateway + Inpatient Admissions & Provisional Pharmacy | `DB-009`, `DB-012`, `BE-016`–`BE-018`, `AI-001`–`AI-008`, `FE-019`–`FE-021` | All 3 Gemini AI features live with fallbacks; Inpatient & Pharmacy flows active |
| **Sprint 6** | Comprehensive Testing, RBAC/IDOR Security Audit, Mobile QA & Seed Polish | `QA-001`–`QA-012`, `FE-022`, `BE-022` | Zero critical bugs; all Acceptance Criteria (`AC-001`–`AC-008`) verified |

---

## 4. Task Dependencies

### 4.1 Critical Path Dependency Graph

```mermaid
flowchart LR
    M1["Foundation + Module 1: Auth, RBAC & Users (DONE)"] --> M2["Module 2: Patient Management (+ createPortalAccount)"]
    M1 --> M4["Module 3 (Order): Department Management"]
    M4 --> M3["Module 4 (Order): Doctor Management (needs departmentId)"]
    M2 --> M5["Module 5: Appointment Management"]
    M3 --> M5
    M5 --> M6["Module 6: Medical Records (Vitals & Encounters)"]
    M6 --> M7["Module 7: Prescription Management"]
    M6 --> M8["Module 8: Laboratory (+ PDF/Image Uploads & Nurse Publish)"]
    M7 --> M9["Module 9: Pharmacy (Medication Inventory & Dispense)"]
    M5 --> M10["Module 10: Billing, Payments & HospitalSettings"]
    M8 --> M10
    M6 --> M11["Module 11: Bed & Admission Management"]
    M10 --> M11
    M10 --> M12["Module 12: Reports & Analytics"]
    M11 --> M12
    M8 --> AI["AI Suite: 5 Gemini Features (Report/Notes/Rx/Appt/Analytics)"]
    M12 --> AI
    AI --> QA["Final E2E, RBAC, AI & Security QA"]
```

### 4.2 Blocking Dependencies Summary
- **Department Management before Doctor Management:** `DoctorProfile.departmentId` is a required `ObjectId` referencing `Department`, so `Department` CRUD must precede `DoctorProfile` creation.
- **Patient (`createPortalAccount`) & `Counter`:** Module 2 introduces atomic `Counter` for `MRN` generation and optionally creates a linked `User` (`role: 'patient'`) inside `POST /api/v1/patients`.
- **Service Catalog & `HospitalSettings`:** Required prior to Lab Orders, Bed daily rates, and configurable currency/tax/discharge billing rules.
- **Published Labs, Finalized Encounters/Prescriptions & Aggregates:** Required before Gemini AI endpoints (`Report Summarizer`, `Notes Summarizer`, `Prescription Explanation`, and non-identifiable `Hospital Analytics`).

---

## 5. Database Tasks (`DB-001` – `DB-012`)

| ID | Task | Priority | Sprint | Depends On |
| :--- | :--- | :---: | :---: | :--- |
| **DB-001** | Configure Mongoose connection manager, graceful shutdown, and `.env` URI validation | P0 | 1 | — |
| **DB-002** | Implement atomic `Counter` schema/helper for `MRN`, `APT`, `ENC`, `RX`, `LAB`, `ADM`, `INV`, `TXN` IDs | P0 | 1 | `DB-001` |
| **DB-003** | Create `User` schema (`passwordHash` `select: false`, `tokenVersion`, `permissions.canPublishLabResults` default `false`, 6-role enum) & `AuditLog` append-only schema | P0 | 1 | `DB-001` |
| **DB-004** | Create `Department`, `DoctorProfile` (weeklySchedule), and `ServiceCatalog` schemas + indexes | P0 | 1 | `DB-003` |
| **DB-005** | Create `Patient` schema (`mrn` unique, sparse unique `userId`, embedded `allergies`/`emergencyContact`) | P0 | 2 | `DB-002`, `DB-003` |
| **DB-006** | Create `Appointment` (with partial unique active-slot index) and `Vitals` (physiological bounds) schemas | P0 | 2 | `DB-004`, `DB-005` |
| **DB-007** | Create `Encounter` (embedded `addendums[]`, finalization lock) and `Prescription` schemas | P0 | 3 | `DB-006` |
| **DB-008** | Create `LabOrder` schema (embedded `results[]`, status enum, service ref) | P0 | 3 | `DB-004`, `DB-007` |
| **DB-009** | Create `Ward`, `Bed` (compound `{ wardId, bedNumber }` unique), and `Admission` schemas | P1 | 5 | `DB-004`, `DB-005` |
| **DB-010** | Create `Invoice` & append-only `PaymentTransaction` schemas using integer minor units (`amountMinor`/`*Minor`, `currencyCode`, `minorUnitDigits`, PHI-free `lineItems[]`) | P0 | 4 | `DB-004`, `DB-005`, `DB-012` |
| **DB-011** | Build reproducible development seed script (`seed.js`) with synthetic dummy users (all 6 roles), depts, catalog, sample patients/visits | P0 | 1 (expanded 2–5) | `DB-003`–`DB-010` |
| **DB-012** | Create `Medication` (Pharmacy §10), `StoredFile` (v1 Lab PDF/image uploads), and `HospitalSettings` (configurable rules) schemas | P1 | 5 | `DB-001` |

---

## 6. Backend Tasks (`BE-001` – `BE-022`)

| ID | Task | Priority | Sprint | Depends On |
| :--- | :--- | :---: | :---: | :--- |
| **BE-001** | Initialize `/server` Express app (`package.json`, JS-only structure, Helmet, CORS `credentials: true`, cookie-parser, NoSQL sanitizer) | P0 | 1 | — |
| **BE-002** | Implement typed `AppError` hierarchy, `asyncHandler`, Mongoose error normalizer, and centralized error middleware | P0 | 1 | `BE-001` |
| **BE-003** | Implement request DTO validator middleware and pagination/query helpers | P0 | 1 | `BE-002` |
| **BE-004** | Implement Auth service & routes (`/auth/login`, `/logout`, `/me`, `/change-password`, optional `/register`) with `HttpOnly` JWT cookie + `bcrypt` | P0 | 1 | `DB-003`, `BE-002` |
| **BE-005** | Implement `requireAuth` (`isActive` + `tokenVersion` check), `requireRole`, and Auth/AI rate limiters | P0 | 1 | `BE-004` |
| **BE-006** | Implement `AuditLog` writer service (non-PHI metadata) and `GET /reports/audit-logs` | P0 | 1 | `DB-003`, `BE-005` |
| **BE-007** | Implement User & Staff Governance APIs (`/users`, `/users/me`, `/:id/role`, `/:id/status`, and `/:id/permissions` for `canPublishLabResults`) | P0 | 1 | `BE-005`, `BE-006` |
| **BE-008** | Implement Department, Doctor Profile/Schedule, and Service Catalog APIs (`/departments`, `/doctors`, `/services`) | P0 | 1 | `DB-004`, `BE-005` |
| **BE-009** | Implement Patient Registration, Search, `/patients/me`, `/emr`, and role-based PHI DTO projection masks | P0 | 2 | `DB-005`, `BE-005` |
| **BE-010** | Implement Doctor Availability slot calculator (`GET /doctors/:id/availability`) | P0 | 2 | `DB-006`, `BE-008` |
| **BE-011** | Implement Appointment Booking, Conflict Check, Reschedule & State Machine (`PATCH .../status`) | P0 | 2 | `DB-006`, `BE-009`, `BE-010` |
| **BE-012** | Implement Vitals APIs (`POST /vitals`, `GET /patients/:patientId/vitals`) | P0 | 2 | `DB-006`, `BE-011` |
| **BE-013** | Implement Clinical Encounter APIs (Draft CRUD, Finalize lock, Addendums) | P0 | 3 | `DB-007`, `BE-011` |
| **BE-014** | Implement Prescription APIs (Draft CRUD, Finalize lock, patient/nurse scoped reads) | P0 | 3 | `DB-007`, `BE-013` |
| **BE-015** | Implement Laboratory Order, Sample Status, PDF/Image Attachment Upload, and Doctor/Authorized-Nurse Result Publication (`/labs`) | P0 | 3 | `DB-008`, `BE-013`, `BE-018` |
| **BE-016** | Implement Wards/Beds & Inpatient Admission Lifecycle APIs (atomic bed assign/transfer, configurable cleaning & partial-pay clearances, discharge) | P1 | 5 | `DB-009`, `BE-013`, `BE-019` |
| **BE-017** | Implement Pharmacy `Medication` Catalog, Stock Adjustment & Dispense Queue APIs (`/pharmacy/*`) within 6-role RBAC | P1 | 5 | `DB-012`, `BE-014` |
| **BE-018** | Implement v1 Storage Adapter (`localStorageProvider`) + `GET /api/v1/files/:id` RBAC download proxy for Lab PDF/image uploads | P1 | 3/5 | `DB-012`, `BE-005` |
| **BE-019** | Implement `HospitalSettings` (`/settings` incl. `minorUnitDigits`) + Server-Authoritative integer minor-unit Invoice Generation, Draft Update, Issue, Void & Simulated Refund APIs | P0 | 4 | `DB-010`, `DB-012`, `BE-008`, `BE-009` |
| **BE-020** | Implement integer minor-unit Simulated Payment Engine (`POST /invoices/:id/payments`) & `PaymentTransaction` (`amountMinor`, `currencyCode`) updates | P0 | 4 | `BE-019` |
| **BE-021** | Implement Reports APIs (`/reports/admin-overview`, `/financial`, `/appointments`) with PHI masking | P1 | 4 | `BE-006`, `BE-011`, `BE-020` |
| **BE-022** | Final backend security audit (helmet headers, secret checks, query scoping review) | P0 | 6 | All `BE-*` |

---

## 7. Frontend Tasks (`FE-001` – `FE-022`)

| ID | Task | Priority | Sprint | Depends On |
| :--- | :--- | :---: | :---: | :--- |
| **FE-001** | Initialize `/client` React + Vite (JSX) + Tailwind CSS + shadcn/ui + React Router + healthcare blue/white theme tokens (`08-ui-ux-design.md`) | P0 | 1 | — |
| **FE-002** | Build centralized HTTP client (`credentials: 'include'`, `401` interceptor, standardized error parsing) | P0 | 1 | `FE-001` |
| **FE-003** | Implement `AuthContext` (`/auth/me` boot hydration, login/logout state) and `ProtectedRoute` / `RoleRoute` guards | P0 | 1 | `FE-002`, `BE-004` |
| **FE-004** | Build `AppShell`, `RoleSidebar` (dynamic 6-role menu), Top Header, and mobile `Sheet` drawer | P0 | 1 | `FE-001`, `FE-003` |
| **FE-005** | Build reusable shared UI kit (`KpiStatCard`, `StatusBadge`, `DataTable`, `ConfirmActionDialog`, Toast/Empty/Error states) | P0 | 1 | `FE-001` |
| **FE-006** | Build Unified Login page (`/login`) & Provisional Patient Registration page (`/register`) | P0 | 1 | `FE-003`, `BE-004` |
| **FE-007** | Build Super Admin Dashboard, Staff/Role Management (`canPublishLabResults` toggle for nurses), Departments & Service Catalog pages | P0 | 1 | `FE-004`–`FE-005`, `BE-007`–`BE-008` |
| **FE-008** | Build Public Website pages (`/`, `/departments`, `/doctors`, `/services`, `/about`, `/contact`) | P1 | 2 | `FE-001`, `BE-008` |
| **FE-009** | Build Receptionist Dashboard, Patient Directory/Registration & Edit forms | P0 | 2 | `FE-004`–`FE-005`, `BE-009` |
| **FE-010** | Build `AppointmentSlotPicker`, Booking Wizard, and Receptionist Check-In / Queue Board | P0 | 2 | `FE-009`, `BE-010`, `BE-011` |
| **FE-011** | Build Nurse Dashboard, Triage Queue (`Checked_In`), and `VitalsCardGrid` capture modal/page | P0 | 2 | `FE-004`–`FE-005`, `BE-012` |
| **FE-012** | Build Doctor Dashboard, Today's Queue, and `My Schedule` availability editor | P0 | 2 | `FE-004`–`FE-005`, `BE-008`, `BE-011` |
| **FE-013** | Build Patient Portal Home, My Appointments, Book Visit, and My Profile pages | P0 | 2 | `FE-004`, `FE-010`, `BE-009` |
| **FE-014** | Build Doctor Split Clinical Workspace (`PatientBanner` with allergy alerts, SOAP Encounter form, Finalize, Addendums) | P0 | 3 | `FE-012`, `BE-013` |
| **FE-015** | Build E-Prescription Builder & Viewer + Laboratory Ordering, Nurse Sample Queue & Result Entry/Viewer | P0 | 3 | `FE-014`, `BE-014`, `BE-015` |
| **FE-016** | Build Patient Portal Finalized Prescriptions, Lab Reports & Vitals History views | P0 | 3 | `FE-013`, `BE-014`, `BE-015` |
| **FE-017** | Build Receptionist Front-Desk Invoice Generator & Simulated Payment Collector + Patient `My Billing` view (`minorUnitDigits` conversion & display helpers) | P0 | 4 | `FE-009`, `FE-013`, `BE-019`, `BE-020` |
| **FE-018** | Build Accountant Dashboard, Invoice Reconciliation, Void/Refund dialogs, Reports & AI Hospital Analytics visualizations (**Recharts**), and Billing Audit viewer | P0 | 4 | `FE-004`, `BE-019`–`BE-021` |
| **FE-019** | Build `AiAssistPanel` component (loading shimmer, `503` fallback, mandatory disclaimer) & wire into Doctor, Patient, and Receptionist screens | P1 | 5 | `FE-014`–`FE-016`, `AI-004`–`AI-006` |
| **FE-020** | Build Inpatient Ward/Bed Board & Admission/Discharge Clearance workflows (`Doctor`, `Nurse`, `Receptionist`, `Accountant`) | P1 | 5 | `FE-004`, `BE-016` |
| **FE-021** | Build Pharmacy Catalog (`Super Admin`/`Accountant` minor-unit pricing) & Dispense Queue (`Nurse`/`Doctor`) views | P1 | 5 | `FE-004`, `BE-017` |
| **FE-022** | Mobile responsiveness & accessibility pass (`375px`, `768px`, `1280px`, table-to-card fallbacks, `44px` touch targets) | P0 | 6 | `FE-001`–`FE-021` |

---

## 8. AI Integration Tasks (`AI-001` – `AI-008`)

| ID | Task | Priority | Sprint | Depends On |
| :--- | :--- | :---: | :---: | :--- |
| **AI-001** | Install & configure official Google Gemini SDK in `/server` using `process.env.GEMINI_API_KEY` with fail-fast config check | P1 | 5 | `BE-001` |
| **AI-002** | Build `piiSanitizer` utility to strip patient names, MRN, phone, email, address, and DOB before prompt construction | P0 | 5 | — |
| **AI-003** | Build centralized Gemini Gateway service (`gemini.service.js`) with 15–20s timeout, structured JSON/text output, and `503` fallback error mapping | P0 | 5 | `AI-001`, `AI-002` |
| **AI-004** | Implement `POST /api/v1/ai/report-summary` (Medical Report Summarizer — `doctor`, requires doctor review) | P1 | 5 | `AI-003`, `BE-015` |
| **AI-005** | Implement `POST /api/v1/ai/notes-summary` (Doctor Notes Summarizer — `doctor`, requires doctor review) | P1 | 5 | `AI-003`, `BE-013` |
| **AI-006** | Implement `POST /api/v1/ai/prescription-explanation` (`patient` own finalized / `doctor`) | P1 | 5 | `AI-003`, `BE-014` |
| **AI-007** | Implement `POST /api/v1/ai/appointment-assistant` (`patient` / `receptionist`, non-diagnostic) | P1 | 5 | `AI-003`, `BE-008`, `BE-011` |
| **AI-008** | Implement `POST /api/v1/ai/hospital-analytics` (`super_admin` / `accountant`, strictly aggregated non-identifiable data only) + rate limits & audit logs | P0 | 5 | `AI-003`, `BE-021` |
| **AI-009** | Verify mandatory doctor-review/non-diagnostic disclaimers and UI resilience when Gemini key is invalid/offline | P0 | 6 | `AI-004`–`AI-008`, `FE-019` |

---

## 9. Testing Tasks (`QA-001` – `QA-012`)

| ID | Task | Priority | Sprint | Depends On |
| :--- | :--- | :---: | :---: | :--- |
| **QA-001** | Unit test server utilities: `piiSanitizer`, integer minor-unit money/invoice subtotal/tax/partial-payment math (0/2/3-decimal currencies, zero floats), state-machine validators | P0 | 4–5 | `BE-011`, `BE-019`, `AI-002` |
| **QA-002** | Integration tests for Auth (`login`, `HttpOnly` cookie flags, `logout`, `me`, `change-password`, `tokenVersion` revocation) | P0 | 1 / 6 | `BE-004`, `BE-005` |
| **QA-003** | Comprehensive **6-Role RBAC & IDOR Negative Test Matrix** (verify `401`/`403` across every protected route and cross-patient IDs) | P0 | 6 | All `BE-*` |
| **QA-004** | Verify clinical PHI masking for `accountant`, `receptionist`, and `super_admin` across `/patients`, `/appointments`, `/invoices`, `/reports` | P0 | 6 | `BE-009`, `BE-019`, `BE-021` |
| **QA-005** | Concurrency/conflict tests: double-booking same doctor slot (`409`), double-assigning same bed (`409`), editing finalized encounter (`409`) | P0 | 6 | `BE-011`, `BE-013`, `BE-016` |
| **QA-006** | Billing integrity & Nurse permission tests: server-authoritative minor-unit pricing, float/overpayment rejection (`400`), currency mismatch check, `canPublishLabResults` enforcement (`403`), refund ledger math | P0 | 6 | `BE-015`, `BE-019`, `BE-020` |
| **QA-007** | Gemini AI integration & failure-mode tests (mocked/live timeout → `503` fallback, `429` rate limit, PII stripped, disclaimers present) | P0 | 6 | `AI-004`–`AI-007` |
| **QA-008** | End-to-End UI flow verification: Outpatient journey (Register → Book → Check-In → Triage → Consult/Rx/Lab → Bill/Pay → Patient View) | P0 | 6 | `FE-001`–`FE-018` |
| **QA-009** | End-to-End UI flow verification: Inpatient journey (Admit order → Bed assign → Ward vitals → Discharge clearances → Bed freed) | P1 | 6 | `FE-020` |
| **QA-010** | Responsive & accessibility check across `375px`, `768px`, and `1280px` viewports (no overflow, keyboard nav, contrast) | P0 | 6 | `FE-022` |
| **QA-011** | Repository compliance audit: confirm zero `.ts`/`.tsx` files (`SC-001`), separate `/client` & `/server` (`SC-002`), and valid `.env.example` | P0 | 6 | All |
| **QA-012** | Secret hygiene scan: verify zero committed `.env` files, API keys, DB URIs, or JWT secrets in codebase or client bundle (`AC-007`) | P0 | 6 | All |

---

## 10. Acceptance Criteria (Release Gate)

Mapped directly to [02-software-requirements.md](./02-software-requirements.md) (`AC-001` – `AC-008`) and design specifications `03`–`08`:

1. **Architecture & Stack (`AC-001`):** Separate `/client` (React + Vite JSX + Tailwind + shadcn/ui) and `/server` (Node + Express + Mongoose) folders; zero TypeScript files; clean install & build.
2. **Cookie Auth & Revocation (`AC-002`):** Login sets `HttpOnly`, `SameSite` JWT cookie; `document.cookie` cannot access token; role change or deactivation revokes existing sessions immediately.
3. **RBAC, IDOR & PHI Isolation (`AC-003`):** All 6 roles enforce least-privilege access; cross-patient lookups fail (`403`/`404`); `accountant` and `receptionist` responses contain zero clinical diagnoses/vitals/notes.
4. **End-to-End Workflows (`AC-004`):** Outpatient (and approved Inpatient/Pharmacy) lifecycles complete end-to-end with conflict prevention and finalized-record immutability using synthetic dummy data.
5. **Gemini AI Safety & Resilience (`AC-005`, `AC-006`):** `GEMINI_API_KEY` stays strictly server-side; direct PII is stripped; disclaimers display in UI; AI downtime degrades gracefully (`503`) without blocking core HMS tasks.
6. **Secret Hygiene & Responsive UI (`AC-007`, `AC-008`):** Zero secrets in Git/client bundle; clean layouts at `375px`, `768px`, and `1280px`.

---

## 11. Definition of Done (DoD)

No task or sprint is marked complete until every criterion below is met:
- [ ] Written strictly in modular JavaScript (`.js` / `.jsx`) following project architecture layers (`Routes → Middlewares → Controllers → Services → Models`).
- [ ] Protected backend routes enforce `requireAuth`, `requireRole`, input validation, ownership checks, and role-based DTO masking.
- [ ] Associated unit/integration/manual verification tests executed and passing after final edits.
- [ ] No hardcoded secrets, API keys, or real patient data; `.env.example` updated if new env variables were added.
- [ ] UI components match the blue-and-white healthcare design system (`08-ui-ux-design.md`), handle loading/empty/error states cleanly, and render responsively.
- [ ] Documentation updated in `/docs` if any approved contract changed (with reason explained per Rule 7).

---

## 12. Risk Assessment

| ID | Risk | Likelihood | Impact | Severity | Mitigation Strategy |
| :--- | :--- | :---: | :---: | :---: | :--- |
| **RISK-01** | **Unresolved Scope Ambiguities (`UCR-001`–`UCR-009`)** cause mid-build rework (e.g., Pharmacy role, Lab publisher, File uploads). | High | High | **High** | Obtain stakeholder sign-off on open questions before starting Sprint 2/5; isolate Inpatient, Pharmacy, and File Storage behind modular routers/services. |
| **RISK-02** | **Cross-Role PHI Leak or IDOR Bug** exposes clinical notes to Accountant/Receptionist or peer Patients. | Medium | Critical | **Critical** | Enforce query-level ownership scoping + explicit role-based DTO projection mappers + mandatory `QA-003`/`QA-004` negative test suite. |
| **RISK-03** | **HttpOnly Cookie Blocked in Local Dev / Cross-Origin** due to CORS/SameSite misconfiguration. | Medium | High | **High** | Configure Vite `/api` dev proxy or exact `localhost` origin allowlist with `credentials: true` and `sameSite: 'lax'` in Sprint 1 (`BE-001`, `FE-002`). |
| **RISK-04** | **Google Gemini API Rate Limits, Latency, or Hallucinated Medical Advice.** | Medium | High | **High** | Enforce per-user rate limits, 15–20s timeout, `503` graceful fallback, strict non-diagnostic system prompts, and visible UI disclaimers. |
| **RISK-05** | **Race Conditions in Appointment Slots or Inpatient Bed Assignment.** | Medium | High | **High** | Back service checks with MongoDB partial unique index (`appointments`) and atomic `findOneAndUpdate({ _id, status: 'Available' })` (`beds`). |
| **RISK-06** | **PII Sent to External Gemini API.** | Low | Critical | **Critical** | Route all AI prompts through `piiSanitizer` (`AI-002`) stripping names, MRNs, phones, emails, DOB, and addresses, verified by unit tests (`QA-001`). |
| **RISK-07** | **Accidental Secret Exposure or TypeScript File Generation.** | Low | Critical | **Critical** | Maintain strict `.gitignore` for `.env`/`storage`, use `.env.example`, and run automated file-extension & secret scans in Sprint 6 (`QA-011`, `QA-012`). |

---

## 13. Master Development Checklist (Ordered by Sequential Module Execution)

### Foundation & Module 1 — User and Staff Management *(Completed & Verified)*
- [x] `BE-001` / `FE-001`: Scaffold `/server` (Express ESM) & `/client` (React + Vite JSX + Tailwind + shadcn/ui patterns)
- [x] `DB-001`, `DB-003`: Connect MongoDB + create `User` & immutable `AuditLog` schemas
- [x] `BE-002` – `BE-006`: Error middleware, Zod + NoSQL/prototype sanitizer, HTTP-only JWT auth, 6-role RBAC + `tokenVersion` guard
- [x] `BE-007` / `FE-002` – `FE-007`: Module 1 User & Staff CRUD + Super Admin UI + OWASP ASVS security fixes + automated tests (`15/15` server, `5/5` client)

### Module 2 — Patient Management *(Completed)*
- [x] `DB-002` / `DB-005`: Atomic `Counter` helper + `Patient` schema (`mrn`, sparse `userId`, allergies/emergency contact)
- [x] `BE-009` / `FE-009`: Patient CRUD, optional `createPortalAccount` (`patient` role), `/patients/me`, role-based PHI DTO masking, UI & tests

### Module 3 & Module 4 — Department Management → Doctor Management *(Completed)*
- [x] **Department Management:** `Department` schema, CRUD APIs (`/departments`), Super Admin Department UI & tests
- [x] **Doctor Management:** `DoctorProfile` schema (requiring `departmentId`), schedule/availability APIs (`/doctors`), Doctor Directory/Schedule UI & tests

### Modules 5–8 — Appointments, Medical Records, Prescriptions & Laboratory *(Completed)*
- [x] **Module 5 (`Appointment Management`):** `Appointment` partial-unique slot index, booking/check-in/status lifecycle, `AppointmentSlotPicker` UI & tests
- [x] **Module 6 (`Medical Records`):** `Vitals` & `Encounter` (`Draft` → `Finalized` + `addendums[]`), Nurse Triage & Doctor Split Workspace UI & tests
- [x] **Module 7 (`Prescription Management`):** `Prescription` schema, Doctor E-Rx Builder, Patient finalized view & tests
- [x] **Module 8 (`Laboratory Management`):** `LabOrder` + `StoredFile` PDF/image upload/download proxy, Doctor & authorized Nurse result publishing (`AuditLog`) & tests

### Modules 9–12 — Pharmacy, Billing, Admissions & Reports *(Completed)*
- [x] **Module 9 (`Pharmacy Management`):** `Medication` inventory schema, stock adjustments, atomic dispense queue & tests
- [x] **Module 10 (`Billing & Payments`):** `ServiceCatalog`, `HospitalSettings` (currency/tax/discharge rules), `Invoice`, `PaymentTransaction` & tests
- [x] **Module 11 (`Bed & Admission Management`):** `Ward`, `Bed` (configurable `Cleaning`/`Available`), `Admission` lifecycle & tests
- [x] **Module 12 (`Reports & Analytics`):** Operational, Financial, Appointment & Audit Log reports UI/APIs & tests

### AI Suite & Final Verification
- [x] `AI-001` – `AI-009` / `FE-019`: Server-side Gemini Gateway (`@google/genai`), `piiSanitizer`, all 5 AI endpoints (`Report Summarizer`, `Doctor Notes Summarizer`, `Prescription Explanation`, `AI Appointment Assistant`, aggregated non-identifiable `AI Hospital Analytics`), doctor-review UI disclaimers & tests
- [ ] `QA-003` – `QA-012`: Full cross-module RBAC/IDOR matrix, live multi-viewport responsive UI check (`QA-010` PASS at `375px`/`768px`/`1280px`), staging replica-set MongoDB transaction rollback (`TX_ROLLED_BACK=true`), `QA-007` live Google Gemini API 5-endpoint smoke test (`PASS` on `gemini-3.5-flash-lite`), secret scan & DoD sign-off *(staging HTTPS browser check & cloud persistent volume mount remain pending deployment)*

---

## Assumptions

1. **Sequential One-Module-at-a-Time Execution:** Implementation proceeds strictly one approved module at a time, updating [10-implementation-log.md](./10-implementation-log.md) and verifying tests after each module.
2. **Department Before Doctor:** Because `DoctorProfile.departmentId` references `Department`, **Department Management** is implemented immediately before **Doctor Management**.
3. **Full v1 Scope Confirmed:** All 12 modules, `Medication`, `StoredFile` (PDF/image lab uploads), `HospitalSettings`, `createPortalAccount`, Doctor/authorized-Nurse lab publishing, and all 5 Gemini AI features are confirmed in v1 within the 6 canonical roles.

---

## Remaining Unresolved Questions

None — all architectural, schema, API, UI/UX, and implementation roadmap decisions are finalized. Ready to begin **Module 2: Patient Management** (plus the `User.permissions.canPublishLabResults` schema/API/UI delta prior to Lab Management) upon user approval.
