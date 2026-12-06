# MediCare HMS — Development Roadmap & Execution Plan

**Document ID:** `09-development-roadmap.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.0  
**Status:** Draft — Pending Stakeholder Approval  
**Date:** 2026-12-06  
**Prepared By:** Senior Technical Project Manager  
**References:** [01-project-brief.md](./01-project-brief.md), [02-software-requirements.md](./02-software-requirements.md), [03-roles-permissions.md](./03-roles-permissions.md), [04-user-journeys-use-cases.md](./04-user-journeys-use-cases.md), [05-system-architecture.md](./05-system-architecture.md), [06-database-design.md](./06-database-design.md), [07-api-documentation.md](./07-api-documentation.md), [08-ui-ux-design.md](./08-ui-ux-design.md)

---

## 1. MVP Definition

### 1.1 MediCare HMS v1.0 MVP Scope
The **Minimum Viable Product (MVP)** delivers a complete, secure, end-to-end hospital operations and AI-assisted care platform adhering strictly to all architectural and security constraints (JavaScript-only `.js`/`.jsx`, separate `/client` and `/server`, `HttpOnly` JWT cookie auth, 6-role least-privilege RBAC, server-only Google Gemini API, and synthetic dummy seed data):

1. **Identity & Access Foundation:** Login/logout, `HttpOnly` JWT sessions with `tokenVersion` revocation, 6-role RBAC (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`), and Super Admin staff/department/catalog management.
2. **Public Website & Patient Onboarding:** Clean blue-and-white public landing page, doctor/department directory, and Receptionist patient registration (unique MRN) + optional Patient self-registration (`UCR-004`).
3. **Outpatient Scheduling & Triage Flow:** Conflict-free doctor slot booking, appointment lifecycle (`Scheduled` → `Checked_In` → `In_Triage` → `Ready_For_Doctor` → `In_Consultation` → `Completed`), and Nurse vitals capture.
4. **Clinical EMR & Diagnostics:** Doctor encounter notes (`Draft` → `Finalized` + append-only addendums), digital prescriptions, and lab test orders with structured results.
5. **Simulated Billing & Financial Governance:** Server-authoritative itemized invoices (`ServiceCatalog`), simulated payments (`Cash`/`Card_Sim`/`Insurance_Sim`), Receptionist front-desk collection, Accountant adjustments/voids/refunds/reports with clinical PHI masked.
6. **Assistive Gemini AI (3 Bounded Features):** Doctor Clinical Note Summarization, Patient/Doctor Plain-Language Report & Prescription Explanation, and Symptom Intake Pre-Screening—with direct PII stripped, rate limits, timeouts, graceful fallbacks, and mandatory disclaimers.
7. **Audit & Verification:** Append-only `AuditLog` tracking security/RBAC/billing/AI events and reproducible dev dummy seed scripts.

### 1.2 Conditional / Extended v1 Modules (Pending Final Stakeholder Sign-Off)
- **Inpatient Ward, Bed & Admission Lifecycle:** Modeled in `04`–`08`; scheduled in **Sprint 5** so core outpatient + billing stabilize first, or deferred cleanly to v1.1 if outpatient-only MVP is preferred (`UCR-002`).
- **Provisional Pharmacy Inventory & Dispense Queue:** Scheduled in **Sprint 5** pending confirmation of `UCR-002` and whether a 7th `pharmacist` role is needed.
- **File Uploads (`StoredFile`):** Optional lab PDF/image upload adapter scheduled conditionally pending `UCR-008`.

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
    P0["Phase 0: /client & /server Setup + DB Config"] --> Auth["Sprint 1: User Schema + HttpOnly Auth + RBAC"]
    Auth --> Catalog["Sprint 1: Dept, DoctorProfile & ServiceCatalog"]
    Catalog --> PatAppt["Sprint 2: Patient MRN + Appointment Slot Engine"]
    PatAppt --> Triage["Sprint 2: Nurse Triage & Vitals"]
    Triage --> Clinical["Sprint 3: Encounters, Prescriptions & Lab Orders"]
    Catalog --> Billing["Sprint 4: Invoice & PaymentTransaction Engine"]
    Clinical --> Billing
    Clinical --> AI["Sprint 5: Gemini AI Gateway (Summary & Explainer)"]
    PatAppt --> AI
    Clinical --> Inpatient["Sprint 5: Ward, Bed & Admission Lifecycle"]
    Inpatient --> Billing
    Billing --> QA["Sprint 6: RBAC/IDOR Matrix, AI Resilience & E2E QA"]
    AI --> QA
```

### 4.2 Blocking Dependencies Summary
- **Backend Auth/RBAC (`BE-004`–`BE-006`)** blocks every protected API endpoint and frontend `RoleRoute`.
- **Service Catalog (`DB-004`, `BE-008`)** blocks Lab Orders, Doctor consultation fees, Ward daily rates, and server-authoritative Invoice creation.
- **Appointment Lifecycle (`BE-011`)** blocks Nurse Triage (`BE-012`) and Doctor Consultation (`BE-013`).
- **Published Lab/Encounter/Prescription data (`BE-013`–`BE-015`)** blocks Gemini Clinical Summary (`AI-004`) and Report Explainer (`AI-005`).
- **Centralized Error & DTO Masking (`BE-002`, `BE-006`)** must precede Accountant/Receptionist billing views to guarantee zero PHI leakage.

---

## 5. Database Tasks (`DB-001` – `DB-012`)

| ID | Task | Priority | Sprint | Depends On |
| :--- | :--- | :---: | :---: | :--- |
| **DB-001** | Configure Mongoose connection manager, graceful shutdown, and `.env` URI validation | P0 | 1 | — |
| **DB-002** | Implement atomic `Counter` schema/helper for `MRN`, `APT`, `ENC`, `RX`, `LAB`, `ADM`, `INV`, `TXN` IDs | P0 | 1 | `DB-001` |
| **DB-003** | Create `User` schema (`passwordHash` `select: false`, `tokenVersion`, 6-role enum) & `AuditLog` append-only schema | P0 | 1 | `DB-001` |
| **DB-004** | Create `Department`, `DoctorProfile` (weeklySchedule), and `ServiceCatalog` schemas + indexes | P0 | 1 | `DB-003` |
| **DB-005** | Create `Patient` schema (`mrn` unique, sparse unique `userId`, embedded `allergies`/`emergencyContact`) | P0 | 2 | `DB-002`, `DB-003` |
| **DB-006** | Create `Appointment` (with partial unique active-slot index) and `Vitals` (physiological bounds) schemas | P0 | 2 | `DB-004`, `DB-005` |
| **DB-007** | Create `Encounter` (embedded `addendums[]`, finalization lock) and `Prescription` schemas | P0 | 3 | `DB-006` |
| **DB-008** | Create `LabOrder` schema (embedded `results[]`, status enum, service ref) | P0 | 3 | `DB-004`, `DB-007` |
| **DB-009** | Create `Ward`, `Bed` (compound `{ wardId, bedNumber }` unique), and `Admission` schemas | P1 | 5 | `DB-004`, `DB-005` |
| **DB-010** | Create `Invoice` (PHI-free `lineItems[]`) and append-only `PaymentTransaction` schemas | P0 | 4 | `DB-004`, `DB-005` |
| **DB-011** | Build reproducible development seed script (`seed.js`) with synthetic dummy users (all 6 roles), depts, catalog, sample patients/visits | P0 | 1 (expanded 2–5) | `DB-003`–`DB-010` |
| **DB-012** | *(Conditional)* Create `Medication` (for Pharmacy §10) and `StoredFile` (for `UCR-008`) schemas | P2 | 5 | `DB-001` |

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
| **BE-007** | Implement User & Staff Governance APIs (`/users`, `/users/me`, `/:id/role`, `/:id/status` with last-admin guard) | P0 | 1 | `BE-005`, `BE-006` |
| **BE-008** | Implement Department, Doctor Profile/Schedule, and Service Catalog APIs (`/departments`, `/doctors`, `/services`) | P0 | 1 | `DB-004`, `BE-005` |
| **BE-009** | Implement Patient Registration, Search, `/patients/me`, `/emr`, and role-based PHI DTO projection masks | P0 | 2 | `DB-005`, `BE-005` |
| **BE-010** | Implement Doctor Availability slot calculator (`GET /doctors/:id/availability`) | P0 | 2 | `DB-006`, `BE-008` |
| **BE-011** | Implement Appointment Booking, Conflict Check, Reschedule & State Machine (`PATCH .../status`) | P0 | 2 | `DB-006`, `BE-009`, `BE-010` |
| **BE-012** | Implement Vitals APIs (`POST /vitals`, `GET /patients/:patientId/vitals`) | P0 | 2 | `DB-006`, `BE-011` |
| **BE-013** | Implement Clinical Encounter APIs (Draft CRUD, Finalize lock, Addendums) | P0 | 3 | `DB-007`, `BE-011` |
| **BE-014** | Implement Prescription APIs (Draft CRUD, Finalize lock, patient/nurse scoped reads) | P0 | 3 | `DB-007`, `BE-013` |
| **BE-015** | Implement Laboratory Order, Sample Status, and Structured Result Publication APIs (`/labs`) | P0 | 3 | `DB-008`, `BE-013` |
| **BE-016** | Implement Wards/Beds & Inpatient Admission Lifecycle APIs (atomic bed assign/transfer, clearances, discharge) | P1 | 5 | `DB-009`, `BE-013` |
| **BE-017** | *(Provisional)* Implement Pharmacy Catalog, Stock Adjustment & Dispense Queue APIs (`/pharmacy/*`) | P2 | 5 | `DB-012`, `BE-014` |
| **BE-018** | *(Conditional)* Implement Storage Adapter (`localStorageProvider`) + `GET /files/:id` RBAC download proxy | P2 | 5 | `DB-012`, `BE-005` |
| **BE-019** | Implement Server-Authoritative Invoice Generation, Draft Update, Issue, Void & Simulated Refund APIs | P0 | 4 | `DB-010`, `BE-008`, `BE-009` |
| **BE-020** | Implement Simulated Payment Engine (`POST /invoices/:id/payments`) & PaymentTransaction ledger updates | P0 | 4 | `BE-019` |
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
| **FE-007** | Build Super Admin Dashboard, Staff/Role Management, Departments & Service Catalog pages | P0 | 1 | `FE-004`–`FE-005`, `BE-007`–`BE-008` |
| **FE-008** | Build Public Website pages (`/`, `/departments`, `/doctors`, `/services`, `/about`, `/contact`) | P1 | 2 | `FE-001`, `BE-008` |
| **FE-009** | Build Receptionist Dashboard, Patient Directory/Registration & Edit forms | P0 | 2 | `FE-004`–`FE-005`, `BE-009` |
| **FE-010** | Build `AppointmentSlotPicker`, Booking Wizard, and Receptionist Check-In / Queue Board | P0 | 2 | `FE-009`, `BE-010`, `BE-011` |
| **FE-011** | Build Nurse Dashboard, Triage Queue (`Checked_In`), and `VitalsCardGrid` capture modal/page | P0 | 2 | `FE-004`–`FE-005`, `BE-012` |
| **FE-012** | Build Doctor Dashboard, Today's Queue, and `My Schedule` availability editor | P0 | 2 | `FE-004`–`FE-005`, `BE-008`, `BE-011` |
| **FE-013** | Build Patient Portal Home, My Appointments, Book Visit, and My Profile pages | P0 | 2 | `FE-004`, `FE-010`, `BE-009` |
| **FE-014** | Build Doctor Split Clinical Workspace (`PatientBanner` with allergy alerts, SOAP Encounter form, Finalize, Addendums) | P0 | 3 | `FE-012`, `BE-013` |
| **FE-015** | Build E-Prescription Builder & Viewer + Laboratory Ordering, Nurse Sample Queue & Result Entry/Viewer | P0 | 3 | `FE-014`, `BE-014`, `BE-015` |
| **FE-016** | Build Patient Portal Finalized Prescriptions, Lab Reports & Vitals History views | P0 | 3 | `FE-013`, `BE-014`, `BE-015` |
| **FE-017** | Build Receptionist Front-Desk Invoice Generator & Simulated Payment Collector + Patient `My Billing` view | P0 | 4 | `FE-009`, `FE-013`, `BE-019`, `BE-020` |
| **FE-018** | Build Accountant Dashboard, Invoice Reconciliation, Void/Refund dialogs, Financial Reports & Billing Audit viewer | P0 | 4 | `FE-004`, `BE-019`–`BE-021` |
| **FE-019** | Build `AiAssistPanel` component (loading shimmer, `503` fallback, mandatory disclaimer) & wire into Doctor, Patient, and Receptionist screens | P1 | 5 | `FE-014`–`FE-016`, `AI-004`–`AI-006` |
| **FE-020** | Build Inpatient Ward/Bed Board & Admission/Discharge Clearance workflows (`Doctor`, `Nurse`, `Receptionist`, `Accountant`) | P1 | 5 | `FE-004`, `BE-016` |
| **FE-021** | *(Provisional)* Build Pharmacy Catalog (`Super Admin`) & Dispense Queue (`Nurse`/`Doctor`) views | P2 | 5 | `FE-004`, `BE-017` |
| **FE-022** | Mobile responsiveness & accessibility pass (`375px`, `768px`, `1280px`, table-to-card fallbacks, `44px` touch targets) | P0 | 6 | `FE-001`–`FE-021` |

---

## 8. AI Integration Tasks (`AI-001` – `AI-008`)

| ID | Task | Priority | Sprint | Depends On |
| :--- | :--- | :---: | :---: | :--- |
| **AI-001** | Install & configure official Google Gemini SDK in `/server` using `process.env.GEMINI_API_KEY` with fail-fast config check | P1 | 5 | `BE-001` |
| **AI-002** | Build `piiSanitizer` utility to strip patient names, MRN, phone, email, address, and DOB before prompt construction | P0 | 5 | — |
| **AI-003** | Build centralized Gemini Gateway service (`gemini.service.js`) with 15–20s timeout, structured JSON/text output, and `503` fallback error mapping | P0 | 5 | `AI-001`, `AI-002` |
| **AI-004** | Implement `POST /api/v1/ai/clinical-summary` (`doctor` role + care relationship check + encounter fetch) | P1 | 5 | `AI-003`, `BE-013`, `BE-015` |
| **AI-005** | Implement `POST /api/v1/ai/explain-report` (`patient` own / `doctor`, `Published` lab or `Finalized` Rx check) | P1 | 5 | `AI-003`, `BE-014`, `BE-015` |
| **AI-006** | Implement `POST /api/v1/ai/intake-prescreen` (`patient` / `receptionist`, non-diagnostic system prompt) | P1 | 5 | `AI-003`, `BE-005` |
| **AI-007** | Attach per-user rate limiting on `/api/v1/ai/*` and emit non-PHI `AuditLog` entries (`latencyMs`, `piiStripped`, `outcome`) | P0 | 5 | `AI-004`–`AI-006`, `BE-006` |
| **AI-008** | Verify mandatory non-diagnostic disclaimer rendering and UI resilience when Gemini key is invalid/offline | P0 | 6 | `AI-007`, `FE-019` |

---

## 9. Testing Tasks (`QA-001` – `QA-012`)

| ID | Task | Priority | Sprint | Depends On |
| :--- | :--- | :---: | :---: | :--- |
| **QA-001** | Unit test server utilities: `piiSanitizer`, invoice subtotal/tax/balance math, state-machine transition validators | P0 | 4–5 | `BE-011`, `BE-019`, `AI-002` |
| **QA-002** | Integration tests for Auth (`login`, `HttpOnly` cookie flags, `logout`, `me`, `change-password`, `tokenVersion` revocation) | P0 | 1 / 6 | `BE-004`, `BE-005` |
| **QA-003** | Comprehensive **6-Role RBAC & IDOR Negative Test Matrix** (verify `401`/`403` across every protected route and cross-patient IDs) | P0 | 6 | All `BE-*` |
| **QA-004** | Verify clinical PHI masking for `accountant`, `receptionist`, and `super_admin` across `/patients`, `/appointments`, `/invoices`, `/reports` | P0 | 6 | `BE-009`, `BE-019`, `BE-021` |
| **QA-005** | Concurrency/conflict tests: double-booking same doctor slot (`409`), double-assigning same bed (`409`), editing finalized encounter (`409`) | P0 | 6 | `BE-011`, `BE-013`, `BE-016` |
| **QA-006** | Billing integrity tests: server-authoritative pricing, overpayment rejection (`400`), receptionist void denial (`403`), refund ledger math | P0 | 6 | `BE-019`, `BE-020` |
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

## 13. Master Development Checklist

### Sprint 1 — Foundation, Auth, RBAC & Governance
- [ ] `BE-001` / `FE-001`: Scaffold `/server` (Express JS) & `/client` (React + Vite JSX + Tailwind + shadcn/ui)
- [ ] `DB-001` – `DB-004`: Connect MongoDB + create `Counter`, `User`, `AuditLog`, `Department`, `DoctorProfile`, `ServiceCatalog`
- [ ] `BE-002` – `BE-006`: Error middleware, validators, HTTP-only JWT auth, RBAC + `tokenVersion` guard, Audit logger
- [ ] `BE-007` – `BE-008`: Staff/Role governance APIs + Departments, Doctors & Catalog APIs
- [ ] `DB-011`: Initial synthetic dev seed (`super_admin` + all 6 role test accounts + departments + catalog)
- [ ] `FE-002` – `FE-007`: HTTP client, AuthContext, AppShell/RoleSidebar, Shared UI Kit, Login, Super Admin Dashboard

### Sprint 2 — Public Site, Patient Intake, Scheduling & Triage
- [ ] `DB-005` – `DB-006`: `Patient`, `Appointment` (partial unique slot index), and `Vitals` schemas
- [ ] `BE-009` – `BE-012`: Patient MRN/EMR DTO masking, Slot Availability, Appointment state machine, Vitals APIs
- [ ] `FE-008` – `FE-013`: Public Website, Receptionist Desk, `AppointmentSlotPicker`, Nurse Triage/Vitals, Doctor Queue, Patient Portal Home

### Sprint 3 — Clinical Encounters, Prescriptions & Diagnostics
- [ ] `DB-007` – `DB-008`: `Encounter`, `Prescription`, and `LabOrder` schemas + finalization locks
- [ ] `BE-013` – `BE-015`: Encounter Draft/Finalize/Addendums, Prescription CRUD/Finalize, Lab Order/Result APIs
- [ ] `FE-014` – `FE-016`: Doctor Split Consultation Workspace, E-Rx Builder, Lab Order/Results UI, Patient Records views

### Sprint 4 — Billing, Simulated Payments, Finance & Reports
- [ ] `DB-010`: `Invoice` and append-only `PaymentTransaction` schemas
- [ ] `BE-019` – `BE-021`: Server-authoritative Billing engine, Simulated Payments, Void/Refund, Reports APIs
- [ ] `FE-017` – `FE-018`: Receptionist Front-Desk Billing, Patient `My Billing`, Accountant Dashboard & Ledger UI

### Sprint 5 — Gemini AI Gateway, Inpatient Admissions & Conditional Modules
- [ ] `AI-001` – `AI-007`: Gemini SDK, `piiSanitizer`, Timeout/Rate-Limit Gateway, 3 AI endpoints + AI audit logs
- [ ] `FE-019`: `AiAssistPanel` integration across Doctor, Patient & Receptionist screens
- [ ] `DB-009` / `BE-016` / `FE-020`: Wards, Beds & Inpatient Admission/Discharge lifecycle
- [ ] `DB-012` / `BE-017`–`BE-018` / `FE-021`: *(If approved)* Provisional Pharmacy Inventory/Dispense & File Storage Adapter

### Sprint 6 — Verification, Security Audit & Release Readiness
- [ ] `FE-022`: Mobile responsive (`375px`/`768px`/`1280px`) & accessibility polish
- [ ] `QA-001` – `QA-007`: Unit, Auth, 6-Role RBAC/IDOR matrix, PHI masking, concurrency & AI resilience tests
- [ ] `QA-008` – `QA-012`: Full E2E outpatient/inpatient walkthroughs, JS-only audit, secret hygiene scan, DoD sign-off

---

## Assumptions

1. **Sequential Task Execution:** Per Project Rule #12, implementation will proceed one approved task/sprint slice at a time after stakeholder approval of `/docs` planning.
2. **Sprint Sizing:** Sprints are structured as logical dependency milestones (~1-week cadence for a focused full-stack workflow); calendar duration scales with team size.
3. **Outpatient-First Critical Path:** Outpatient clinical + billing + AI features occupy Sprints 1–4 (+ AI in Sprint 5) so core value is testable before Inpatient/Pharmacy extensions.
4. **Placeholder Decisions Reflected:** Open items from earlier documents (`UCR-002` Pharmacy & Inpatient v1 inclusion, `UCR-004` self-registration, `UCR-008` file uploads, `UCR-009` lab publisher role) are isolated in Sprint 5/conditional tasks so they do not block Sprint 1–4 foundations.

---

## Unresolved Questions (Before Starting Implementation Phase)

1. **MVP Scope Sign-Off (`UCR-002` / `UCR-008`):** Confirm which Sprint 5 conditional modules are required for v1 launch:
   - Inpatient Ward/Bed Admissions (`DB-009` / `BE-016` / `FE-020`) — Yes/No?
   - Provisional Pharmacy Catalog & Dispense Queue (`BE-017` / `FE-021`, and whether to keep within 6 roles or add `pharmacist`) — Yes/No?
   - Lab PDF/Image File Uploads (`BE-018`) — Yes/No?
2. **Patient Self-Registration (`UCR-004`):** Enable `POST /api/v1/auth/register` (`FE-006`) in v1, or staff-provisioned patient accounts only?
3. **Lab Result Entry Actor (`UCR-009`):** Confirm `Doctor`, `Nurse`, or both for `PATCH /api/v1/labs/:id/results`.
4. **First Implementation Approval:** Once you approve this roadmap (`09-development-roadmap.md`), which exact Sprint 1 task (e.g., `Phase 0 / BE-001 & FE-001` workspace scaffolding) would you like me to implement first?
