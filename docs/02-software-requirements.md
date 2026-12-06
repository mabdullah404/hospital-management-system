# MediCare HMS — Software Requirements Specification (SRS)

**Document ID:** `02-software-requirements.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.2  
**Status:** Reconciled — Updated per Stakeholder Final Implementation Decisions  
**Date:** 2026-12-06  
**Prepared By:** Senior Software Requirements Engineer  
**Reference:** [01-project-brief.md](./01-project-brief.md)

> **Revision Note (v1.2):** Finalized `User.permissions.canPublishLabResults` (default `false`, `super_admin`-controlled, backend-enforced), confirmed **Recharts** for Reports & AI Hospital Analytics visualizations, and standardized billing/pharmacy monetary storage on **integer minor units (`amountMinor` + `currencyCode`)** via configurable `HospitalSettings`—clearing all remaining open SRS questions. Builds on v1.1 (6-role model, `Medication`, Lab PDF/images, 5 AI features, `HospitalSettings`).

---

## Document Conventions

- **Requirement ID Prefixes:**
  - `BR-###` — Business Requirements
  - `UR-###` — User Requirements
  - `SF-###` — System Features
  - `FR-###` — Functional Requirements
  - `NFR-###` — Non-Functional Requirements
  - `SC-###` — System Constraints
  - `DR-###` — Data Requirements
  - `SR-###` — Security Requirements
  - `PR-###` — Performance Requirements
  - `AC-###` — Acceptance Criteria
  - `UCR-###` — Unclear / Open Requirements (listed separately)
- **Status Tags:**
  - `[Confirmed]` — Directly derived from approved project constraints, technology stack, or Project Brief baseline.
  - `[Provisional]` — Baseline requirement aligned with the Project Brief, pending explicit stakeholder confirmation (tracked in the **Unclear Requirements** section).

---

## 1. Functional Requirements

### 1.1 Authentication & Session Management

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-001** | User Login | The system shall allow registered, active users to authenticate via email/username and password against the backend API. | High | Confirmed |
| **FR-002** | HTTP-Only JWT Session Issuance | Upon successful authentication, the server shall generate a signed JSON Web Token (JWT) and transmit it exclusively in an `HttpOnly` cookie (never in localStorage or response body tokens). | High | Confirmed |
| **FR-003** | User Logout | The system shall provide a logout endpoint and UI control that clears the authentication cookie and terminates the client session. | High | Confirmed |
| **FR-004** | Authenticated Session Verification | The system shall expose a protected endpoint (e.g., current-user profile retrieval) that validates the HTTP-only JWT cookie and returns the authenticated user's safe profile and role. | High | Confirmed |
| **FR-005** | Patient Self-Registration & Staff Portal Provisioning | Visitors may self-register as `patient`, and Receptionists/Super Admins may optionally create a linked `patient` portal account (`createPortalAccount: true`) during patient registration. | Medium | Confirmed |

### 1.2 Role-Based Access Control (RBAC) & Staff Management

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-006** | Role-Based Endpoint Authorization | The server shall enforce RBAC middleware on every protected API route, permitting access only to explicitly authorized user roles. | High | Confirmed |
| **FR-007** | Role-Tailored Client Routing | The client application shall render navigation menus, dashboards, and routes tailored to the authenticated user's role and redirect unauthorized route access. | High | Confirmed |
| **FR-008** | Staff Account Provisioning | Authorized Super Admins shall be able to create, view, update, and assign one of the 6 canonical roles (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`) to user accounts. | High | Confirmed |
| **FR-009** | Account Activation & Deactivation | Authorized Administrators shall be able to activate or deactivate user accounts without deleting historical clinical or audit records. | High | Confirmed |

### 1.3 Patient Registration & Electronic Medical Records (EMR)

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-010** | Patient Profile Management | Authorized staff (e.g., Receptionist, Admin) shall be able to register patients and update demographic and emergency contact details. | High | Confirmed |
| **FR-011** | Patient Search & Lookup | Authorized clinical and front-desk staff shall be able to search patient records by patient identifier, name, or contact details with paginated results. | High | Confirmed |
| **FR-012** | Medical Profile & History View | Authorized clinicians (Doctors, Nurses) shall be able to view a patient's consolidated medical record, including allergies, chronic conditions, past encounters, prescriptions, and lab reports. | High | Confirmed |
| **FR-013** | Vitals Recording | Authorized clinical staff (Nurses, Doctors) shall be able to record and view patient vital signs (e.g., blood pressure, heart rate, temperature, SpO2, weight) associated with a visit or patient record. | Medium | Provisional |
| **FR-014** | Patient Self-Service Record Access | Authenticated Patients shall be able to view their own demographic profile, upcoming/past appointments, prescriptions, lab results, and invoices—and shall be blocked from viewing any other patient's data. | High | Provisional |

### 1.4 Appointment Scheduling & Visit Workflow

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-015** | Doctor Availability Viewing | Authorized users (Receptionists, Patients, Admins) shall be able to view doctor departments, schedules, and available appointment slots. | High | Confirmed |
| **FR-016** | Appointment Booking | Authorized users (Receptionists, Patients) shall be able to book an appointment specifying patient, doctor, date/time slot, and visit reason. | High | Confirmed |
| **FR-017** | Double-Booking Prevention | The server shall validate slot availability and reject conflicting appointments for the same doctor and time window. | High | Confirmed |
| **FR-018** | Appointment Rescheduling & Cancellation | Authorized users shall be able to reschedule or cancel appointments according to role permissions, recording cancellation reason/actor. | High | Confirmed |
| **FR-019** | Visit Status Lifecycle | Staff shall be able to transition appointment/visit status through defined states (e.g., `Scheduled` → `Checked-In` → `In-Consultation` → `Completed` / `Cancelled` / `No-Show`). | High | Confirmed |

### 1.5 Clinical Encounters & Prescriptions

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-020** | Clinical Consultation Notes | Doctors shall be able to record structured clinical encounter notes (chief complaint, observations, assessment/diagnosis, follow-up instructions) linked to an appointment/patient. | High | Confirmed |
| **FR-021** | Digital Prescription Creation | Doctors shall be able to create digital prescriptions linked to a clinical encounter, specifying medication name, dosage, frequency, duration, and instructions. | High | Confirmed |
| **FR-022** | Encounter & Prescription Retrieval | Doctors, Nurses (assigned care), and the owning Patient (`Finalized` only) shall be able to view encounter summaries and prescriptions according to role permissions. | High | Confirmed |

### 1.6 Laboratory & Diagnostics Coordination

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-023** | Lab Test Ordering | Doctors shall be able to order diagnostic/lab tests linked to a patient encounter or admission, specifying test type, priority, and clinical indication. | High | Confirmed |
| **FR-024** | Lab Worklist & Status Tracking | Authorized clinical staff (`Doctor`, `Nurse`) shall be able to view lab orders and update sample/processing status (`Ordered` → `Sample_Collected` → `In_Progress` → `Published` / `Cancelled`). | High | Confirmed |
| **FR-025** | Lab Result Entry, File Uploads & Publication | Doctors and explicitly authorized Nurses (`User.permissions.canPublishLabResults === true`, default `false`, granted/revoked only by `Super Admin` and enforced on the backend) shall be able to enter structured diagnostic results, attach secure PDF/image reports (`StoredFile`), and publish finalized reports with full audit logging. | High | Confirmed |

### 1.7 Pharmacy & Medication Fulfillment

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-026** | Pharmacy Prescription Queue | Authorized clinical staff (`Nurse`, `Doctor`) shall be able to view finalized digital prescriptions awaiting medication dispensing. | Medium | Confirmed |
| **FR-027** | Medication Dispensing Status | Authorized `Nurse` and `Doctor` users shall be able to mark prescribed items as dispensed (or partially dispensed) and atomically decrement `Medication` stock with audit logging. | Medium | Confirmed |
| **FR-028** | Medication Inventory Tracking | `Super Admin` (catalog/stock setup), `Nurse` (stock adjustments), `Doctor` (read), and `Accountant` (pricing read/update) shall manage the `Medication` catalog and reorder alerts within the 6-role model. | Medium | Confirmed |

### 1.8 Billing & Invoicing

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-029** | Invoice Generation | `Receptionist` (`Issued_Unpaid` at checkout) and `Accountant` (`Draft` or `Issued_Unpaid`) shall generate itemized invoices using configurable `HospitalSettings` currency/minor-unit/tax rules and integer minor-unit `ServiceCatalog` prices (`amountMinor` + `currencyCode`). | High | Confirmed |
| **FR-030** | Simulated Payment Recording | `Receptionist` (payments) and `Accountant` (payments, partial payments, refunds, voids, adjustments) shall record simulated payment lifecycles using integer minor-unit calculations (`amountMinor`) to prevent floating-point errors. | High | Confirmed |
| **FR-031** | Invoice Viewing | `Accountant`, `Receptionist`, and the owning `Patient` (non-`Draft` own only) shall view itemized invoices and payment transaction history with clinical PHI masked. | High | Confirmed |

### 1.9 Inpatient / Ward & Bed Management

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-032** | Ward, Bed & Admission Lifecycle | Authorized staff (`Doctor` orders/discharge summary, `Receptionist`/`Nurse` bed assignment & transfer, `Nurse` ward checklist, `Accountant` billing clearance) shall manage inpatient stays using configurable bed-cleaning and partial-payment discharge rules. | Medium | Confirmed |

### 1.10 AI-Powered Assistance (Google Gemini API)

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-033** | Server-Side Gemini Gateway | All AI requests to the Google Gemini API shall be initiated exclusively from dedicated backend Express services using server-side environment credentials. | High | Confirmed |
| **FR-034** | Human-in-the-Loop AI Guardrails | Every AI-generated output displayed in the UI shall include a clear assistive disclaimer, and clinical AI outputs shall require doctor review before clinical action. | High | Confirmed |
| **FR-035** | Medical Report Summarizer & Doctor Notes Summarizer | Authorized `Doctor` users (and `Nurse` read-only where clinical context requires) shall generate structured AI summaries of published lab/medical reports and historical encounter notes via Gemini with PII stripped. | Medium | Confirmed |
| **FR-036** | Prescription Explanation | Authorized `Patient` (own finalized prescriptions) and `Doctor` users shall request plain-language explanations of prescription medications via Gemini. | Medium | Confirmed |
| **FR-037** | AI Appointment Assistant | Authorized `Patient` and `Receptionist` users shall use an AI-assisted appointment & symptom intake helper to structure visit reasons and suggest relevant departments without diagnosing. | Medium | Confirmed |
| **FR-038** | AI Hospital Analytics & Graceful Fallback | `Super Admin` and `Accountant` shall invoke AI Hospital Analytics strictly on aggregated, non-identifiable operational/financial metrics paired with **Recharts** visualizations. If Gemini fails or times out, the server returns `503` without affecting core HMS workflows. | High | Confirmed |

### 1.11 Administration, Configuration & Operational Dashboard

| ID | Title | Description | Priority | Status |
| :--- | :--- | :--- | :--- | :--- |
| **FR-039** | Role-Based Dashboards | Each of the 6 roles shall see a role-scoped summary dashboard displaying relevant metrics/tasks. | High | Confirmed |
| **FR-040** | Department, Doctor & Service Catalog | `Super Admin` shall manage departments, doctor profiles/schedules (`departmentId` required), and standard service catalog entries (with `Accountant` pricing alignment). | High | Confirmed |
| **FR-041** | Configurable Hospital Settings | `Super Admin` (and `Accountant` for currency/tax/billing rules) shall configure `HospitalSettings` (ISO `currencyCode`, `currencySymbol`, `minorUnitDigits`, `defaultTaxRatePercent`, bed cleaning toggle, partial-payment discharge policy) instead of hardcoding values. | High | Confirmed |

---

## 2. Non-Functional Requirements

| ID | Category | Requirement | Status |
| :--- | :--- | :--- | :--- |
| **NFR-001** | Maintainability & Modularity | Client and server codebases shall be organized into clean, single-responsibility modules (routes, controllers, services, models, middlewares on server; pages, components, hooks, services, context on client). | Confirmed |
| **NFR-002** | Usability & Accessibility | The UI built with Tailwind CSS and shadcn/ui shall be responsive across desktop and tablet/mobile viewports, provide clear form validation errors, loading states, and keyboard-accessible controls. | Confirmed |
| **NFR-003** | Reliability & Fault Isolation | Failures in optional or external subsystems (such as the Google Gemini API) shall not crash the Express server or block core CRUD clinical/appointment operations. | Confirmed |
| **NFR-004** | Consistency & API Contract | REST API endpoints shall follow consistent URL conventions, HTTP status codes, and uniform JSON response envelopes (success/error structure). | Confirmed |
| **NFR-005** | Observability & Error Logging | The backend shall log structured request errors and system exceptions without logging plaintext passwords, JWTs, API keys, or sensitive raw secrets. | Confirmed |
| **NFR-006** | Portability & Environment Config | All environment-specific values (MongoDB URI, JWT secret, Gemini API key, client origin, port) shall be externalized via environment variables with `.env.example` templates. | Confirmed |
| **NFR-007** | Documentation Traceability | Every implemented module and API route shall trace back to approved requirements and design specifications in `/docs`. | Confirmed |

---

## 3. System Constraints

| ID | Constraint | Source / Rationale |
| :--- | :--- | :--- |
| **SC-001** | **JavaScript Only:** All application code on both client and server must be written in JavaScript (`.js` / `.jsx`). TypeScript (`.ts` / `.tsx`) is strictly prohibited. | Project Rule #2 |
| **SC-002** | **Decoupled Client & Server:** Frontend (`React.js + Vite + Tailwind CSS + shadcn/ui`) and backend (`Node.js + Express.js`) must reside in separate directories with separate `package.json` dependencies and communicate only over HTTP/REST APIs. | Project Rule #3 & Tech Stack |
| **SC-003** | **Database Technology:** Persistence must use MongoDB with Mongoose ODM. | Tech Stack |
| **SC-004** | **Authentication Mechanism:** Authentication must use JWT stored in HTTP-only cookies. | Tech Stack & Project Rule #9 |
| **SC-005** | **AI Provider & Key Protection:** AI features must use the Google Gemini API invoked strictly from the server; API keys must never be bundled into or exposed to the frontend. | Tech Stack & Project Rule #11 |
| **SC-006** | **Development Data Restriction:** Only dummy/synthetic data shall be used during development and testing; no real patient PHI/PII may be used. | Project Rule #10 |
| **SC-007** | **Stage-Gate Process:** No application code may be generated until planning and design documentation stages in `/docs` are completed and approved. | Project Rule #6 |
| **SC-008** | **No Autonomous Clinical Decisions:** The system is constrained to workflow management and assistive AI; it must not present AI outputs as authoritative medical diagnoses or prescriptions. | Project Brief Out-of-Scope #2 |
| **SC-009** | **No Live Hardware or Live Payment Processing:** Direct medical device/HL7/PACS integration and live payment gateway processing are excluded from this phase. | Project Brief Out-of-Scope #3 & #4 |

---

## 4. Business Requirements

| ID | Business Requirement | Alignment |
| :--- | :--- | :--- |
| **BR-001** | Unify fragmented hospital workflows (intake, scheduling, clinical encounters, diagnostics, and billing) into a single digital platform to eliminate paper silos and duplicate entry. | Project Objective #1 |
| **BR-002** | Reduce clinician and administrative documentation overhead through controlled, assistive Google Gemini AI capabilities while preserving full clinician authority. | Project Objective #2 |
| **BR-003** | Protect sensitive operational and patient records through enforceable Role-Based Access Control (RBAC) and secure session management. | Project Objective #3 |
| **BR-004** | Establish a clean, modular, JavaScript-only client/server codebase that allows independent maintenance and future expansion. | Project Objective #4 |
| **BR-005** | Ensure predictable delivery quality through sequential `/docs` planning gates and verification of every deliverable before completion. | Project Rules #5, #6, #13 |
| **BR-006** | Enable safe development and demonstration using seeded synthetic hospital data with zero exposure of secrets or real patient data. | Project Rules #10, #11 |

---

## 5. User Requirements

| ID | User Persona | User Requirement |
| :--- | :--- | :--- |
| **UR-001** | **Super Admin (`super_admin`)** | As a Super Admin, I need to manage staff accounts, the 6 canonical roles, departments, catalogs, configurable hospital settings, audit logs, and aggregated AI Hospital Analytics without accessing clinical PHI. |
| **UR-002** | **Doctor (`doctor`)** | As a Doctor, I need to view my scheduled patients, review EMR histories and labs, record encounters and prescriptions, publish lab results, and invoke AI Report/Notes Summarizers and Prescription Explanations. |
| **UR-003** | **Nurse (`nurse`)** | As a Nurse, I need to record triage/ward vitals, update lab sample statuses, publish lab results when authorized, dispense medications from the pharmacy queue, and complete inpatient care/discharge checklists. |
| **UR-004** | **Receptionist (`receptionist`)** | As a Receptionist, I need to register patients (with optional `createPortalAccount`), book conflict-free appointments, use the AI Appointment Assistant, assign beds, and handle front-desk checkout billing. |
| **UR-005** | **Accountant (`accountant`)** | As an Accountant, I need to reconcile invoices, process simulated payments/refunds/voids, clear inpatient discharge billing, configure tax/currency rules, and view financial reports and aggregated AI Hospital Analytics—without seeing clinical PHI. |
| **UR-006** | **Patient (`patient`)** | As a Patient, I need to book/manage my appointments, use the AI Appointment Assistant, view my finalized prescriptions/published labs/PDF attachments/invoices, and request AI Prescription Explanations—strictly isolated to my own records. |
| **UR-007** | **Unauthenticated Visitor** | As an Unauthenticated Visitor, I need a public landing/directory/login/registration interface and must be blocked from all protected data. |

---

## 6. System Features

| ID | Feature Name | Summary Description | Mapped Functional Requirements |
| :--- | :--- | :--- | :--- |
| **SF-001** | **Secure Auth & RBAC** | HTTP-only cookie JWT authentication, logout, session restoration, role guards, and staff account governance. | `FR-001` – `FR-009` |
| **SF-002** | **Patient & EMR Management** | Patient registration, searchable directory, vitals tracking, and consolidated medical history views. | `FR-010` – `FR-014` |
| **SF-003** | **Smart Appointment & Queue Management** | Doctor availability lookup, conflict-free booking, rescheduling/cancellation, and visit status workflow. | `FR-015` – `FR-019` |
| **SF-004** | **Clinical Encounters & E-Prescriptions** | Structured consultation documentation and digital prescriptions linked to visits. | `FR-020` – `FR-022` |
| **SF-005** | **Diagnostics & Lab Workflow** | Test ordering, lab worklist management, status progression, and result publication. | `FR-023` – `FR-025` |
| **SF-006** | **Pharmacy & Medication Inventory** | `Medication` catalog, stock adjustments, and prescription dispense fulfillment within the 6-role model. | `FR-026` – `FR-028` |
| **SF-007** | **Billing & Simulated Payments** | Configurable currency/tax invoice generation and simulated payment/refund/void lifecycle. | `FR-029` – `FR-031` |
| **SF-008** | **Ward, Bed & Admission Management** | Inpatient admissions, atomic bed assignment/transfers, configurable cleaning & discharge clearance. | `FR-032` |
| **SF-009** | **Gemini AI Suite (5 Features)** | Medical Report Summarizer, AI Appointment Assistant, Doctor Notes Summarizer, AI Hospital Analytics (non-identifiable), Prescription Explanation. | `FR-033` – `FR-038` |
| **SF-010** | **Role Dashboards & Hospital Config** | Role-specific workspace views, department/catalog setup, and configurable `HospitalSettings`. | `FR-039` – `FR-041` |

---

## 7. Data Requirements

| ID | Data Requirement | Description |
| :--- | :--- | :--- |
| **DR-001** | **User Account Entity** | Store unique identifier, full name, unique email/username, securely hashed password, assigned role, active/inactive flag, and audit timestamps (`createdAt`, `updatedAt`). |
| **DR-002** | **Patient Entity** | Store unique Medical Record Number (MRN) / patient ID, link to optional User portal account, demographics (name, DOB, gender, phone, address, emergency contact), blood group, allergies, and medical background. |
| **DR-003** | **Appointment Entity** | Store references to Patient and Doctor, scheduled start/end date-time, department, visit reason, status enum, and cancellation/update metadata. |
| **DR-004** | **Clinical Encounter & Vitals Entity** | Store references to Appointment, Patient, and Doctor, vital signs snapshot, chief complaint, clinical notes, diagnosis/assessment, and timestamps. |
| **DR-005** | **Prescription Entity** | Store references to Encounter, Patient, and Doctor, medication line items (name, dosage, frequency, duration, instructions), and fulfillment status (`Pending`, `Dispensed`, `Cancelled`). |
| **DR-006** | **Lab Order & Result Entity** | Store references to Encounter, Patient, ordering Doctor, sample-collecting Nurse, and publishing Doctor/authorized Nurse, test name/code, status enum, structured findings/values, PDF/image `StoredFile` attachment refs, and audit timestamps. |
| **DR-007** | **Invoice / Billing Entity** | Store unique invoice number, Patient reference, optional Appointment/Encounter reference, itemized line items (description, quantity, unit price, subtotal), total amount, payment status enum, and payment timestamps. |
| **DR-008** | **Data Hygiene & Projection Rules** | Password hashes and internal tokens shall never be returned in API responses (excluded at Mongoose query/schema transform level). Development databases shall be populated exclusively via reproducible dummy seed scripts. |

---

## 8. Security Requirements

| ID | Security Requirement | Description |
| :--- | :--- | :--- |
| **SR-001** | **Password Hashing** | All user passwords shall be salted and hashed using a strong adaptive hashing algorithm (e.g., `bcrypt` or `argon2`) prior to MongoDB persistence. |
| **SR-002** | **HTTP-Only Cookie Attributes** | Auth cookies containing JWTs shall set `httpOnly: true`, `sameSite` protection (`lax` or `strict` per deployment origin), `secure: true` in production HTTPS, and explicit expiration (`maxAge`). |
| **SR-003** | **JWT Integrity & Expiration** | JWTs shall be signed with a strong server-side secret stored in environment variables and include bounded expiration claims. Expired or tampered tokens shall be rejected with HTTP `401`. |
| **SR-004** | **Server-Side RBAC Enforcement** | Every protected Express route must verify both authentication (`401` if unauthenticated) and role authorization (`403` if role not permitted); client-side route guards alone are insufficient. |
| **SR-005** | **Object-Level Authorization (IDOR Prevention)** | Endpoints returning or mutating patient-owned resources (appointments, encounters, prescriptions, lab results, invoices) must verify that a Patient user can only access records belonging to their own `patientId`. |
| **SR-006** | **Input Validation & Sanitization** | All incoming request bodies, query parameters, and URL ObjectIds must be validated on the server to prevent malformed writes and NoSQL operator injection (e.g., `$gt`, `$ne` key injection). |
| **SR-007** | **CORS & Security Headers** | The Express server shall configure strict CORS origin allowlisting with `credentials: true` and apply standard HTTP security headers (e.g., via `helmet`). |
| **SR-008** | **Rate Limiting** | Authentication endpoints (login/register) and Google Gemini AI endpoints shall enforce request rate limiting to mitigate brute-force attacks and AI quota abuse. |
| **SR-009** | **Secrets Management** | `.env` files containing `MONGO_URI`, `JWT_SECRET`, and `GEMINI_API_KEY` must be excluded from Git via `.gitignore` and never exposed to client bundles, logs, or error stack traces. |
| **SR-010** | **AI Prompt & PII Protection** | Requests sent to the Google Gemini API shall minimize or strip unnecessary personal identifiers (such as patient names, phone numbers, or national IDs) and sanitize user-provided prompt text *(exact PII policy pending `UCR-006`)*. |

---

## 9. Performance Requirements

*Note: Exact numeric SLAs have not yet been specified by stakeholders (see `UCR-007`). The targets below represent standard baseline engineering targets pending approval.*

| ID | Performance Requirement | Baseline Target (Provisional) |
| :--- | :--- | :--- |
| **PR-001** | **Standard API Response Time** | 95% of non-AI CRUD API requests (auth, appointments, patient lookup, billing) should complete within `<= 300 ms` under normal local/dev load. |
| **PR-002** | **List Pagination** | All collection endpoints (patients, appointments, lab orders, invoices) shall support server-side pagination (e.g., default 10–20 records per page, max 100) to avoid unbounded payloads. |
| **PR-003** | **Database Indexing** | High-frequency query fields (user email, patient MRN, appointment doctor + date, invoice number) shall have MongoDB indexes defined in Mongoose schemas. |
| **PR-004** | **AI Endpoint Timeout & Async UX** | Backend calls to the Google Gemini API shall enforce an explicit request timeout (e.g., `15–20 seconds`) and the UI shall display non-blocking loading indicators. |
| **PR-005** | **Frontend Load & Responsiveness** | Vite-bundled React client should leverage route/component code-splitting where appropriate and keep interactive UI state transitions responsive (`< 100 ms` local UI feedback). |

---

## 10. Acceptance Criteria

| ID | Acceptance Criterion | Verification Method |
| :--- | :--- | :--- |
| **AC-001** | **Decoupled JS-Only Codebase** | Repository contains separate `/client` and `/server` folders, zero `.ts`/`.tsx` files, and installs/builds cleanly using only JavaScript/JSX. |
| **AC-002** | **HTTP-Only JWT Authentication** | Logging in sets an `HttpOnly` cookie; browser JavaScript (`document.cookie`) cannot read the JWT; logging out clears the cookie and invalidates session access. |
| **AC-003** | **RBAC & IDOR Enforcement** | Automated/manual API tests confirm `401` for unauthenticated calls, `403` for disallowed roles, and `403`/`404` when a Patient attempts to access another patient's records. |
| **AC-004** | **End-to-End Core Clinical Workflow** | Using seeded dummy data: Receptionist/Patient books a conflict-free appointment → Doctor records encounter notes & prescription (+ optional lab order) → Lab Tech enters result (if in scope) → Invoice is generated and marked paid. |
| **AC-005** | **Gemini AI Server-Only Integration** | AI endpoints return useful assistive outputs using server-side `GEMINI_API_KEY`; client network/bundle inspection confirms the key is never sent to the browser; UI shows an assistive disclaimer. |
| **AC-006** | **AI Resilience** | Disabling or simulating an invalid/timed-out Gemini request returns a clean error message in the UI without crashing the backend or blocking non-AI workflows. |
| **AC-007** | **Secret Hygiene** | Repository scan confirms zero hardcoded API keys, DB credentials, or JWT secrets in tracked files. |
| **AC-008** | **Responsive UI** | Key workflows render cleanly without horizontal overflow or broken layouts on both desktop (`>= 1280px`) and mobile/tablet (`375px–768px`) viewports using Tailwind CSS and shadcn/ui. |

---

## Resolution Status of Formerly Unclear Requirements

All major scope ambiguities (`UCR-001`–`UCR-008`) have been resolved by Stakeholder Final Decisions 1–10:

| ID | Topic | Final Stakeholder Resolution |
| :--- | :--- | :--- |
| **UCR-001** | **Exact User Roles for v1** | **Resolved:** Locked to the 6 canonical roles: `super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`. No additional roles. |
| **UCR-002** | **v1 Module Scope Boundaries** | **Resolved:** Full 12-module v1 scope confirmed, including Pharmacy (`Medication` collection) and Inpatient Bed & Admission Management. |
| **UCR-003** | **Exact Google Gemini AI Use Cases** | **Resolved:** All 5 AI features confirmed (Medical Report Summarizer, AI Appointment Assistant, Doctor Notes Summarizer, AI Hospital Analytics for `super_admin`/`accountant` using aggregated non-identifiable data, Prescription Explanation). |
| **UCR-004** | **Patient Onboarding & Registration** | **Resolved:** Both public patient self-registration (`/auth/register`) and Receptionist optional `createPortalAccount` during patient registration are supported. |
| **UCR-005** | **Facility Topology & Configurable Rules** | **Resolved:** Single-facility v1 with configurable `HospitalSettings` for currency, tax, bed cleaning workflow, and partial-payment discharge allowance. |
| **UCR-006** | **AI Data Privacy & Audit Retention** | **Resolved:** Direct PII stripped before Gemini calls; AI Hospital Analytics uses aggregated non-identifiable metrics only; append-only `AuditLog` tracks AI, lab publication, role, and billing events. |
| **UCR-007** | **Session & Validation Policy** | **Resolved:** Single `HttpOnly` JWT cookie + `tokenVersion` DB revocation (`8h` default configurable via `JWT_EXPIRES_IN`) implemented and verified. |
| **UCR-008** | **File Uploads for Lab Reports** | **Resolved:** PDF and image (`PNG`/`JPEG`) lab report uploads supported in v1 via secure private file storage (`StoredFile`) and RBAC-gated downloads. |
| **UCR-009** | **Lab Result Publication Actor** | **Resolved:** Both `Doctor` and authorized `Nurse` users may enter and publish Lab Results with full audit logging. |

---

## Assumptions

1. **Carry-Forward Baseline:** Single-facility v1 deployment, human-in-the-loop AI requiring doctor review for clinical outputs, and synthetic development seed data.
2. **Configurable Operational & Monetary Rules:** Monetary values are stored as integer minor units (`amountMinor` / `*Minor` paired with `currencyCode`, zero floats) and formatted using currency-specific `minorUnitDigits`, `currencySymbol`, `defaultTaxRatePercent`, bed-cleaning toggle, and partial-payment discharge rules persisted in `HospitalSettings`.
3. **Nurse Lab Publishing Authorization:** `User.permissions.canPublishLabResults` defaults to `false`, can only be granted or revoked by `super_admin`, and is enforced on the backend alongside mandatory `AuditLog` entries.
4. **Analytics Charting Standard:** Reports and AI Hospital Analytics visualizations use **Recharts**.

---

## Remaining Unresolved Questions

None — all software requirements are finalized and ready for implementation upon user approval.
