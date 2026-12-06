# MediCare HMS — User Journeys, Use Cases & Operational Lifecycles

**Document ID:** `04-user-journeys-use-cases.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.2  
**Status:** Reconciled — Updated per Stakeholder Final Implementation Decisions  
**Date:** 2026-12-06  
**Prepared By:** Senior System Analyst  
**References:** [01-project-brief.md](./01-project-brief.md), [02-software-requirements.md](./02-software-requirements.md), [03-roles-permissions.md](./03-roles-permissions.md)

> **Revision Note (v1.2):** Standardized UC-07 on `User.permissions.canPublishLabResults` (`Boolean`, default `false`, `super_admin`-managed, backend-enforced) and UC-09 / Section 10.2 on **integer minor-unit monetary math (`amountMinor` + `currencyCode`)** via configurable `HospitalSettings`, clearing all remaining open questions. Builds on v1.1 operational lifecycles.

---

## 1. User Journey Maps (All Six Roles)

### 1.1 Super Admin (`super_admin`) Journey Map
**Goal:** Provision staff securely, maintain hospital structure, and monitor system governance without exposing clinical PHI.

| Journey Stage | User Actions | System Touchpoints | Expected Outcome | Pain Points Mitigated |
| :--- | :--- | :--- | :--- | :--- |
| **1. Access** | Logs in with Super Admin credentials | Login page → `POST /api/auth/login` (HTTP-only JWT) | Redirected to Admin Governance Dashboard | Eliminates insecure shared admin logins |
| **2. Configure** | Creates departments, rooms/wards, and standard service catalog items | Admin Catalog UI → `/api/departments`, `/api/services` | Structured facility catalog ready for scheduling & billing | Prevents inconsistent naming across departments |
| **3. Provision** | Creates staff accounts (`doctor`, `nurse`, `receptionist`, `accountant`) and assigns single role | Staff Management UI → `POST /api/users` | Staff accounts created with hashed temp passwords & active status | Enforces least-privilege role separation from day one |
| **4. Govern** | Deactivates departed staff or updates role assignments | Staff Directory → `PATCH /api/users/:id/status` | `tokenVersion` incremented; active sessions invalidated immediately | Prevents stale session access after role/staff changes |
| **5. Monitor** | Reviews operational counts and security/audit logs | Admin Dashboard & Audit Log viewer → `/api/audit-logs` | Full traceability of role changes, logins, and system health | Replaces manual log checks without exposing raw patient PHI |

---

### 1.2 Doctor (`doctor`) Journey Map
**Goal:** Deliver timely clinical care with consolidated patient context, structured documentation, and assistive AI summaries.

| Journey Stage | User Actions | System Touchpoints | Expected Outcome | Pain Points Mitigated |
| :--- | :--- | :--- | :--- | :--- |
| **1. Prepare** | Logs in and views daily appointment queue & triaged patients | Doctor Dashboard → `GET /api/appointments?scope=own` | Clear queue ordered by time & readiness (`Ready_For_Doctor`) | Eliminates paper schedules and waiting-room confusion |
| **2. Review** | Opens patient EMR, allergies, nurse vitals, and past labs; optionally triggers Gemini AI Notes/Report Summarizer | EMR View → `GET /api/v1/patients/:id/emr`, `POST /api/v1/ai/notes-summary`, `/api/v1/ai/report-summary` | Rapid clinical overview requiring doctor review | Reduces pre-visit chart-reading time |
| **3. Consult** | Updates visit to `In_Consultation`; records chief complaint, clinical notes, and diagnosis | Encounter Form → `POST /api/encounters` | Structured encounter saved linked to patient & visit | Replaces illegible handwritten notes |
| **4. Order** | Creates digital prescription, orders lab tests, or initiates inpatient admission order | Prescription / Lab / Admission forms → `/api/prescriptions`, `/api/labs`, `/api/admissions` | Downstream orders queued for Nurse/Billing/Patient | Eliminates lost paper requisitions |
| **5. Finalize** | Marks encounter finalized and visit `Completed` | Encounter Finalize action → `PATCH /api/encounters/:id/finalize` | Record locked against silent edits; visible to Patient | Protects clinical integrity and continuity of care |

---

### 1.3 Receptionist (`receptionist`) Journey Map
**Goal:** Onboard patients smoothly, manage conflict-free schedules, coordinate intake, and handle front-desk billing.

| Journey Stage | User Actions | System Touchpoints | Expected Outcome | Pain Points Mitigated |
| :--- | :--- | :--- | :--- | :--- |
| **1. Intake** | Searches existing patient or registers a new patient (demographics & emergency contact) | Patient Search / Registration → `POST /api/patients` | Unique MRN assigned; patient ready for scheduling | Prevents duplicate patient records |
| **2. Schedule** | Checks doctor availability and books, reschedules, or cancels appointments | Appointment Calendar → `POST /api/appointments` | Conflict-free slot booked with instant validation | Eliminates double-booked doctor time slots |
| **3. Check-In** | Marks arriving patient as `Checked_In` (or logs `No_Show`) and optionally runs intake pre-screen | Queue Board → `PATCH /api/appointments/:id/status` | Patient appears in Nurse triage queue immediately | Removes manual phone/paper handoffs to clinical staff |
| **4. Admit Assist** | Assigns available bed for doctor-ordered admissions (if front-desk assisted) | Admission Desk → `PATCH /api/admissions/:id/assign-bed` | Patient admitted and bed marked occupied | Prevents bed allocation conflicts |
| **5. Front-Desk Billing** | Generates standard visit invoice and records simulated front-desk payment | Billing Desk → `POST /api/invoices`, `POST /api/invoices/:id/payments` | Itemized receipt generated without viewing clinical PHI | Keeps clinical notes private while speeding checkout |

---

### 1.4 Nurse (`nurse`) Journey Map
**Goal:** Capture accurate triage vitals, support doctors during visits and inpatient care, and coordinate clinical readiness.

| Journey Stage | User Actions | System Touchpoints | Expected Outcome | Pain Points Mitigated |
| :--- | :--- | :--- | :--- | :--- |
| **1. Triage Queue** | Views `Checked_In` patients awaiting triage | Nurse Queue → `GET /api/appointments?status=Checked_In` | Prioritized list of waiting patients | Prevents patients from being overlooked in waiting area |
| **2. Capture Vitals** | Records BP, heart rate, temperature, SpO2, weight, and allergy updates | Vitals Modal → `POST /api/vitals` | Timestamped vitals attached to visit; status → `Ready_For_Doctor` | Eliminates verbal or sticky-note vitals handoffs |
| **3. Care Support** | Reviews doctor-authored care instructions and active prescriptions for assigned patients | Patient Care View → `GET /api/encounters/care-summary` | Clear visibility into medication & care orders | Reduces miscommunication during care delivery |
| **4. Sample & Ward Care** | Updates ordered lab sample status (`Sample_Collected`) and records inpatient ward vitals/notes | Lab / Ward Board → `PATCH /api/labs/:id/status`, `POST /api/vitals` | Real-time tracking of sample collection and inpatient progress | Improves lab turnaround and ward shift visibility |
| **5. Discharge Prep** | Completes nursing discharge checklist once doctor orders discharge | Ward Discharge Checklist → `PATCH /api/admissions/:id/nursing-clear` | Signals Accountant/Receptionist for billing clearance | Speeds up bed turnover |

---

### 1.5 Accountant (`accountant`) Journey Map
**Goal:** Ensure accurate billing, reconcile payments, manage adjustments/voids, and produce financial reports without accessing clinical PHI.

| Journey Stage | User Actions | System Touchpoints | Expected Outcome | Pain Points Mitigated |
| :--- | :--- | :--- | :--- | :--- |
| **1. Review Queue** | Logs in to Finance Dashboard; views unpaid, partially paid, and discharge-pending invoices | Finance Dashboard → `GET /api/invoices` | Clear financial queue with masked clinical details | Separates financial duties from clinical privacy |
| **2. Audit & Adjust** | Reviews itemized billable services (consults, labs, bed days); applies approved adjustments or voids | Invoice Detail → `PATCH /api/invoices/:id`, `PATCH /api/invoices/:id/void` | Accurate ledger with mandatory reason & audit trail | Prevents unauthorized or unlogged billing edits |
| **3. Reconcile** | Records simulated settlements, partial payments, or refunds | Payment Panel → `POST /api/invoices/:id/payments` | Invoice transitions cleanly to `Paid` or `Refunded` | Eliminates manual spreadsheet reconciliation errors |
| **4. Discharge Clear** | Confirms inpatient invoice settlement for discharge clearance | Admission Billing Gate → `PATCH /api/admissions/:id/billing-clear` | Patient cleared for final discharge | Prevents unbilled inpatient discharges |
| **5. Report** | Views revenue summaries by period, department, or payment status | Finance Reports → `GET /api/finance/summary` | Accurate financial metrics for hospital management | Replaces error-prone manual end-of-day tallying |

---

### 1.6 Patient (`patient`) Journey Map
**Goal:** Manage personal appointments, securely access medical summaries and bills, and understand health information clearly.

| Journey Stage | User Actions | System Touchpoints | Expected Outcome | Pain Points Mitigated |
| :--- | :--- | :--- | :--- | :--- |
| **1. Access** | Logs into Patient Portal (or registers if enabled) | Portal Login → `POST /api/auth/login` | Sees personal dashboard scoped strictly to own records | Protects privacy against unauthorized peer access |
| **2. Book Visit** | Browses doctors/departments and books or cancels own appointment; optionally uses AI Appointment Assistant | Booking Wizard → `POST /api/v1/appointments`, `POST /api/v1/ai/appointment-assistant` | Confirmed appointment slot & structured booking guidance | Eliminates long phone hold times to book visits |
| **3. Track Visit** | Checks upcoming appointment status and queue updates | My Appointments → `GET /api/v1/appointments?scope=own` | Clear visit date, doctor, and status visibility | Reduces uncertainty around appointment timing |
| **4. Review Care** | Views own finalized prescriptions and published lab results/PDFs; optionally asks Gemini AI for Prescription Explanation | Records Portal → `GET /api/v1/prescriptions`, `POST /api/v1/ai/prescription-explanation` | Understandable medication instructions with medical disclaimer | Reduces confusion over medical jargon |
| **5. Billing** | Views own itemized invoices and payment statuses | My Billing → `GET /api/invoices?scope=own` | Transparent view of charges and paid receipts | Eliminates surprise or unclear hospital bills |

---

## 2–5. Use Case Descriptions (Main Success, Alternative Flows & Error Scenarios)

### UC-01: User Authentication & Session Validation
- **Primary Actor:** Any Registered User (`Super Admin`, `Doctor`, `Receptionist`, `Nurse`, `Accountant`, `Patient`)
- **Preconditions:** User account exists and `isActive === true`.
- **Trigger:** User submits email and password on Login screen.
- **Main Success Scenario:**
  1. User enters email and password and submits login form.
  2. Client sends `POST /api/auth/login` with `credentials: 'include'`.
  3. Server validates input, fetches user by email, and verifies password hash.
  4. Server verifies `user.isActive === true`.
  5. Server signs JWT containing `userId`, `role`, and `tokenVersion`, and sets it in an `HttpOnly`, `SameSite` cookie.
  6. Server returns safe user profile (excluding password hash).
  7. Client stores safe user context in memory and navigates to the role-specific dashboard.
- **Alternative Flows:**
  - **AF-1 (Session Restoration on Page Refresh):** Client calls `GET /api/auth/me` on boot; if cookie is valid and user is active, session restores seamlessly.
  - **AF-2 (Logout):** User clicks Logout → Client calls `POST /api/auth/logout` → Server clears auth cookie and Client redirects to `/login`.
- **Error Scenarios:**
  - **EF-1 (Invalid Credentials):** Wrong email or password → Server returns `401 Unauthorized` (`"Invalid email or password"`) without revealing which field failed.
  - **EF-2 (Deactivated Account):** `isActive === false` → Server returns `403 Forbidden` (`"Account is deactivated. Contact administrator."`).
  - **EF-3 (Rate Limit Exceeded):** Excessive failed logins → Server returns `429 Too Many Requests`.
- **Postconditions:** Authenticated HTTP-only session established or safely rejected.

---

### UC-02: Staff Provisioning & Role Governance
- **Primary Actor:** `Super Admin`
- **Preconditions:** Authenticated as active `super_admin`.
- **Trigger:** Super Admin opens Staff Management and clicks "Add Staff Member" or edits an existing account.
- **Main Success Scenario:**
  1. Super Admin enters staff name, email, department (if clinical), initial password, and selects canonical role (`doctor`, `nurse`, `receptionist`, `accountant`, or `super_admin`).
  2. Client submits `POST /api/users`.
  3. Server validates RBAC (`super_admin` only), checks email uniqueness, hashes password, and creates user record (plus Doctor profile metadata if role is `doctor`).
  4. Server writes an audit log entry recording `actorId`, `targetUserId`, and `assignedRole`.
  5. Client displays confirmation and updated staff table.
- **Alternative Flows:**
  - **AF-1 (Role Change or Deactivation):** Super Admin updates a staff member's role or sets `isActive: false` → Server increments `tokenVersion`, invalidating existing JWT cookies on next request, and logs the change.
- **Error Scenarios:**
  - **EF-1 (Unauthorized Role Attempt):** Non-admin calls `/api/users` → Server returns `403 Forbidden`.
  - **EF-2 (Duplicate Email):** Email already registered → Server returns `409 Conflict`.
  - **EF-3 (Last Super Admin Protection):** Request tries to deactivate or demote the sole active `super_admin` → Server rejects with `409 Conflict` (`"Cannot deactivate or demote the last active Super Admin"`).
- **Postconditions:** Staff account created/updated and governance audit trail persisted.

---

### UC-03: Patient Registration & Demographic Intake
- **Primary Actor:** `Receptionist` (Secondary: `Patient` if self-registration enabled per `UCR-004`)
- **Preconditions:** Actor authenticated with permission to create/update patient records.
- **Trigger:** New patient arrives at front desk or requests registration.
- **Main Success Scenario:**
  1. Receptionist searches patient directory by name/phone/MRN to verify patient is not already registered.
  2. Receptionist opens "Register Patient" form and enters demographics (full name, DOB, gender, phone, address, emergency contact, blood group).
  3. Client submits `POST /api/v1/patients` (optionally including `createPortalAccount: true` and portal email/password).
  4. Server validates fields, generates unique Medical Record Number (MRN), persists Patient document, and—when `createPortalAccount: true`—creates a linked `User` account hardcoded to `role: 'patient'`.
  5. Client displays newly created patient profile with generated MRN.
- **Alternative Flows:**
  - **AF-1 (Existing Patient Update):** Receptionist locates existing patient and updates phone/address/emergency contact via `PATCH /api/patients/:id`.
  - **AF-2 (Patient Self-Registration — Provisional):** Visitor registers via `/api/auth/register`; server hardcodes `role: 'patient'`, ignores any supplied `role` field, and creates linked Patient record.
- **Error Scenarios:**
  - **EF-1 (Validation Failure):** Missing required fields or invalid phone/DOB format → Server returns `400 Bad Request` with field errors.
  - **EF-2 (Duplicate Identity Conflict):** Matching email/phone already linked to an account → Server returns `409 Conflict`.
- **Postconditions:** Patient has a unique MRN and is eligible for scheduling.

---

### UC-04: Appointment Booking, Conflict Check & Check-In
- **Primary Actor:** `Receptionist` or `Patient`
- **Preconditions:** Patient exists; target Doctor is active with configured schedule.
- **Trigger:** Patient requests an appointment online or at reception.
- **Main Success Scenario:**
  1. Actor selects department, doctor, and preferred date.
  2. Client queries `GET /api/doctors/:id/availability?date=...` to display open time slots.
  3. Actor selects slot, enters visit reason, and confirms booking (`POST /api/appointments`).
  4. Server verifies slot is free (no overlapping active appointment for that doctor) and binds `patientId` (derived from `req.user` if `patient` role, or selected ID if `receptionist`).
  5. Server saves appointment with status `Scheduled`.
  6. Upon patient arrival, Receptionist transitions status to `Checked_In` (`PATCH /api/appointments/:id/status`).
- **Alternative Flows:**
  - **AF-1 (Reschedule):** Authorized actor selects new open slot via `PATCH /api/appointments/:id` while status is `Scheduled`.
  - **AF-2 (Cancellation):** Patient (own) or Receptionist cancels appointment with reason → status becomes `Cancelled`, freeing the slot.
  - **AF-3 (No-Show):** Receptionist marks missed `Scheduled` appointment as `No_Show`.
- **Error Scenarios:**
  - **EF-1 (Double-Booking Conflict):** Concurrent booking took the slot first → Server returns `409 Conflict` (`"Selected slot is no longer available"`).
  - **EF-2 (IDOR Attempt):** Patient passes another `patientId` in request body → Server ignores/rejects (`403 Forbidden`) and scopes strictly to `req.user.patientId`.
  - **EF-3 (Invalid State Transition):** Attempting to check in a `Cancelled` or `Completed` appointment → Server returns `400 Bad Request` / `409 Conflict`.
- **Postconditions:** Appointment booked or updated; checked-in visits enter Nurse triage queue.

---

### UC-05: Triage & Vital Signs Capture
- **Primary Actor:** `Nurse` (Secondary: `Doctor`)
- **Preconditions:** Appointment is in `Checked_In` (or inpatient is `Admitted_Bed_Assigned`/`Under_Care`).
- **Trigger:** Nurse calls checked-in patient for pre-consultation triage.
- **Main Success Scenario:**
  1. Nurse selects patient from the Triage Queue (`GET /api/appointments?status=Checked_In`).
  2. Nurse transitions appointment to `In_Triage`.
  3. Nurse records vitals (BP, pulse, temperature, respiratory rate, SpO2, height, weight) and verifies allergies (`POST /api/vitals`).
  4. Server persists Vitals record with `recordedBy: req.user.id` and timestamp.
  5. Nurse transitions appointment status to `Ready_For_Doctor`.
- **Alternative Flows:**
  - **AF-1 (Direct Doctor Vitals Entry):** Doctor records or updates vitals directly during consultation if triage was bypassed.
- **Error Scenarios:**
  - **EF-1 (Out-of-Range / Malformed Vitals):** Non-numeric or physiologically invalid inputs → Server returns `400 Bad Request` with validation feedback.
  - **EF-2 (Unauthorized Role):** Receptionist or Accountant attempts `POST /api/vitals` → Server returns `403 Forbidden`.
- **Postconditions:** Vitals recorded in patient EMR; patient visible in Doctor's ready queue.

---

### UC-06: Clinical Consultation, AI Summarization & E-Prescription
- **Primary Actor:** `Doctor`
- **Preconditions:** Patient is `Checked_In` or `Ready_For_Doctor` and assigned to the Doctor.
- **Trigger:** Doctor starts consultation from dashboard.
- **Main Success Scenario:**
  1. Doctor starts visit (`In_Consultation`) and opens patient EMR view.
  2. *(Optional AI Step)* Doctor clicks "AI Notes Summarizer" or "Medical Report Summarizer" → Client calls `POST /api/v1/ai/notes-summary` or `/api/v1/ai/report-summary` → Server verifies care relationship, strips direct PII, queries Google Gemini API, and returns concise summary with mandatory doctor-review disclaimer.
  3. Doctor records chief complaint, clinical observations, diagnosis, and follow-up plan (`POST /api/encounters`).
  4. Doctor creates digital prescription items (`POST /api/prescriptions`) specifying drug name, dosage, frequency, duration, and instructions.
  5. Doctor finalizes encounter (`PATCH /api/encounters/:id/finalize`), transitioning appointment to `Completed`.
- **Alternative Flows:**
  - **AF-1 (Save as Draft):** Doctor saves encounter as `Draft` while awaiting lab results, then finalizes later.
  - **AF-2 (Post-Finalization Addendum):** Doctor needs to correct a finalized note → Doctor submits a timestamped clinical addendum rather than overwriting original history.
- **Error Scenarios:**
  - **EF-1 (Gemini API Unavailable / Timeout):** Gemini fails or exceeds timeout → Server logs error metadata, returns `503 Service Unavailable` with friendly fallback message; Doctor completes consultation manually without disruption.
  - **EF-2 (Cross-Doctor Draft Edit):** Another Doctor tries to edit an unfinalized draft they did not author → Server returns `403 Forbidden`.
- **Postconditions:** Finalized encounter and prescription persisted, immutable, and visible to authorized roles and owning Patient.

---

### UC-07: Diagnostic Lab Ordering, File Attachments & Result Publishing
- **Primary Actor:** `Doctor` and Authorized `Nurse` (Secondary: `Patient`)
- **Preconditions:** Active encounter or admitted patient under Doctor's care.
- **Trigger:** Doctor determines diagnostic tests are required.
- **Main Success Scenario:**
  1. Doctor orders one or more lab tests from service catalog (`POST /api/v1/labs`) linked to `encounterId` and `patientId`.
  2. Order is created with status `Ordered`.
  3. Nurse collects sample and updates status to `Sample_Collected` (`PATCH /api/v1/labs/:id/status`).
  4. Doctor or an explicitly authorized Nurse (`User.permissions.canPublishLabResults === true`, default `false`, granted by `Super Admin` and enforced server-side) enters structured test values, optionally uploads PDF/image diagnostic files (`POST /api/v1/labs/:id/attachments`), and marks status `Published` (`PATCH /api/v1/labs/:id/results`)—emitting a mandatory `AuditLog` entry.
  5. Doctor reviews finalized report (and may invoke Medical Report Summarizer); Patient views published report and securely downloads attachments in Patient Portal.
- **Alternative Flows:**
  - **AF-1 (Order Cancellation):** Doctor cancels an `Ordered` lab test prior to sample collection (`Cancelled`).
- **Error Scenarios:**
  - **EF-1 (Unpublished Result Access):** Patient attempts to access `Ordered` or `In_Progress` draft lab item → Filtered out / `403 Forbidden` until `Published`.
  - **EF-2 (Mutation After Publish):** Attempt to overwrite a `Published` lab report directly → Rejected with `409 Conflict`.
- **Postconditions:** Diagnostic results linked to EMR and billable line item ready for invoicing.

---

### UC-08: Inpatient Admission, Bed Assignment & Ward Care
- **Primary Actor:** `Doctor` (orders admission/discharge), `Nurse` (ward care & vitals), `Receptionist` (bed/intake coordination), `Accountant` (billing clearance)
- **Preconditions:** Patient exists in system; hospital ward/bed catalog configured by `Super Admin`.
- **Trigger:** Doctor determines patient requires inpatient admission during consultation or emergency intake.
- **Main Success Scenario:**
  1. Doctor creates an Admission Order (`POST /api/admissions`) specifying admitting diagnosis, requested ward type, and care instructions (`Admission_Ordered`).
  2. Receptionist or Nurse selects an available bed from ward board and confirms admission (`PATCH /api/admissions/:id/admit`) → status becomes `Admitted_Bed_Assigned` and bed status becomes `Occupied`.
  3. During stay (`Under_Care`), Nurses record periodic vitals and care notes; Doctors record daily rounds/progress encounters and orders.
  4. When clinically ready, Doctor initiates discharge (`Discharge_Initiated`) with discharge summary and home prescriptions.
  5. Nurse completes nursing discharge checklist; Accountant confirms billing settlement (`Billing_Clearance_Pending` → cleared).
  6. Authorized staff completes final discharge (`PATCH /api/admissions/:id/discharge`) → status becomes `Discharged` and bed returns to `Available` (or `Cleaning` → `Available`).
- **Alternative Flows:**
  - **AF-1 (Bed Transfer):** Nurse/Receptionist transfers patient to another ward/bed (`Bed_Transfer` event), atomically freeing old bed and occupying new bed.
  - **AF-2 (Admission Cancelled Before Check-In):** Doctor cancels order while status is `Admission_Ordered` (`Admission_Cancelled`).
- **Error Scenarios:**
  - **EF-1 (Bed Already Occupied):** Concurrent assignment targets an occupied bed → Server rejects with `409 Conflict`.
  - **EF-2 (Premature Discharge Blocked):** Attempt to finalize `Discharged` while `Billing_Clearance_Pending` is unresolved (unless emergency override policy applies) → Server returns `409 Conflict`.
- **Postconditions:** Complete inpatient stay history, clinical discharge summary, freed bed, and settled billing recorded.

---

### UC-09: Invoice Generation & Front-Desk Payment Collection
- **Primary Actor:** `Receptionist` or `Accountant`
- **Preconditions:** Billable event exists (completed appointment, lab order, or inpatient stay) and service fees are configured.
- **Trigger:** Patient checks out of outpatient visit or reaches billing stage.
- **Main Success Scenario:**
  1. Receptionist or Accountant opens Billing for patient and creates itemized invoice (`POST /api/invoices`) pulling service codes/prices (consultation fee, lab fees, bed/day charges) without exposing clinical notes.
  2. Server calculates line totals, tax, and invoice totals strictly in **integer minor units** (`subtotalMinor`, `taxTotalMinor`, `totalAmountMinor`, `currencyCode`, `minorUnitDigits` from `HospitalSettings`), saving invoice as `Issued_Unpaid`.
  3. Actor records simulated payment (`POST /api/v1/invoices/:id/payments`) specifying `amountMinor` (integer `> 0`), matching `currencyCode`, and method (`Cash`, `Card_Sim`, `Insurance_Sim`).
  4. Server atomically updates `amountPaidMinor` and `balanceDueMinor` using exact integer subtraction, and sets status to `Paid` (or `Partially_Paid`).
  5. Patient can view/download formatted receipt in Patient Portal (display converted via `minorUnitDigits`).
- **Alternative Flows:**
  - **AF-1 (Draft Invoice Review):** Accountant creates invoice in `Draft` state to verify multi-day inpatient charges before issuing (`Issued_Unpaid`).
  - **AF-2 (Installment / Partial Payment):** `amountMinor < totalAmountMinor` → status becomes `Partially_Paid` until remaining `balanceDueMinor === 0`.
- **Error Scenarios:**
  - **EF-1 (Overpayment / Negative / Float Amount):** Non-integer `amountMinor`, `amountMinor <= 0`, currency mismatch, or `amountMinor > balanceDueMinor` → Server returns `400 Bad Request`.
  - **EF-2 (Client Price Tampering):** Client submits modified unit price when role is `Receptionist` → Server always resolves authoritative prices from Service Catalog.
- **Postconditions:** Authoritative invoice and simulated payment transaction persisted.

---

### UC-10: Invoice Adjustment, Voiding & Financial Reporting
- **Primary Actor:** `Accountant`
- **Preconditions:** Authenticated as `accountant`.
- **Trigger:** Billing discrepancy, cancelled service, refund request, or period-end financial review.
- **Main Success Scenario:**
  1. Accountant reviews invoice details (`GET /api/invoices/:id`)—receiving strictly billing line items and masked clinical references.
  2. To void an erroneous unpaid invoice or process a simulated refund on a paid invoice, Accountant submits `PATCH /api/invoices/:id/void` or `POST /api/invoices/:id/refund` with mandatory reason.
  3. Server updates status (`Void` or `Refunded`), records immutable ledger/audit entry with `actorId`, and updates financial aggregates.
  4. Accountant opens Financial Reports (`GET /api/finance/summary`) filtered by date range to review totals by status and service category.
- **Alternative Flows:**
  - **AF-1 (Receptionist Denial):** Receptionist attempts to void or refund a settled invoice → Server blocks with `403 Forbidden`.
- **Error Scenarios:**
  - **EF-1 (Missing Void/Refund Reason):** Accountant omits mandatory reason → Server returns `400 Bad Request`.
  - **EF-2 (Clinical Data Probe):** Accountant requests `/api/encounters/:id` or `/api/vitals` → Server denies with `403 Forbidden`.
- **Postconditions:** Ledger accuracy preserved with full financial auditability.

---

### UC-11: Patient Portal Record Access & Gemini AI Explanation
- **Primary Actor:** `Patient`
- **Preconditions:** Authenticated as `patient`; finalized prescription or published lab report exists for that patient.
- **Trigger:** Patient views own lab report or prescription and clicks "Explain in Simple Terms".
- **Main Success Scenario:**
  1. Patient navigates to My Lab Reports (`GET /api/labs?scope=own`) or My Prescriptions (`GET /api/prescriptions?scope=own`).
  2. Patient clicks "Explain Prescription with AI" on a finalized prescription (`POST /api/v1/ai/prescription-explanation` with `prescriptionId`).
  3. Server verifies `req.user.role === 'patient'` and `record.patientId === req.user.patientId`.
  4. Server strips personal identifiers (name, MRN, phone, DOB), constructs a bounded educational prompt, and invokes Google Gemini API.
  5. Server returns plain-language explanation plus mandatory medical disclaimer (`"For informational purposes only; follow your doctor's instructions."`).
- **Alternative Flows:**
  - **AF-1 (AI Appointment Assistant):** Prior to booking/visiting, Patient uses `POST /api/v1/ai/appointment-assistant` to structure symptoms and get non-diagnostic department suggestions.
- **Error Scenarios:**
  - **EF-1 (Cross-Patient IDOR):** Patient passes another patient's `resourceId` → Server returns `403 Forbidden` before invoking Gemini.
  - **EF-2 (AI Rate Limit / Failure):** Patient exceeds AI quota (`429`) or Gemini times out (`503`) → Record remains readable; AI panel shows polite retry message.
- **Postconditions:** Patient receives safe, non-diagnostic explanation without leaking PII or secrets.

---

### UC-12: Administrative Dashboard & Audit Oversight
- **Primary Actor:** `Super Admin`
- **Preconditions:** Authenticated as `super_admin`.
- **Trigger:** Super Admin opens dashboard or investigates a security/operational event.
- **Main Success Scenario:**
  1. Super Admin loads Admin Dashboard (`GET /api/admin/overview`).
  2. Server returns aggregate counts (active staff by role, total registered patients, today's appointments by status, occupied vs. available beds, aggregate revenue summary) with zero clinical PHI.
  3. Super Admin opens Audit Logs (`GET /api/audit-logs`) filtering by actor, action type, or date range to inspect logins, role changes, and failed access attempts.
- **Alternative Flows:**
  - **AF-1 (Facility Catalog Update):** Super Admin adds/deactivates a department or updates catalog entry; existing historical records remain intact.
- **Error Scenarios:**
  - **EF-1 (Clinical Endpoint Access):** Super Admin attempts to query `/api/encounters` → Server denies with `403 Forbidden` per least-privilege policy.
- **Postconditions:** Governance oversight achieved with strict PHI minimization.

---

## 6. End-to-End Business Workflow

MediCare HMS coordinates hospital operations across departments through strict role handoffs:

1. **Governance Setup (`Super Admin`):** Configures departments, wards/beds, service/fee catalog, and staff accounts (`Doctor`, `Nurse`, `Receptionist`, `Accountant`).
2. **Intake & Scheduling (`Receptionist` / `Patient`):** Patient is registered (unique MRN) and scheduled into a conflict-free doctor slot. Upon arrival, Receptionist marks the patient `Checked_In`.
3. **Triage & Readiness (`Nurse`):** Nurse picks up `Checked_In` patients, records vital signs and allergies, and moves the visit to `Ready_For_Doctor`.
4. **Clinical Care (`Doctor`):** Doctor reviews EMR (optionally assisted by Gemini clinical summary), documents encounter notes & diagnosis, and either:
   - **Outpatient Path:** Issues digital prescriptions / lab orders and finalizes the visit (`Completed`), **or**
   - **Inpatient Path:** Issues an Admission Order (`Admission_Ordered`), triggering bed assignment (`Receptionist`/`Nurse`), ongoing ward vitals & rounds (`Nurse`/`Doctor`), and eventual `Discharge_Initiated`.
5. **Diagnostics Loop (`Doctor` + `Nurse`):** Ordered lab tests progress through sample collection and result publication, feeding back into the patient's EMR and Patient Portal.
6. **Billing & Settlement (`Receptionist` + `Accountant`):** Billable services (consultation, labs, ward stay) generate itemized invoices (`Issued_Unpaid`). Receptionist collects front-desk simulated payments; Accountant reconciles balances, handles voids/refunds, clears inpatient discharge billing, and generates financial reports—never seeing clinical notes.
7. **Patient Continuity (`Patient`):** Patient accesses finalized prescriptions, published lab reports, invoices, and safe Gemini plain-language explanations via the self-service portal.

---

## 7. Mermaid Flowcharts

### 7.1 End-to-End Hospital Clinical & Billing Workflow

```mermaid
flowchart TD
    Start(["Patient Arrives or Uses Portal"]) --> RegCheck{"Registered Patient?"}
    RegCheck -- "No" --> Register["Receptionist Registers Patient and Generates MRN"]
    RegCheck -- "Yes" --> Book["Book Appointment (Receptionist or Patient)"]
    Register --> Book
    Book --> CheckIn["Patient Arrives -> Receptionist Marks Checked_In"]
    CheckIn --> Triage["Nurse Captures Vitals and Allergies -> Ready_For_Doctor"]
    Triage --> Consult["Doctor Reviews EMR (+ Optional Gemini Summary) and Consults"]
    Consult --> Path{"Care Path?"}

    Path -- "Outpatient" --> Orders["Doctor Issues Prescription / Lab Orders and Finalizes Visit"]
    Orders --> Labs{"Lab Ordered?"}
    Labs -- "Yes" --> LabFlow["Nurse Sample Collected -> Result Published to EMR"]
    Labs -- "No" --> BillGen
    LabFlow --> BillGen["Receptionist or Accountant Generates Itemized Invoice"]

    Path -- "Inpatient Admission" --> AdmitOrder["Doctor Creates Admission Order"]
    AdmitOrder --> BedAssign["Bed Assigned -> Admitted_Bed_Assigned"]
    BedAssign --> WardCare["Nurse Captures Ward Vitals; Doctor Conducts Rounds"]
    WardCare --> DischargeInit["Doctor Initiates Discharge + Summary"]
    DischargeInit --> DischargeClear["Nurse Checklist + Accountant Billing Clearance"]
    DischargeClear --> Discharged["Patient Discharged and Bed Released"]

    BillGen --> Pay["Simulated Payment Recorded -> Paid / Partially_Paid"]
    Pay --> Reconcile["Accountant Reconciles Ledger or Handles Void / Refund"]
    Reconcile --> Portal(["Patient Views Finalized Records and Receipts"])
    Discharged --> Portal
```

### 7.2 Authentication, RBAC & Gemini AI Execution Flow

```mermaid
flowchart LR
    Req["Client Request (With HttpOnly JWT Cookie)"] --> Auth{"Valid JWT & Active User?"}
    Auth -- "No" --> E401["Return 401 Unauthorized"]
    Auth -- "Yes" --> Role{"Role Allowed for Route?"}
    Role -- "No" --> E403["Return 403 Forbidden"]
    Role -- "Yes" --> Own{"Record Ownership Verified?"}
    Own -- "No" --> E403
    Own -- "Yes" --> IsAI{"Gemini AI Endpoint?"}
    IsAI -- "No" --> DB["Execute Scoped MongoDB Operation & DTO Mask"]
    DB --> OK["Return 200 / 201 Safe JSON"]
    IsAI -- "Yes" --> Rate{"Within AI Rate Limit?"}
    Rate -- "No" --> E429["Return 429 Too Many Requests"]
    Rate -- "Yes" --> Strip["Server Strips Direct PII & Builds Prompt"]
    Strip --> Gemini["Call Google Gemini API (Server Key Only)"]
    Gemini -- "Success" --> Disclaimer["Attach Assistive Disclaimer & Return 200"]
    Gemini -- "Timeout / Error" --> Fallback["Return 503 Graceful Fallback (Core HMS Unaffected)"]
```

---

## 8. Appointment Lifecycle

### 8.1 State Diagram

```mermaid
stateDiagram-v2
    [*] --> Scheduled : Booked by Receptionist or Patient
    Scheduled --> Checked_In : Receptionist marks arrival
    Scheduled --> Cancelled : Cancelled by Patient or Receptionist
    Scheduled --> No_Show : Receptionist marks missed slot
    Checked_In --> In_Triage : Nurse starts vitals capture
    Checked_In --> Ready_For_Doctor : Triage skipped by clinical staff
    In_Triage --> Ready_For_Doctor : Nurse saves vitals
    Ready_For_Doctor --> In_Consultation : Doctor starts encounter
    In_Consultation --> Completed : Doctor finalizes encounter
    Completed --> [*]
    Cancelled --> [*]
    No_Show --> [*]
```

### 8.2 State Transition Matrix

| Current State | Next State | Authorized Roles | Rules / Side Effects |
| :--- | :--- | :--- | :--- |
| `(New)` | `Scheduled` | `receptionist`, `patient` | Must pass doctor slot conflict check. |
| `Scheduled` | `Checked_In` | `receptionist` | Enters Nurse triage queue. |
| `Scheduled` | `Cancelled` | `receptionist`, `patient` (own) | Frees time slot; stores reason & actor. |
| `Scheduled` | `No_Show` | `receptionist` | Frees slot if future; terminal state. |
| `Checked_In` | `In_Triage` | `nurse` | Locks triage focus for patient. |
| `In_Triage` / `Checked_In` | `Ready_For_Doctor` | `nurse`, `doctor` | Vitals attached if triaged; alerts Doctor queue. |
| `Ready_For_Doctor` | `In_Consultation` | `doctor` (assigned) | Links/creates Clinical Encounter draft. |
| `In_Consultation` | `Completed` | `doctor` (assigned) | Encounter finalized; triggers outpatient billing eligibility. |

---

## 9. Patient Admission Lifecycle (Inpatient Flow)

### 9.1 State Diagram

```mermaid
stateDiagram-v2
    [*] --> Admission_Ordered : Doctor orders inpatient admission
    Admission_Ordered --> Admission_Cancelled : Doctor cancels before bed check-in
    Admission_Ordered --> Admitted_Bed_Assigned : Receptionist or Nurse assigns open bed
    Admitted_Bed_Assigned --> Under_Care : Nurse begins inpatient ward care
    Under_Care --> Under_Care : Bed transfer (old bed freed, new occupied)
    Under_Care --> Discharge_Initiated : Doctor writes discharge order & summary
    Discharge_Initiated --> Billing_Clearance_Pending : Nurse completes ward checklist
    Billing_Clearance_Pending --> Discharged : Accountant confirms settlement & staff finalizes
    Discharged --> [*]
    Admission_Cancelled --> [*]
```

### 9.2 State Transition Matrix

| Current State | Next State | Authorized Roles | Rules / Side Effects |
| :--- | :--- | :--- | :--- |
| `(New)` | `Admission_Ordered` | `doctor` | Records admitting diagnosis & requested ward category. |
| `Admission_Ordered` | `Admission_Cancelled` | `doctor` | Allowed only prior to bed assignment. |
| `Admission_Ordered` | `Admitted_Bed_Assigned` | `receptionist`, `nurse` | Atomically marks selected bed `Occupied`. |
| `Admitted_Bed_Assigned` | `Under_Care` | `nurse`, `doctor` | Ongoing ward vitals, clinical rounds, and lab orders permitted. |
| `Under_Care` | `Under_Care` *(Transfer)* | `nurse`, `receptionist` | Atomic bed swap; old bed released, transfer timestamp logged. |
| `Under_Care` | `Discharge_Initiated` | `doctor` | Requires clinical discharge summary & home instructions. |
| `Discharge_Initiated` | `Billing_Clearance_Pending` | `nurse` | Confirms nursing discharge checklist complete; notifies Accountant. |
| `Billing_Clearance_Pending` | `Discharged` | `accountant` (clears bill) + `receptionist`/`nurse` (finalizes) | Requires settled invoice (or `Partially_Paid` if `HospitalSettings.allowPartialPaymentDischarge` is enabled); bed enters `Cleaning` (if `requireBedCleaning` enabled) or `Available`. |

---

## 10. Billing Lifecycle

### 10.1 State Diagram

```mermaid
stateDiagram-v2
    [*] --> Draft : Created by Accountant for multi-item review
    [*] --> Issued_Unpaid : Generated at front desk or finalized from Draft
    Draft --> Issued_Unpaid : Accountant finalizes items
    Draft --> Void : Discarded before issue
    Issued_Unpaid --> Partially_Paid : Partial simulated payment recorded
    Issued_Unpaid --> Paid : Full simulated payment recorded
    Issued_Unpaid --> Void : Accountant voids unpaid invoice
    Partially_Paid --> Paid : Remaining balance settled
    Partially_Paid --> Refunded : Accountant refunds & closes balance
    Paid --> Refunded : Accountant issues simulated refund with reason
    Paid --> [*]
    Refunded --> [*]
    Void --> [*]
```

### 10.2 State Transition Matrix

| Current State | Next State | Authorized Roles | Rules / Side Effects |
| :--- | :--- | :--- | :--- |
| `(New)` | `Draft` | `accountant` | Editable line items; invisible to Patient until issued. |
| `(New)` / `Draft` | `Issued_Unpaid` | `receptionist` (direct issue), `accountant` | Totals computed server-side from catalog fees; visible to Patient. |
| `Issued_Unpaid` | `Partially_Paid` | `receptionist`, `accountant` | `0 < amountPaidMinor < totalAmountMinor` (integer minor units); payment transaction appended. |
| `Issued_Unpaid` / `Partially_Paid` | `Paid` | `receptionist`, `accountant` | `balanceDueMinor === 0`; satisfies inpatient billing clearance gate. |
| `Draft` / `Issued_Unpaid` | `Void` | `accountant` | Requires mandatory void reason; immutable thereafter. |
| `Partially_Paid` / `Paid` | `Refunded` | `accountant` | Requires mandatory refund reason; logs simulated reversal entry. |

---

## Assumptions

1. **Full 12-Module + 5-AI v1 Scope:** Inpatient admissions, Pharmacy (`Medication` inventory & dispensing), Lab PDF/image attachments, and all 5 Gemini AI workflows are confirmed for v1 within the 6 canonical roles.
2. **Configurable Operational & Minor-Unit Rules:** `currencyCode`, `currencySymbol`, `minorUnitDigits`, `defaultTaxRatePercent`, `requireBedCleaning`, and `allowPartialPaymentDischarge` are read from `HospitalSettings` rather than hardcoded; all money values store integer `amountMinor` with zero floats.
3. **Lab Result Entry & Auditability:** `Doctor` and `Nurse` users explicitly authorized by `Super Admin` (`User.permissions.canPublishLabResults === true`, default `false`) publish Lab Results with mandatory audit logging.
4. **Simulated Payments Only:** All payment, partial payment, and refund transitions represent simulated accounting records using development dummy data.

---

## Remaining Unresolved Questions

None — all user journeys, state transitions, and operational lifecycles are finalized and ready for implementation upon user approval.
