# MediCare HMS — Role-Based Access Control (RBAC) & Authorization Architecture

**Document ID:** `03-roles-permissions.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.0  
**Status:** Draft — Pending Stakeholder Approval  
**Date:** 2026-12-06  
**Prepared By:** Senior Security Architect  
**References:** [01-project-brief.md](./01-project-brief.md), [02-software-requirements.md](./02-software-requirements.md)

---

## Security Design Principles

This RBAC specification applies the following foundational security controls:
- **Principle of Least Privilege (PoLP):** Every role receives only the minimum permissions strictly required to perform its job duties.
- **Deny by Default:** Access to any route, action, or record is denied unless an explicit authorization rule grants it.
- **Separation of Duties (SoD):** Clinical authority (`Doctor`, `Nurse`), front-desk intake (`Receptionist`), financial governance (`Accountant`), system administration (`Super Admin`), and self-service (`Patient`) are strictly separated to prevent fraud, unauthorized data exposure, and single-actor conflicts.
- **Zero Trust in Client State:** Frontend route/UI hiding is strictly a UX convenience; all authentication, role checks, and record-ownership checks are enforced on the Node.js/Express backend.

### Canonical Role Identifiers

| Display Name | Canonical Key | Role Category |
| :--- | :--- | :--- |
| **Super Admin** | `super_admin` | System & Security Governance |
| **Doctor** | `doctor` | Licensed Clinical Provider |
| **Receptionist** | `receptionist` | Front-Desk & Scheduling |
| **Nurse** | `nurse` | Clinical Support & Triage |
| **Accountant** | `accountant` | Finance & Billing Governance |
| **Patient** | `patient` | Care Recipient (Self-Service) |

> **Scope Alignment Note:** This document defines the authoritative 6-role model specified for MediCare HMS. Prior provisional references in `02-software-requirements.md` to separate `Lab Technician` or `Pharmacist` roles should be reconciled during SRS review (see **Assumptions** and **Unresolved Questions**).

---

## 1. Role Responsibilities

### 1.1 Super Admin (`super_admin`)
- **Primary Mandate:** System configuration, identity governance, staff provisioning, and security oversight.
- **Responsibilities:**
  - Create, activate, deactivate, and manage staff user accounts (`doctor`, `receptionist`, `nurse`, `accountant`) and oversee `super_admin` governance.
  - Manage hospital departments, service/billing fee catalogs, and system settings.
  - Monitor system health, operational summary metrics, and security/audit logs.
- **Least-Privilege Boundaries:**
  - **Cannot** author medical diagnoses, clinical consultation notes, or prescriptions.
  - **Cannot** alter finalized financial ledger entries or mark clinical lab results.
  - Restricted from viewing raw clinical narratives/PHI by default (administrative metadata and aggregate counts only, unless an audited break-glass policy is explicitly approved later).

### 1.2 Doctor (`doctor`)
- **Primary Mandate:** Clinical evaluation, diagnosis, treatment planning, and prescribing.
- **Responsibilities:**
  - View own appointment schedule and assigned/active patient EMR histories (allergies, vitals, past encounters, lab results).
  - Conduct consultations, record structured clinical encounter notes and diagnoses, and issue digital prescriptions.
  - Order diagnostic/lab tests and review completed lab results.
  - Invoke clinician-facing Google Gemini AI assistance (e.g., clinical note summarization for authorized patients).
- **Least-Privilege Boundaries:**
  - **Cannot** manage user accounts, assign roles, or configure system settings.
  - **Cannot** create/modify/void financial invoices or record payments.
  - **Cannot** delete historical clinical records (only append/update own draft encounters prior to finalization).

### 1.3 Receptionist (`receptionist`)
- **Primary Mandate:** Patient onboarding, appointment coordination, and front-desk billing intake.
- **Responsibilities:**
  - Register new patients and maintain patient demographic/contact details.
  - View doctor availability schedules and book, reschedule, or cancel appointments.
  - Manage front-desk visit queue states (`Scheduled` → `Checked-In` / `Cancelled` / `No-Show`).
  - Generate standard visit invoices and record front-desk payment collection status (during dev simulation).
  - Optionally assist with patient intake pre-screening workflows.
- **Least-Privilege Boundaries:**
  - **Strictly denied** access to clinical encounter notes, diagnoses, prescriptions, vitals history, and lab test findings.
  - **Cannot** issue invoice voids, write-offs, refunds, or access hospital financial ledger reports (reserved for `Accountant`).
  - **Cannot** create or modify staff accounts or roles.

### 1.4 Nurse (`nurse`)
- **Primary Mandate:** Triage, vital signs capture, and clinical care support.
- **Responsibilities:**
  - View scheduled/checked-in patients under care and read active clinical context needed for care delivery (allergies, vitals, doctor orders/prescriptions, nursing-relevant notes).
  - Record and update patient vital signs (BP, temperature, pulse, SpO2, weight, height) and triage observations.
  - Update pre-consultation readiness status (e.g., `Checked-In` → `Triage Complete` / `Ready for Doctor`) and assist with ordered lab sample-collection status updates.
- **Least-Privilege Boundaries:**
  - **Cannot** create/modify physician diagnoses or issue/alter prescriptions.
  - **Cannot** access billing/invoices, financial reports, or staff account management.
  - **Cannot** view unassigned patients' historical records outside active care workflows.

### 1.5 Accountant (`accountant`)
- **Primary Mandate:** Financial administration, billing accuracy, payment reconciliation, and revenue reporting.
- **Responsibilities:**
  - Manage itemized patient invoices (create, review, update draft items, void/adjust with reason, process simulated refunds/settlements).
  - Reconcile payments and maintain billing service/fee schedules (in coordination with `Super Admin` catalog rules).
  - View financial dashboards, revenue summaries, outstanding balances, and billing audit logs.
- **Least-Privilege Boundaries:**
  - **Strictly denied** all clinical PHI: cannot view clinical notes, diagnoses, vitals, allergies, prescriptions, or diagnostic lab values/findings. Sees only non-clinical billable line-item codes/descriptions and amounts.
  - **Cannot** book/modify clinical appointments or manage staff user accounts/roles.

### 1.6 Patient (`patient`)
- **Primary Mandate:** Self-service access to personal care, scheduling, records, and billing.
- **Responsibilities:**
  - View and update limited personal contact details (phone, address, emergency contact).
  - View doctor directory/availability and book, reschedule, or cancel own appointments.
  - View own finalized clinical summaries, digital prescriptions, published lab reports, and invoices.
  - Invoke patient-facing Google Gemini AI features (e.g., plain-language explanation of own lab reports/prescriptions or symptom intake pre-screening).
- **Least-Privilege Boundaries:**
  - **Strictly isolated** to own records (`patientId` bound to authenticated user).
  - **Cannot** view other patients, staff schedules beyond public booking slots, internal clinical/triage drafts, or hospital analytics.

---

## 2. Permission Matrix (CRUD)

**Legend:**
- `C` = Create | `R` = Read | `U` = Update | `D` = Delete / Deactivate or Void (see notes) | `-` = Explicitly Denied
- Scope qualifiers appear in parentheses where access is restricted beyond full facility access.

| Resource / Entity | Super Admin | Doctor | Receptionist | Nurse | Accountant | Patient |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Staff Users (`User`)** | `C, R, U, D*` | `R (self)` | `R (self)` | `R (self)` | `R (self)` | `R (self)` |
| **Role Assignments** | `R, U` | `-` | `-` | `-` | `-` | `-` |
| **Departments & Doctor Profiles** | `C, R, U, D*` | `R (all), U (self bio/avail)` | `R` | `R` | `R` | `R (public dir)` |
| **Service / Fee Catalog** | `C, R, U, D*` | `R` | `R` | `R (non-fee)` | `R, U (pricing)` | `-` |
| **Patient Demographics** | `R (summary/audit)` | `R (assigned)` | `C, R, U` | `R (assigned)` | `R (billing contact only)` | `R, U (own contact)` |
| **Patient Allergies & Medical Bg** | `-` | `R, U (assigned)` | `-` | `R, U (assigned)` | `-` | `R (own)` |
| **Vitals** | `-` | `C, R, U (assigned)` | `-` | `C, R, U (assigned)` | `-` | `R (own finalized)` |
| **Appointments** | `R (agg/audit)` | `R (own), U (status)` | `C, R, U, D**` | `R (dept/assigned), U (triage status)` | `-` | `C, R, U (own)` |
| **Clinical Encounters & Diagnoses** | `-` | `C, R, U (own draft)` | `-` | `R (assigned care summary)` | `-` | `R (own finalized)` |
| **Prescriptions** | `-` | `C, R, U (own draft)` | `-` | `R (assigned)` | `-` | `R (own finalized)` |
| **Lab Orders & Results** | `-` | `C, R (order & review)` | `-` | `R, U (sample status)` | `-` | `R (own published)` |
| **Invoices (Front-Desk / Billing)** | `R (agg)` | `-` | `C, R (intake/visit)` | `-` | `C, R, U, D**` | `R (own)` |
| **Payments, Refunds & Adjustments** | `R (agg/audit)` | `-` | `C, R (collect only)` | `-` | `C, R, U (reconcile/void)` | `R (own)` |
| **Financial Reports & Ledger** | `R (summary)` | `-` | `-` | `-` | `R` | `-` |
| **AI: Clinical Summarizer (Gemini)** | `-` | `C (assigned)` | `-` | `-` | `-` | `-` |
| **AI: Patient Explainer / Intake** | `-` | `C (assigned)` | `C (intake assist)` | `-` | `-` | `C (own)` |
| **Security & Audit Logs** | `R` | `-` | `-` | `-` | `R (billing audit only)` | `-` |

> **Immutability & Delete (`*` / `**`) Rules:**
> - `D*`: Soft-deactivate / archive only (`isActive: false`). Historical user/department records are never physically purged to protect referential and audit integrity.
> - `D**`: State transition only (`Cancelled` appointment or `Void` invoice with mandatory reason). Clinical encounters, vitals, prescriptions, and lab results are **never deleted**.

---

## 3. Module Access Rules

Each frontend route group and corresponding backend API prefix enforces explicit role allowlists:

| Module | API Base Prefix | Allowed Roles | Explicitly Denied Roles | Access Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Auth & Session** | `/api/auth` | Public (`login`, `logout`), All Authenticated (`me`, `change-password`) | Unauthenticated on `/me` | Self-registration (`/register`) allowed only if enabled per `UCR-004` and locked to `patient` role. |
| **Admin & Staff Governance** | `/api/admin`, `/api/users` | `super_admin` | `doctor`, `receptionist`, `nurse`, `accountant`, `patient` | Non-admins may only access `/api/users/me` for own safe profile. |
| **Departments & Catalog** | `/api/departments`, `/api/services` | Read: All staff (`patient` gets public dept/doctor directory); Write: `super_admin` (`accountant` limited to fee fields if approved) | `patient` from fee catalog admin views | Public/patient view strips internal cost/admin fields. |
| **Patient Directory & EMR** | `/api/patients` | `receptionist`, `doctor`, `nurse`, `patient` (own `/me` only), `accountant` (billing contact fields only), `super_admin` (directory metadata only) | Clinical sub-routes (`/emr`, `/vitals`) denied to `receptionist`, `accountant`, `super_admin` | Field-level projection varies strictly by role. |
| **Appointments & Queue** | `/api/appointments` | `receptionist`, `doctor`, `nurse`, `patient` (own), `super_admin` (metrics/read) | `accountant` | Doctors see own appointments; Nurses see assigned/active clinic queue; Patients see own only. |
| **Clinical Encounters** | `/api/encounters` | `doctor` (C/R/U), `nurse` (R care summary), `patient` (R own finalized) | `super_admin`, `receptionist`, `accountant` | Draft encounters are invisible to `patient` until finalized by `doctor`. |
| **Vitals & Triage** | `/api/vitals` | `nurse`, `doctor`, `patient` (R own) | `super_admin`, `receptionist`, `accountant` | Captured per visit or patient encounter. |
| **Prescriptions** | `/api/prescriptions` | `doctor` (C/R/U draft), `nurse` (R assigned), `patient` (R own finalized) | `super_admin`, `receptionist`, `accountant` | Read-only once finalized/issued. |
| **Diagnostics & Labs** | `/api/labs` | `doctor` (C/R), `nurse` (R/U sample status), `patient` (R own published) | `super_admin`, `receptionist`, `accountant` | Pending/unpublished lab drafts hidden from `patient` *(result entry actor pending `UCR-008` / `UCR-009`)*. |
| **Billing & Finance** | `/api/invoices`, `/api/finance` | `accountant` (full), `receptionist` (create/collect front-desk invoices), `patient` (R own invoices), `super_admin` (summary metrics) | `doctor`, `nurse` | `/api/finance/*` reports restricted exclusively to `accountant` and `super_admin` (summary). |
| **AI Assistant (Gemini)** | `/api/ai` | Endpoint-specific: `/clinical-summary` (`doctor`), `/explain-report` (`patient`, `doctor`), `/intake-prescreen` (`patient`, `receptionist`) | `accountant`, `super_admin`, `nurse` (unless explicitly expanded) | All endpoints require verified resource ownership prior to Gemini invocation. |
| **Audit Logs** | `/api/audit-logs` | `super_admin` (all), `accountant` (financial events only) | `doctor`, `receptionist`, `nurse`, `patient` | Append-only; no role may update or delete audit logs. |

---

## 4. Data Ownership Rules

Authorization does not stop at role checks; record-level **Data Ownership Rules** govern which specific documents a user may read or mutate:

| Role | Ownership Scope | Enforcement Rule |
| :--- | :--- | :--- |
| **`patient`** | **Strict Self-Ownership** | `resource.patientId === req.user.patientId`. Applies to profile, appointments, vitals, encounters, prescriptions, lab results, invoices, and AI requests. Any mismatch returns `403 Forbidden` (or `404` on non-enumerable lookups). |
| **`doctor`** | **Assigned Care & Author Ownership** | **Appointments:** `appointment.doctorId === req.user.doctorId`. **Clinical Notes / Prescriptions:** Editable only by authoring `doctorId` while in `draft` status (or within an approved edit window). **EMR Read:** Authorized for patients with an active or historical appointment/referral relationship with the doctor. |
| **`nurse`** | **Active Care / Triage Assignment** | Authorized for patients currently checked in, triaged, or assigned to the nurse's active clinic/department shift. **Vitals/Triage entries** record `recordedBy: req.user.id`. Cannot edit doctor-authored clinical notes. |
| **`receptionist`** | **Operational Intake Scope** | Facility-wide read/create/update on **Patient Demographics** and **Appointments**; create/read on **Front-Desk Invoices**. Zero access to clinical ownership collections. |
| **`accountant`** | **Financial Domain Scope** | Facility-wide access to **Invoices**, **Payments**, and **Financial Ledgers**; zero access to clinical encounter ownership collections. |
| **`super_admin`** | **Administrative Configuration Scope** | Facility-wide access to **Users**, **Roles**, **Departments**, **Catalog**, and **Audit Logs**. No clinical record ownership. |

---

## 5. Protected Resource Rules

1. **Authentication Gate (`401`):** Every API endpoint outside `/api/auth/login`, `/api/auth/logout`, `/api/health`, and (if enabled) `/api/auth/register` must reject requests lacking a valid, unexpired HTTP-only JWT cookie with HTTP `401 Unauthorized`.
2. **Role Gate (`403`):** Every protected route must declare an explicit `authorizeRoles(...)` middleware list. Requests from valid users whose role is not in the allowlist must fail with HTTP `403 Forbidden`.
3. **Actor Identity Binding (Anti-Spoofing):**
   - Server handlers must never trust `userId`, `role`, `doctorId` (when acting as Doctor), or `patientId` (when acting as Patient) from `req.body` or `req.query` to determine caller identity.
   - Actor identity is derived exclusively from the verified JWT payload and hydrated database user record (`req.user`).
4. **Immutable Finalized Records:**
   - **Clinical Encounters & Prescriptions:** Once marked `Finalized`, updates and deletes are blocked (`409 Conflict` / `403 Forbidden`); corrections must be recorded as timestamped addendums by an authorized Doctor.
   - **Published Lab Results:** Once `Completed`/`Published`, numeric/text findings cannot be silently overwritten.
   - **Settled/Voided Invoices:** Once `Paid` or `Void`, line items cannot be edited; adjustments require a separate credit/void workflow by `Accountant`.
5. **Anti-IDOR Parameter Validation:**
   - All MongoDB ObjectId route parameters (`:id`, `:patientId`, `:appointmentId`) must pass format validation (`400 Bad Request` on invalid ID) before querying, followed by role-scoped ownership checks.
6. **AI Resource Binding:**
   - Endpoints like `POST /api/ai/clinical-summary` or `POST /api/ai/explain-report` must accept a target resource ID (e.g., `patientId`, `labOrderId`, `prescriptionId`), verify the caller's role and ownership of that resource first, and fetch context directly from MongoDB rather than trusting arbitrary clinical text injected by the client.

---

## 6. Role Assignment Rules

1. **Exclusive Assignment Authority:** Only an authenticated, active `super_admin` may assign or change user roles (`POST /api/users`, `PATCH /api/users/:id/role`).
2. **Prohibition of Self-Privilege Escalation:**
   - Self-service profile endpoints (`PATCH /api/users/me`) must explicitly allowlist editable fields (e.g., `name`, `phone`) and **strip/reject** `role`, `isActive`, or `permissions` fields.
   - Public registration (if enabled for patients) must hardcode `role: 'patient'` server-side and reject or ignore any `role` field in the request body.
3. **Single Primary Role Policy:** Each user account in v1 holds exactly one canonical role from the 6 approved roles to preserve clean Separation of Duties.
4. **Last Super Admin Safeguard:** The server must reject any request attempting to deactivate, delete, or demote the sole remaining active `super_admin` account (`409 Conflict`).
5. **Immediate Session Invalidation on Role/Status Change:**
   - Every User document shall maintain `isActive` and `tokenVersion` (incremented upon role change, password change, or deactivation).
   - Auth middleware checks the user's current DB state (`isActive === true` and `tokenVersion` match) or enforces short-lived session verification so revoked or demoted users cannot continue using an old cookie.
6. **Audited Role Changes:** Every role creation, change, or account deactivation must emit a structured audit record containing `actorId`, `targetUserId`, `previousRole`, `newRole`, and `timestamp`.

---

## 7. Authorization Policies

MediCare HMS enforces a 6-step backend authorization pipeline on protected requests:

```text
Incoming Request (with HttpOnly JWT Cookie)
   │
   ▼
[1. Authenticate] ── Verify JWT signature & expiry ──▶ Missing/Invalid? 401
   │
   ▼
[2. Account Check] ─ Load user status (isActive, role, tokenVersion) ──▶ Inactive/Mismatch? 401
   │
   ▼
[3. Role Check] ──── authorizeRoles([...]) ──────────▶ Role not allowed? 403
   │
   ▼
[4. Input Guard] ─── Validate DTO & sanitize NoSQL keys ──▶ Malformed? 400
   │
   ▼
[5. Scope/Ownership] ─ Enforce query filter or record ownership ──▶ Not owner? 403
   │
   ▼
[6. Field Projection] ─ Apply role-based DTO/select mask ─▶ Execute & Return Safe Response
```

### Key Policy Statements
- **Policy A — Mandatory Auth + RBAC Middleware:** No protected Express router may be mounted without `requireAuth` and explicit `requireRole(...)`.
- **Policy B — Query-Level Scoping for Lists:** Collection endpoints (`GET /api/appointments`, `GET /api/invoices`, `GET /api/prescriptions`) must inject ownership filters into the database query based on `req.user.role` (e.g., `patient` → `{ patientId }`; `doctor` → `{ doctorId }`) rather than fetching all records and filtering in memory.
- **Policy C — Fail-Closed Error Handling:** Authorization failures return generic safe messages (`"Access denied"` / `"Authentication required"`) without revealing whether restricted IDs exist or exposing internal stack traces.
- **Policy D — AI Execution Policy:** Gemini AI routes require `requireAuth` + `requireRole(...)` + `requireResourceOwnership` + per-user rate limiting before calling the Google Gemini SDK.

---

## 8. Sensitive Data Access Rules

### 8.1 Data Classification & Access Controls

| Tier | Classification | Examples | Access & Handling Rules |
| :--- | :--- | :--- | :--- |
| **Tier 1** | **Critical Secrets & Credentials** | `passwordHash`, `JWT_SECRET`, `GEMINI_API_KEY`, `MONGO_URI`, raw JWTs | Never returned in any API response; excluded via Mongoose `select: false` / response DTOs; never logged; stored only in server `.env`. |
| **Tier 2** | **Clinical PHI (Protected Health Info)** | Diagnoses, clinical encounter notes, allergies, vitals, prescriptions, lab findings | Strictly restricted to `doctor`, scoped `nurse` (care context), and owning `patient` (finalized records). **Blocked from `accountant`, `receptionist`, and `super_admin` detail views.** |
| **Tier 3** | **Personal & Financial PII** | Full name, DOB, phone, address, emergency contact, MRN, invoices, payments | Accessible to `receptionist` (intake/billing), `accountant` (billing/finance), `doctor`/`nurse` (assigned care context), and `patient` (own). Minimized in cross-role list views. |
| **Tier 4** | **Operational / Public Catalog** | Hospital departments, doctor names/specialties, standard appointment slots | Readable by all authenticated roles (and public directory if applicable). Write access restricted to `super_admin` (and `accountant` for billing fee amounts if approved). |

### 8.2 Cross-Role Data Masking Rules
- **Accountant Invoice View:** When an `accountant` reads an invoice linked to a clinical visit or lab test, the API must return only financial metadata (invoice number, patient name/MRN, billable service code/name, unit price, tax, payment status) and **must strip** clinical diagnoses, doctor notes, and lab result values.
- **Receptionist Appointment View:** When a `receptionist` views an appointment, the API returns scheduling metadata (date/time, doctor, department, status, brief visit type) and **must strip** clinical notes, vitals, prescriptions, and lab results.
- **Super Admin User/Metrics View:** Returns operational counts and user account metadata (`name`, `email`, `role`, `isActive`, `lastLoginAt`) without clinical PHI payloads.

### 8.3 Google Gemini AI Sensitive Data Rules
1. **PII Stripping Before AI Calls:** Prior to sending clinical notes, prescriptions, or lab values to the Google Gemini API, the backend AI service must strip direct personal identifiers (patient full name, email, phone, address, MRN, date of birth) and transmit only de-identified clinical/measurement context.
2. **Server-Side Secret Isolation:** `GEMINI_API_KEY` is read exclusively by the server AI service module and never forwarded to the React client.
3. **AI Logging Hygiene:** Audit/operational logs for AI calls record `requestId`, `userId`, `role`, `featureType`, `timestamp`, and `status`—never logging raw clinical prompts or full patient narratives in plain server logs.
4. **Development Data Rule:** All testing and seeding of Tier 2 and Tier 3 data during development must use synthetic dummy records exclusively.

---

## Assumptions

1. **Authoritative 6-Role Model:** Based on your explicit instruction, MediCare HMS v1 uses exactly six roles: `Super Admin`, `Doctor`, `Receptionist`, `Nurse`, `Accountant`, and `Patient`.
2. **Lab Result Entry & Pharmacy Scope:** Because dedicated `Lab Technician` and `Pharmacist` roles are not in the 6-role list, this RBAC design assumes either:
   - Lab orders are placed/reviewed by `Doctor` (with `Nurse` assisting sample status), and finalized lab results are entered by `Doctor` or `Nurse` (or an assigned clinical role), **and**
   - Pharmacy dispensing/inventory is either out of v1 scope or limited to digital prescription viewing/printing until confirmed (`UCR-002` / `UCR-009`).
3. **One Role Per User:** Assumes each user account is assigned a single role rather than multi-role arrays to enforce clean Separation of Duties.
4. **Doctor Cross-Coverage Read Access:** Assumes a `Doctor` can read historical finalized encounters of a patient assigned to them (even if created during an earlier visit with another doctor in the facility) for continuity of care, while only editing encounters they authored.

---

## Unresolved Questions (For Stakeholder Confirmation)

1. **Lab Result Authoring (`UCR-009`):** Within the 6-role model (`Super Admin`, `Doctor`, `Receptionist`, `Nurse`, `Accountant`, `Patient`), which role is authorized to enter/publish diagnostic lab results (`Doctor`, `Nurse`, or is Lab Results module simplified/deferred)?
2. **Receptionist vs. Accountant Billing Split:** Can `Receptionist` both generate visit invoices and record front-desk payments (`Cash`/`Card` simulation), while `Accountant` handles voids, refunds, adjustments, and financial reports—or should `Accountant` exclusively handle all billing/payments?
3. **Super Admin Break-Glass Policy:** Should `Super Admin` remain strictly blocked from clinical PHI, or do you require a logged "break-glass" override capability?
4. **Patient Registration Flow (`UCR-004`):** May patients self-register with default `patient` role, or are patient portal accounts created solely by `Receptionist` / `Super Admin`?
5. **Doctor Cross-Patient Read Scope:** Should a `Doctor` be restricted strictly to patients with whom they have an appointment/encounter, or may any `Doctor` look up any patient in the hospital directory during emergencies?
