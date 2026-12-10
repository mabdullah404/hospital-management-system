# MediCare HMS — REST API Specification

**Document ID:** `07-api-documentation.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.2  
**Status:** Reconciled — Updated per Stakeholder Final Implementation Decisions  
**Date:** 2026-12-06  
**Prepared By:** Senior Backend API Architect  
**OpenAPI Draft:** [openapi.yaml](./openapi.yaml)  
**References:** [03-roles-permissions.md](./03-roles-permissions.md), [04-user-journeys-use-cases.md](./04-user-journeys-use-cases.md), [05-system-architecture.md](./05-system-architecture.md), [06-database-design.md](./06-database-design.md)

> **Revision Note (v1.2):** Added `PATCH /api/v1/users/:id/permissions` (`super_admin`-only control for `User.permissions.canPublishLabResults`, default `false`, backend-enforced on Lab publishing/attachments), converted all Pharmacy, Service Catalog, Invoice, and Payment monetary payloads/responses to **integer minor units (`amountMinor` / `*Minor` + `currencyCode` + `HospitalSettings.minorUnitDigits`)**, and confirmed `Recharts`-compatible aggregate structures on Reports & AI Hospital Analytics.

---

## Global REST Conventions

- **Base Path:** `/api/v1` (versioned REST prefix for all endpoints modeled in `05-system-architecture.md`).
- **Content-Type:** `application/json` (except optional multipart uploads if enabled per `UCR-008`).
- **Authentication Mechanism:** JWT signed server-side and transmitted exclusively via an `HttpOnly`, `SameSite` cookie (`medicare_token`). Clients must send `credentials: 'include'`.
- **Standard Success Envelope:**
  ```json
  {
    "success": true,
    "message": "Operation completed",
    "data": {},
    "meta": { "page": 1, "limit": 20, "total": 45, "totalPages": 3 }
  }
  ```
- **Standard Error Envelope:**
  ```json
  {
    "success": false,
    "error": {
      "code": "FORBIDDEN",
      "message": "You do not have permission to perform this action.",
      "details": []
    },
    "requestId": "req_8f91a2c0"
  }
  ```
- **Common Error Responses Across Protected Endpoints:**
  - `400 BAD_REQUEST` — Validation error or invalid MongoDB ObjectId.
  - `401 UNAUTHORIZED` — Missing, expired, or revoked (`tokenVersion` mismatch / inactive account) HTTP-only JWT cookie.
  - `403 FORBIDDEN` — Role not in allowlist or record ownership (IDOR) check failed.
  - `404 NOT_FOUND` — Resource does not exist (or hidden for unauthorized access).
  - `409 CONFLICT` — State transition conflict, duplicate key, slot/bed conflict, or immutable finalized record.
  - `429 TOO_MANY_REQUESTS` — Rate limit exceeded (Auth and AI endpoints).
  - `500 INTERNAL_SERVER_ERROR` — Unhandled server fault (safe generic message only).

---

## 1. Authentication APIs (`/api/v1/auth`)

### 1.1 Login
- **HTTP Method:** `POST`
- **URL:** `/api/v1/auth/login`
- **Authentication:** None (Public)
- **Required Role:** Any active registered user
- **Request Body:** `{ "email": "string (required)", "password": "string (required)" }`
- **Response Format:** `200 OK` + sets `HttpOnly` JWT cookie; returns `{ "success": true, "data": { "user": { "id", "fullName", "email", "role", "patientId?", "doctorProfileId?" } } }`.
- **Validation:** Valid email format; non-empty password; rate-limited per IP/account.
- **Error Responses:** `400` (malformed input), `401` (invalid credentials), `403` (account deactivated), `429` (rate limit exceeded).

### 1.2 Patient Self-Registration *(Provisional — per `UCR-004`)*
- **HTTP Method:** `POST`
- **URL:** `/api/v1/auth/register`
- **Authentication:** None (Public)
- **Required Role:** Public visitor (server hardcodes `role: "patient"`)
- **Request Body:** `{ "fullName": "string", "email": "string", "password": "string", "phone?": "string" }`
- **Response Format:** `201 Created` + sets `HttpOnly` JWT cookie; returns safe user + created `Patient` MRN.
- **Validation:** Password is 8–128 characters and includes a letter and number; email must be unique; any client-supplied `role` field is rejected.
- **Error Responses:** `400` (validation failure), `409` (email already exists), `429` (rate limit exceeded).

### 1.3 Logout
- **HTTP Method:** `POST`
- **URL:** `/api/v1/auth/logout`
- **Authentication:** Required (or idempotent cookie clear)
- **Required Role:** Any authenticated role
- **Request Body:** None
- **Response Format:** `200 OK` + clears the session cookie and revokes existing sessions for that account.
- **Validation:** None.
- **Error Responses:** `500`.

### 1.4 Current Authenticated User
- **HTTP Method:** `GET`
- **URL:** `/api/v1/auth/me`
- **Authentication:** Required (`HttpOnly` JWT Cookie)
- **Required Role:** Any authenticated role (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`)
- **Request Body:** None
- **Response Format:** `200 OK` with safe user profile (`id`, `fullName`, `email`, `role`, `isActive`, linked `patientId` or `doctorProfileId`).
- **Validation:** Verifies JWT signature, expiry, `isActive === true`, and `tokenVersion`.
- **Error Responses:** `401` (missing/expired/revoked token).

### 1.5 Change Password
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/auth/change-password`
- **Authentication:** Required (`HttpOnly` JWT Cookie)
- **Required Role:** Any authenticated role
- **Request Body:** `{ "currentPassword": "string", "newPassword": "string" }`
- **Response Format:** `200 OK` (increments `tokenVersion` and re-issues refreshed `HttpOnly` JWT cookie).
- **Validation:** `currentPassword` must match the stored hash; `newPassword` must be 8–128 characters, include a letter and number, and differ from `currentPassword`.
- **Error Responses:** `400` (weak/same password), `401` (wrong current password or unauthenticated).

### 1.6 Forgot Password
- **HTTP Method:** `POST`
- **URL:** `/api/v1/auth/forgot-password`
- **Authentication:** None (Public; rate-limited)
- **Request Body:** `{ "email": "string" }`
- **Response Format:** `202 Accepted` with a generic response that does not disclose whether the email belongs to an account.
- **Delivery:** Requires server-side SMTP configuration. Without it, the API returns `503 SERVICE_UNAVAILABLE` and directs the user to contact an administrator.

### 1.7 Reset Password
- **HTTP Method:** `POST`
- **URL:** `/api/v1/auth/reset-password`
- **Authentication:** None (Public; rate-limited)
- **Request Body:** `{ "token": "single-use email token", "newPassword": "string" }`
- **Validation:** The token is stored as a hash, expires after one hour, and can be used once. The new password must be 8–128 characters and include a letter and number.
- **Response Format:** `200 OK`; password is changed and existing sessions are revoked.
- **Error Responses:** `400` (invalid password shape), `401` (invalid or expired reset token), `429` (rate limit exceeded).

---

## 2. User APIs (`/api/v1/users`)

### 2.1 List Users
- **HTTP Method:** `GET`
- **URL:** `/api/v1/users?role=&isActive=&search=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** None (Query params: `role`, `isActive`, `search`, `page`, `limit`)
- **Response Format:** `200 OK` paginated array of user accounts (`passwordHash` excluded).
- **Validation:** Valid role enum if supplied; `page >= 1`, `1 <= limit <= 100`.
- **Error Responses:** `400`, `401`, `403`.

### 2.2 Create Staff / User Account
- **HTTP Method:** `POST`
- **URL:** `/api/v1/users`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** `{ "fullName": "string", "email": "string", "password": "string", "role": "super_admin|doctor|receptionist|nurse|accountant|patient", "phone?": "string", "doctorProfile?": { "departmentId", "specialization", "licenseNumber", "slotDurationMinutes?" } }`
- **Response Format:** `201 Created` returning created user (plus `doctorProfile` if `role === 'doctor'`).
- **Validation:** Unique email; valid canonical role; `doctorProfile` required when `role === 'doctor'`. Emits `USER_CREATED` audit log.
- **Error Responses:** `400`, `401`, `403`, `409` (duplicate email or licenseNumber).

### 2.3 Get User by ID
- **HTTP Method:** `GET`
- **URL:** `/api/v1/users/:id`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** None (Path param: `:id`)
- **Response Format:** `200 OK` with user metadata (`passwordHash` excluded).
- **Validation:** Valid MongoDB ObjectId.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 2.4 Update Own Safe Profile
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/users/me`
- **Authentication:** Required
- **Required Role:** All authenticated roles
- **Request Body:** `{ "fullName?": "string", "phone?": "string" }`
- **Response Format:** `200 OK` with updated safe user profile.
- **Validation:** Strict allowlist (`fullName`, `phone` only); any `role`, `isActive`, `permissions`, or `tokenVersion` fields are rejected (`400`) or stripped.
- **Error Responses:** `400`, `401`.

### 2.5 Assign / Change User Role
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/users/:id/role`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** `{ "role": "super_admin|doctor|receptionist|nurse|accountant|patient" }`
- **Response Format:** `200 OK` with updated user; increments `tokenVersion`, resets incompatible role permissions (e.g., `canPublishLabResults: false` when leaving `nurse`), and writes `USER_ROLE_CHANGED` audit log.
- **Validation:** Valid ObjectId; valid role enum; cannot demote last active `super_admin`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409` (last active `super_admin`).

### 2.6 Activate / Deactivate User Account
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/users/:id/status`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** `{ "isActive": "boolean" }`
- **Response Format:** `200 OK` with updated user status; increments `tokenVersion` on deactivation and logs `USER_STATUS_CHANGED`.
- **Validation:** Valid ObjectId; `isActive` boolean; cannot deactivate sole remaining active `super_admin`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 2.7 Grant / Revoke User Granular Permissions
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/users/:id/permissions`
- **Authentication:** Required
- **Required Role:** `super_admin` (all other roles rejected with `403 Forbidden`)
- **Request Body:** `{ "canPublishLabResults": "boolean" }`
- **Response Format:** `200 OK` returning updated user (`permissions.canPublishLabResults`); writes `USER_PERMISSION_CHANGED` `AuditLog` with actor, target, and previous/new boolean state.
- **Validation:** Valid ObjectId; `canPublishLabResults` strict boolean; allowed only when target user has `role === 'nurse'` (`400 Bad Request` otherwise); cannot be modified via `/users/me`.
- **Error Responses:** `400`, `401`, `403`, `404`.

---

## 3. Patient APIs (`/api/v1/patients`)

### 3.1 List / Search Patients
- **HTTP Method:** `GET`
- **URL:** `/api/v1/patients?search=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `receptionist`, `doctor`, `nurse`, `accountant` (billing contact fields only), `super_admin` (directory metadata only)
- **Request Body:** None (Query params: `search`, `page`, `limit`)
- **Response Format:** `200 OK` paginated patient list with **role-projected DTOs** (allergies/chronicConditions masked from `receptionist`, `accountant`, `super_admin`).
- **Validation:** Bounded pagination (`limit <= 100`); sanitized search string.
- **Error Responses:** `400`, `401`, `403` (`patient` denied directory search).

### 3.2 Register Patient
- **HTTP Method:** `POST`
- **URL:** `/api/v1/patients`
- **Authentication:** Required
- **Required Role:** `receptionist`, `super_admin`
- **Request Body:** `{ "firstName": "string", "lastName": "string", "dateOfBirth": "ISO Date", "gender": "enum", "phone": "string", "email?": "string", "bloodGroup?": "enum", "address?": {}, "emergencyContact?": {}, "createPortalAccount?": "boolean", "portalPassword?": "string (required if createPortalAccount=true)" }`
- **Response Format:** `201 Created` returning patient with server-generated `mrn` (and `portalUserId` if `createPortalAccount: true` created a linked `patient` User).
- **Validation:** Required demographics; DOB `<= today`; when `createPortalAccount: true`, `email` and strong `portalPassword` are required and `User.role` is hardcoded to `patient`.
- **Error Responses:** `400`, `401`, `403`, `409` (duplicate portal email).

### 3.3 Get / Update Own Patient Profile
- **HTTP Method:** `GET` and `PATCH`
- **URL:** `/api/v1/patients/me`
- **Authentication:** Required
- **Required Role:** `patient`
- **Request Body (`PATCH`):** `{ "phone?": "string", "address?": {}, "emergencyContact?": {} }`
- **Response Format:** `200 OK` returning owning patient record.
- **Validation:** `PATCH` restricts editable fields to contact/emergency info (cannot alter `mrn`, `allergies`, or `chronicConditions`).
- **Error Responses:** `400`, `401`, `403`, `404`.

### 3.4 Get Patient Details
- **HTTP Method:** `GET`
- **URL:** `/api/v1/patients/:id`
- **Authentication:** Required
- **Required Role:** `doctor` (assigned), `nurse` (assigned), `receptionist`, `accountant` (billing contact projection), `patient` (own `patientId` only)
- **Request Body:** None
- **Response Format:** `200 OK` with role-masked patient DTO.
- **Validation:** Valid ObjectId; ownership check for `patient` / assigned check for `doctor` & `nurse`.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 3.5 Update Patient Profile / Clinical Background
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/patients/:id`
- **Authentication:** Required
- **Required Role:** `receptionist` (demographics/contact only), `doctor` & `nurse` (`allergies[]` and `chronicConditions[]` only)
- **Request Body:** Role-scoped demographic fields OR `{ "allergies?": [], "chronicConditions?": [] }`
- **Response Format:** `200 OK` with updated patient DTO.
- **Validation:** Rejects fields outside caller role's authorized field allowlist (`403`).
- **Error Responses:** `400`, `401`, `403`, `404`.

### 3.6 Get Consolidated Patient EMR
- **HTTP Method:** `GET`
- **URL:** `/api/v1/patients/:id/emr`
- **Authentication:** Required
- **Required Role:** `doctor` (assigned), `nurse` (assigned care summary), `patient` (own finalized records only)
- **Request Body:** None
- **Response Format:** `200 OK` aggregating patient clinical header, recent vitals, encounters, prescriptions, and lab orders.
- **Validation:** `Draft` encounters/prescriptions and unpublished labs excluded for `patient`.
- **Error Responses:** `400`, `401`, `403` (`receptionist`, `accountant`, `super_admin` strictly denied), `404`.

---

## 4. Doctor APIs (`/api/v1/doctors`)

### 4.1 List Doctors
- **HTTP Method:** `GET`
- **URL:** `/api/v1/doctors?departmentId=&specialization=&search=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** All authenticated roles (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`)
- **Request Body:** None
- **Response Format:** `200 OK` paginated list of active doctor profiles with department details and consultation service reference.
- **Validation:** Valid `departmentId` ObjectId if supplied.
- **Error Responses:** `400`, `401`.

### 4.2 Get Doctor Profile
- **HTTP Method:** `GET`
- **URL:** `/api/v1/doctors/:id`
- **Authentication:** Required
- **Required Role:** All authenticated roles
- **Request Body:** None
- **Response Format:** `200 OK` returning doctor profile, weekly schedule, and department metadata.
- **Validation:** Valid ObjectId.
- **Error Responses:** `400`, `401`, `404`.

### 4.3 Update Doctor Schedule & Profile
- **HTTP Method:** `PUT`
- **URL:** `/api/v1/doctors/:id/schedule`
- **Authentication:** Required
- **Required Role:** `super_admin`, `doctor` (own profile only)
- **Request Body:** `{ "slotDurationMinutes": "number (10-120)", "weeklySchedule": [{ "dayOfWeek": "0-6", "startTime": "HH:mm", "endTime": "HH:mm", "isAvailable": "boolean" }], "bio?": "string" }`
- **Response Format:** `200 OK` with updated doctor profile.
- **Validation:** `startTime < endTime`; valid `HH:mm` 24-hour format; `doctor` ownership check (`profile.userId === req.user.id`).
- **Error Responses:** `400`, `401`, `403`, `404`.

### 4.4 Get Available Appointment Slots
- **HTTP Method:** `GET`
- **URL:** `/api/v1/doctors/:id/availability?date=YYYY-MM-DD`
- **Authentication:** Required
- **Required Role:** All authenticated roles
- **Request Body:** None (Query param: `date` required)
- **Response Format:** `200 OK` returning `{ "date", "slotDurationMinutes", "availableSlots": [{ "start", "end" }] }` excluding already-booked active slots.
- **Validation:** Valid ObjectId; valid `YYYY-MM-DD` date; cannot query past dates beyond operational limit.
- **Error Responses:** `400`, `401`, `404`.

---

## 5. Department APIs (`/api/v1/departments`)

### 5.1 List Departments
- **HTTP Method:** `GET`
- **URL:** `/api/v1/departments?includeInactive=false`
- **Authentication:** Required
- **Required Role:** All authenticated roles (`includeInactive=true` restricted to `super_admin`)
- **Request Body:** None
- **Response Format:** `200 OK` array of departments.
- **Validation:** Boolean query parse.
- **Error Responses:** `401`, `403` (non-admin requesting inactive filter if blocked).

### 5.2 Create Department
- **HTTP Method:** `POST`
- **URL:** `/api/v1/departments`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** `{ "code": "string (2-15)", "name": "string (2-80)", "description?": "string" }`
- **Response Format:** `201 Created` returning department object.
- **Validation:** Unique uppercase `code` and unique `name`.
- **Error Responses:** `400`, `401`, `403`, `409`.

### 5.3 Update / Archive Department
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/departments/:id`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** `{ "name?": "string", "description?": "string", "isActive?": "boolean" }`
- **Response Format:** `200 OK` with updated department.
- **Validation:** Valid ObjectId; deactivation (`isActive: false`) blocked (`409`) if active doctors remain assigned.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

---

## 6. Appointment APIs (`/api/v1/appointments`)

### 6.1 List Appointments
- **HTTP Method:** `GET`
- **URL:** `/api/v1/appointments?status=&date=&doctorId=&patientId=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `receptionist`, `doctor` (auto-scoped to own `doctorId`), `nurse` (triage/active queue), `patient` (auto-scoped to own `patientId`), `super_admin` (non-PHI summary view)
- **Request Body:** None
- **Response Format:** `200 OK` paginated appointment list with role-projected fields (`reason`/`intakePreScreenSummary` stripped for `super_admin`).
- **Validation:** Valid status enum and date format; server overrides `patientId`/`doctorId` filters for `patient`/`doctor` roles.
- **Error Responses:** `400`, `401`, `403` (`accountant` denied).

### 6.2 Book Appointment
- **HTTP Method:** `POST`
- **URL:** `/api/v1/appointments`
- **Authentication:** Required
- **Required Role:** `receptionist`, `patient`
- **Request Body:** `{ "patientId?": "ObjectId (ignored/derived for patient role)", "doctorId": "ObjectId", "scheduledStart": "ISO Date", "scheduledEnd": "ISO Date", "visitType": "enum", "reason?": "string", "intakePreScreenSummary?": "string" }`
- **Response Format:** `201 Created` returning appointment with generated `appointmentNo` and `status: "Scheduled"`.
- **Validation:** `scheduledStart > now`; `scheduledEnd > scheduledStart`; slot falls within doctor's `weeklySchedule`; partial unique index & overlap check prevents double-booking.
- **Error Responses:** `400`, `401`, `403`, `404` (doctor/patient missing), `409` (slot conflict).

### 6.3 Get Appointment Details
- **HTTP Method:** `GET`
- **URL:** `/api/v1/appointments/:id`
- **Authentication:** Required
- **Required Role:** `receptionist`, `doctor` (own), `nurse`, `patient` (own)
- **Request Body:** None
- **Response Format:** `200 OK` with role-projected appointment DTO.
- **Validation:** Valid ObjectId + ownership check.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 6.4 Reschedule Appointment
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/appointments/:id`
- **Authentication:** Required
- **Required Role:** `receptionist`, `patient` (own)
- **Request Body:** `{ "scheduledStart": "ISO Date", "scheduledEnd": "ISO Date", "reason?": "string" }`
- **Response Format:** `200 OK` returning updated appointment.
- **Validation:** Allowed only when `status === 'Scheduled'`; slot conflict re-validated.
- **Error Responses:** `400`, `401`, `403`, `404`, `409` (slot taken or not `Scheduled`).

### 6.5 Transition Appointment Status
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/appointments/:id/status`
- **Authentication:** Required
- **Required Role:** `receptionist` (`Checked_In`, `Cancelled`, `No_Show`), `nurse` (`In_Triage`, `Ready_For_Doctor`), `doctor` (`Ready_For_Doctor`, `In_Consultation`, `Completed`), `patient` (`Cancelled` own only)
- **Request Body:** `{ "status": "enum", "cancellationReason?": "string" }`
- **Response Format:** `200 OK` returning updated appointment.
- **Validation:** Enforces Appointment Lifecycle state machine (`04-user-journeys-use-cases.md` §8); `cancellationReason` required when cancelling.
- **Error Responses:** `400`, `401`, `403`, `404`, `409` (invalid state transition).

---

## 7. Medical Record APIs (`/api/v1/vitals`, `/api/v1/encounters`, `/api/v1/admissions`, `/api/v1/wards`)

### 7.1 Record Patient Vitals
- **HTTP Method:** `POST`
- **URL:** `/api/v1/vitals`
- **Authentication:** Required
- **Required Role:** `nurse`, `doctor`
- **Request Body:** `{ "patientId": "ObjectId", "appointmentId?": "ObjectId", "admissionId?": "ObjectId", "systolicBp?": "number", "diastolicBp?": "number", "heartRate?": "number", "temperatureC?": "number", "respiratoryRate?": "number", "spo2?": "number", "weightKg?": "number", "heightCm?": "number", "notes?": "string" }`
- **Response Format:** `201 Created` returning saved vitals record.
- **Validation:** At least one vital sign required; physiological bounds (`diastolicBp < systolicBp`); valid linked visit/admission.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 7.2 Get Patient Vitals History
- **HTTP Method:** `GET`
- **URL:** `/api/v1/patients/:patientId/vitals?page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `doctor`, `nurse`, `patient` (own)
- **Request Body:** None
- **Response Format:** `200 OK` paginated vitals sorted descending by `recordedAt`.
- **Validation:** ObjectId validation + ownership check.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 7.3 List Clinical Encounters
- **HTTP Method:** `GET`
- **URL:** `/api/v1/encounters?patientId=&status=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `doctor`, `nurse` (assigned care summary), `patient` (own `Finalized` only)
- **Request Body:** None
- **Response Format:** `200 OK` paginated encounter list.
- **Validation:** Filters `status: 'Finalized'` automatically for `patient`.
- **Error Responses:** `400`, `401`, `403`.

### 7.4 Create Clinical Encounter (Draft)
- **HTTP Method:** `POST`
- **URL:** `/api/v1/encounters`
- **Authentication:** Required
- **Required Role:** `doctor`
- **Request Body:** `{ "patientId": "ObjectId", "appointmentId?": "ObjectId", "admissionId?": "ObjectId", "encounterType": "outpatient|inpatient_round|discharge_summary", "chiefComplaint": "string", "clinicalNotes": "string", "diagnosis?": "string", "careInstructions?": "string" }`
- **Response Format:** `201 Created` returning encounter with `status: "Draft"` and generated `encounterNo`.
- **Validation:** `doctorId` bound to `req.user.id`; patient and appointment/admission must exist.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 7.5 Get / Update Draft Encounter
- **HTTP Method:** `GET` and `PATCH`
- **URL:** `/api/v1/encounters/:id`
- **Authentication:** Required
- **Required Role:** `GET`: `doctor`, `nurse` (care summary), `patient` (own `Finalized`); `PATCH`: authoring `doctor` only
- **Request Body (`PATCH`):** Partial encounter clinical fields.
- **Response Format:** `200 OK` returning encounter.
- **Validation:** `PATCH` blocked (`409`) if `status === 'Finalized'` or `doctorId !== req.user.id` (`403`).
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 7.6 Finalize Encounter
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/encounters/:id/finalize`
- **Authentication:** Required
- **Required Role:** `doctor` (authoring doctor only)
- **Request Body:** None (or `{ "completeAppointment?": true }`)
- **Response Format:** `200 OK` locking encounter (`status: "Finalized"`, `finalizedAt`, `finalizedBy`) and logging `ENCOUNTER_FINALIZED`.
- **Validation:** `diagnosis` required prior to finalization; cannot finalize already finalized encounter (`409`).
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 7.7 Add Clinical Addendum
- **HTTP Method:** `POST`
- **URL:** `/api/v1/encounters/:id/addendums`
- **Authentication:** Required
- **Required Role:** `doctor`
- **Request Body:** `{ "note": "string (required, max 2000)" }`
- **Response Format:** `201 Created` appending immutable addendum with `addedBy` and `addedAt`.
- **Validation:** Encounter must be `Finalized`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 7.8 Ward & Bed Board
- **HTTP Method:** `GET`
- **URL:** `/api/v1/wards/beds?wardType=&status=`
- **Authentication:** Required
- **Required Role:** `super_admin`, `doctor`, `nurse`, `receptionist`
- **Request Body:** None
- **Response Format:** `200 OK` returning wards and bed statuses (`Available`, `Occupied`, `Cleaning`, `Maintenance`).
- **Validation:** Optional enum filters.
- **Error Responses:** `400`, `401`, `403`.

### 7.9 Inpatient Admission Lifecycle Endpoints (`/api/v1/admissions`)
- `POST /api/v1/admissions` (`doctor` — create admission order `Admission_Ordered` with `patientId`, `requestedWardType`, `admittingDiagnosis`, `sourceAppointmentId?`)
- `GET /api/v1/admissions` (`doctor`, `nurse`, `receptionist`, `accountant` billing clearance view with diagnosis masked, `patient` own)
- `PATCH /api/v1/admissions/:id/admit` (`receptionist`, `nurse` — body `{ "bedId" }`, atomically marks bed `Occupied` and admission `Admitted_Bed_Assigned`)
- `PATCH /api/v1/admissions/:id/transfer-bed` (`nurse`, `receptionist` — body `{ "newBedId", "reason" }`, atomically swaps bed and appends `bedHistory[]`)
- `PATCH /api/v1/admissions/:id/discharge-initiate` (`doctor` — body `{ "dischargeSummary" }`, transitions to `Discharge_Initiated`)
- `PATCH /api/v1/admissions/:id/nursing-clear` (`nurse` — marks nursing checklist complete → `Billing_Clearance_Pending`)
- `PATCH /api/v1/admissions/:id/billing-clear` (`accountant` — verifies settled invoice and sets `billingClearedBy`/`At`)
- `PATCH /api/v1/admissions/:id/discharge` (`receptionist`, `nurse` — requires both clearances, sets `Discharged`, releases bed)
- **Validation & Errors:** Enforces Inpatient Admission state machine (`04-user-journeys-use-cases.md` §9); `400`, `401`, `403`, `404`, `409` (bed occupied or clearances missing).

---

## 8. Prescription APIs (`/api/v1/prescriptions`)

### 8.1 List Prescriptions
- **HTTP Method:** `GET`
- **URL:** `/api/v1/prescriptions?patientId=&encounterId=&status=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `doctor`, `nurse` (assigned), `patient` (own `Finalized` only)
- **Request Body:** None
- **Response Format:** `200 OK` paginated prescriptions.
- **Validation:** `patient` automatically scoped to own `patientId` and `status: 'Finalized'`.
- **Error Responses:** `400`, `401`, `403`.

### 8.2 Create Prescription
- **HTTP Method:** `POST`
- **URL:** `/api/v1/prescriptions`
- **Authentication:** Required
- **Required Role:** `doctor`
- **Request Body:** `{ "encounterId": "ObjectId", "medications": [{ "name", "dosage", "frequency", "duration", "route", "instructions?" }], "notes?": "string", "finalize?": "boolean" }`
- **Response Format:** `201 Created` returning prescription with `prescriptionNo`.
- **Validation:** Minimum 1 medication; `encounterId` must exist and belong to patient.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 8.3 Get / Update / Finalize Prescription
- **HTTP Method:** `GET`, `PATCH`, `PATCH .../finalize`
- **URL:** `/api/v1/prescriptions/:id` and `/api/v1/prescriptions/:id/finalize`
- **Authentication:** Required
- **Required Role:** `GET`: `doctor`, `nurse` (assigned), `patient` (own `Finalized`); `PATCH` & `finalize`: authoring `doctor` only
- **Request Body (`PATCH`):** `{ "medications?": [], "notes?": "string" }`
- **Response Format:** `200 OK` returning prescription.
- **Validation:** Mutations blocked (`409`) once `Finalized`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

---

## 9. Laboratory APIs (`/api/v1/labs`)

### 9.1 List Lab Orders
- **HTTP Method:** `GET`
- **URL:** `/api/v1/labs?patientId=&status=&priority=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `doctor`, `nurse`, `patient` (own `Published` only)
- **Request Body:** None
- **Response Format:** `200 OK` paginated lab orders.
- **Validation:** `patient` scoped to `patientId` and `status: 'Published'`.
- **Error Responses:** `400`, `401`, `403`.

### 9.2 Create Lab Order
- **HTTP Method:** `POST`
- **URL:** `/api/v1/labs`
- **Authentication:** Required
- **Required Role:** `doctor`
- **Request Body:** `{ "patientId": "ObjectId", "encounterId?": "ObjectId", "admissionId?": "ObjectId", "serviceId": "ObjectId", "priority": "Routine|Urgent|STAT", "clinicalIndication?": "string" }`
- **Response Format:** `201 Created` returning lab order with `orderNo` and `testName` snapshot from `ServiceCatalog`.
- **Validation:** `serviceId` must be an active `laboratory` catalog item.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 9.3 Get Lab Order Detail
- **HTTP Method:** `GET`
- **URL:** `/api/v1/labs/:id`
- **Authentication:** Required
- **Required Role:** `doctor`, `nurse`, `patient` (own `Published` only)
- **Request Body:** None
- **Response Format:** `200 OK` returning lab order and structured `results[]`.
- **Validation:** ObjectId + role/ownership check.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 9.4 Update Lab Sample / Processing Status
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/labs/:id/status`
- **Authentication:** Required
- **Required Role:** `nurse` (`Sample_Collected`, `In_Progress`), `doctor` (`In_Progress`, `Cancelled`)
- **Request Body:** `{ "status": "Sample_Collected|In_Progress|Cancelled" }`
- **Response Format:** `200 OK` returning updated lab order.
- **Validation:** Valid state transitions; `Cancelled` allowed only before `Published`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 9.5 Enter & Publish Lab Results
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/labs/:id/results`
- **Authentication:** Required
- **Required Role:** `doctor`, `nurse` (`req.user.permissions?.canPublishLabResults === true`, default `false`)
- **Request Body:** `{ "results": [{ "parameter", "value", "unit?", "referenceRange?", "flag": "Normal|High|Low|Critical" }], "interpretation?": "string", "publish": "boolean" }`
- **Response Format:** `200 OK` returning updated/published lab order (`publishedBy`, `publishedAt`). Emits mandatory `LAB_RESULT_PUBLISHED` audit log when `publish: true`.
- **Validation:** At least 1 result parameter or attachment when publishing; immutable once `Published` (`409`); any `nurse` with `canPublishLabResults !== true` is rejected on backend with `403 Forbidden`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 9.6 Upload Lab Report PDF / Image Attachment
- **HTTP Method:** `POST`
- **URL:** `/api/v1/labs/:id/attachments`
- **Authentication:** Required
- **Required Role:** `doctor`, `nurse` (`req.user.permissions?.canPublishLabResults === true`, default `false`)
- **Request Body:** `multipart/form-data` (`file`: PDF, PNG, or JPEG, max `5 MB`)
- **Response Format:** `201 Created` returning `StoredFile` metadata and updated `LabOrder.attachmentFileIds[]`.
- **Validation:** MIME + magic-byte check (`application/pdf`, `image/png`, `image/jpeg`), `<= 5 MB`, blocked if lab order is `Cancelled` (`409`).
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 9.7 Download Lab Attachment Proxy (`/api/v1/files/:fileId`)
- **HTTP Method:** `GET`
- **URL:** `/api/v1/files/:fileId`
- **Authentication:** Required
- **Required Role:** `doctor`, `nurse`, `patient` (own `Published` lab order only)
- **Request Body:** None
- **Response Format:** `200 OK` binary file stream with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **Validation:** ObjectId + parent `LabOrder` ownership check; emits `FILE_DOWNLOADED` audit log.
- **Error Responses:** `400`, `401`, `403`, `404`.

---

## 10. Pharmacy APIs (`/api/v1/pharmacy`) *(Confirmed 6-Role Mapping)*

> **Role Mapping:** Operated strictly within the 6 canonical roles (`super_admin` catalog management, `accountant` unit pricing, `nurse` stock adjustments & dispensing, `doctor` read & dispensing).

### 10.1 List Medications & Stock
- **HTTP Method:** `GET`
- **URL:** `/api/v1/pharmacy/medications?search=&lowStockOnly=false&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `super_admin`, `doctor`, `nurse`, `accountant`
- **Request Body:** None
- **Response Format:** `200 OK` paginated `Medication` catalog with `sku`, `name`, `genericName`, `form`, `strength`, `stockQuantity`, `reorderLevel`, `unitPrice: { amountMinor, currencyCode }`.
- **Validation:** Pagination bounds.
- **Error Responses:** `400`, `401`, `403`.

### 10.2 Add / Update Medication Catalog Item
- **HTTP Method:** `POST` (`/api/v1/pharmacy/medications`) and `PATCH` (`/api/v1/pharmacy/medications/:id`)
- **Authentication:** Required
- **Required Role:** `super_admin` (all catalog fields), `accountant` (`unitPrice` only)
- **Request Body:** `{ "sku": "string", "name": "string", "genericName?": "string", "form": "Tablet|Capsule|Syrup|Injection|Ointment|Drops|Other", "strength": "string", "stockQuantity": "integer >= 0", "reorderLevel": "integer >= 0", "unitPrice": { "amountMinor": "integer >= 0", "currencyCode": "3-letter ISO" }, "isActive?": "boolean" }`
- **Response Format:** `201 Created` / `200 OK` returning `Medication` record.
- **Validation:** Unique `sku`; non-negative integers for `stockQuantity` and `unitPrice.amountMinor` (`Number.isInteger`; floats rejected with `400`); `unitPrice.currencyCode` matches `HospitalSettings.currencyCode`; `accountant` restricted to `unitPrice` updates (`403` on other fields).
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 10.3 Adjust Medication Stock
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/pharmacy/medications/:id/stock`
- **Authentication:** Required
- **Required Role:** `super_admin`, `nurse`
- **Request Body:** `{ "delta": "integer (positive or negative)", "reason": "string" }`
- **Response Format:** `200 OK` returning updated `stockQuantity` and audit entry.
- **Validation:** Resulting `stockQuantity` must remain `>= 0`; mandatory reason logged.
- **Error Responses:** `400`, `401`, `403`, `404`, `409` (insufficient stock).

### 10.4 Pharmacy Dispense Queue
- **HTTP Method:** `GET`
- **URL:** `/api/v1/pharmacy/dispense-queue?dispenseStatus=Pending&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `nurse`, `doctor`
- **Request Body:** None
- **Response Format:** `200 OK` paginated finalized prescriptions awaiting dispensing.
- **Validation:** Valid fulfillment filter (`Pending`, `Partially_Dispensed`, `Dispensed`).
- **Error Responses:** `400`, `401`, `403`.

### 10.5 Dispense Prescription Medications
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/pharmacy/prescriptions/:id/dispense`
- **Authentication:** Required
- **Required Role:** `nurse`, `doctor`
- **Request Body:** `{ "items": [{ "medicationId": "ObjectId", "quantityDispensed": "integer >= 1" }], "notes?": "string" }`
- **Response Format:** `200 OK` updating `dispenseStatus` (`Dispensed` / `Partially_Dispensed`), `dispensedBy`, `dispensedAt`, and atomically decrementing `Medication.stockQuantity`.
- **Validation:** Prescription must be `Finalized`; atomic stock check `stockQuantity >= quantityDispensed`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

---

## 11. Billing & Payment APIs (`/api/v1/services`, `/api/v1/invoices`)

> **Integer Minor-Unit Money Contract:** All billing endpoints reject floating-point money inputs (`400 Bad Request`). Monetary payloads and responses carry integer minor units (`amountMinor` / `*Minor`) plus `currencyCode` and `minorUnitDigits` from `HospitalSettings`.

### 11.1 Service Fee Catalog Endpoints
- `GET /api/v1/services?category=&isActive=true` — **Auth:** Required | **Roles:** `super_admin`, `accountant`, `receptionist`, `doctor`, `nurse` | **Returns:** Standard billable codes and `unitPrice: { amountMinor, currencyCode }`.
- `POST /api/v1/services` — **Auth:** Required | **Roles:** `super_admin`, `accountant` | **Body:** `{ "code", "name", "category", "unitPrice": { "amountMinor": "integer >= 0", "currencyCode": "USD|..." }, "taxRatePercent?" }` | **Returns:** `201 Created`.

### 11.2 List Invoices
- **HTTP Method:** `GET`
- **URL:** `/api/v1/invoices?patientId=&status=&from=&to=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `accountant`, `receptionist`, `patient` (own only)
- **Request Body:** None
- **Response Format:** `200 OK` paginated invoices (`currencyCode`, `minorUnitDigits`, `subtotalMinor`, `discountAmountMinor`, `taxTotalMinor`, `totalAmountMinor`, `amountPaidMinor`, `balanceDueMinor`; non-PHI descriptions only; `Draft` hidden from `patient`).
- **Validation:** `patient` automatically scoped to own `patientId`; valid date/status filters.
- **Error Responses:** `400`, `401`, `403` (`doctor`, `nurse` denied).

### 11.3 Generate Invoice
- **HTTP Method:** `POST`
- **URL:** `/api/v1/invoices`
- **Authentication:** Required
- **Required Role:** `receptionist` (creates `Issued_Unpaid` directly), `accountant` (`Draft` or `Issued_Unpaid`)
- **Request Body:** `{ "patientId": "ObjectId", "appointmentId?": "ObjectId", "admissionId?": "ObjectId", "items": [{ "serviceId": "ObjectId", "quantity": "integer >= 1" }], "discountAmountMinor?": "integer >= 0 (accountant only)", "asDraft?": "boolean (accountant only)" }`
- **Response Format:** `201 Created` returning server-calculated invoice (`invoiceNo`, `currencyCode`, `minorUnitDigits`, `subtotalMinor`, `discountAmountMinor`, `taxTotalMinor`, `totalAmountMinor`, `amountPaidMinor`, `balanceDueMinor`, `status`).
- **Validation:** All prices fetched from `ServiceCatalog` (never trusted from client); integer minor-unit arithmetic prevents floating-point errors; `discountAmountMinor` rejected for `receptionist` (`403`).
- **Error Responses:** `400`, `401`, `403`, `404`.

### 11.4 Get Invoice & Payment History
- **HTTP Method:** `GET`
- **URL:** `/api/v1/invoices/:id`
- **Authentication:** Required
- **Required Role:** `accountant`, `receptionist`, `patient` (own, non-`Draft`)
- **Request Body:** None
- **Response Format:** `200 OK` returning invoice details + associated `PaymentTransaction` list (`amountMinor`, `currencyCode`).
- **Validation:** ObjectId + ownership check.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 11.5 Update Draft / Apply Discount / Issue Invoice
- **HTTP Method:** `PATCH` (`/api/v1/invoices/:id` and `/api/v1/invoices/:id/issue`)
- **Authentication:** Required
- **Required Role:** `accountant`
- **Request Body:** `{ "items?": [{ "serviceId", "quantity" }], "discountAmountMinor?": "integer >= 0" }` (none for `/issue`)
- **Response Format:** `200 OK` returning recalculated integer minor-unit invoice.
- **Validation:** Editable only while `status === 'Draft'`; `Number.isInteger(discountAmountMinor)` and `0 <= discountAmountMinor <= subtotalMinor`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 11.6 Record Simulated Payment
- **HTTP Method:** `POST`
- **URL:** `/api/v1/invoices/:id/payments`
- **Authentication:** Required
- **Required Role:** `receptionist`, `accountant`
- **Request Body:** `{ "amountMinor": "integer > 0", "currencyCode": "3-letter ISO matching Invoice", "method": "Cash|Card_Sim|Insurance_Sim", "notes?": "string" }`
- **Response Format:** `201 Created` returning created `PaymentTransaction` (`amountMinor`, `currencyCode`) and updated `Invoice` (`amountPaidMinor`, `balanceDueMinor`, `Partially_Paid` or `Paid`).
- **Validation:** Invoice must be `Issued_Unpaid` or `Partially_Paid`; `Number.isInteger(amountMinor)`, `0 < amountMinor <= balanceDueMinor`, and `currencyCode === invoice.currencyCode`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 11.7 Void Invoice / Issue Simulated Refund
- **HTTP Method:** `PATCH` (`/api/v1/invoices/:id/void`) and `POST` (`/api/v1/invoices/:id/refund`)
- **Authentication:** Required
- **Required Role:** `accountant`
- **Request Body:** `{ "reason": "string (required, min 5 chars)", "amountMinor?": "integer > 0 (for refund)", "currencyCode?": "3-letter ISO (for refund)" }`
- **Response Format:** `200 OK` transitioning invoice to `Void` or `Refunded` + immutable `AuditLog` & `PaymentTransaction` (`amountMinor`, `currencyCode` for refund).
- **Validation:** `Void` allowed only when `amountPaidMinor === 0`; `Refund` allowed only when `amountPaidMinor > 0` with `0 < amountMinor <= amountPaidMinor`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 11.8 Configurable Hospital Settings (`/api/v1/settings`)
- `GET /api/v1/settings` — **Auth:** Required | **Roles:** All authenticated (`super_admin`, `accountant`, `receptionist`, `doctor`, `nurse`, `patient` read safe currency/ops defaults) | **Returns:** `currencyCode`, `currencySymbol`, `minorUnitDigits` (`0|2|3`), `defaultTaxRatePercent`, `requireBedCleaning`, `allowPartialPaymentDischarge`.
- `PATCH /api/v1/settings` — **Auth:** Required | **Roles:** `super_admin` (all settings), `accountant` (`currencyCode`, `currencySymbol`, `minorUnitDigits`, `defaultTaxRatePercent`, `allowPartialPaymentDischarge` only) | **Validation:** Valid 3-letter ISO `currencyCode`, matching `minorUnitDigits` (`0|2|3`), `0 <= defaultTaxRatePercent <= 100`; emits `SETTINGS_UPDATED` audit log.

---

## 12. AI APIs (`/api/v1/ai` — Google Gemini Gateway)

> **Security & Safety Rules:** All `/api/v1/ai/*` endpoints use server-side `GEMINI_API_KEY` + `GEMINI_MODEL` (default `gemini-3.5-flash-lite`), enforce per-user rate limits (`20` req / `15` min; `200` in test -> `429`), apply an `18s` timeout with zero automatic retries (mapping missing key, timeout, upstream quota/429, or malformed model output to `503`), verify resource ownership before calling Gemini, strip direct PII (`name`, `MRN`, `phone`, `email`, `DOB`, `address`), record non-PHI `AUDIT_DOMAINS.AI` events, and return a mandatory disclaimer. Clinical AI outputs explicitly require doctor review.

### 12.1 Medical Report Summarizer
- **HTTP Method:** `POST`
- **URL:** `/api/v1/ai/report-summary`
- **Authentication:** Required
- **Required Role:** `doctor`
- **Request Body:** `{ "labOrderId": "ObjectId" }`
- **Response Format:** `200 OK` `{ "success": true, "data": { "summary": "string", "flaggedParameters": [], "requiresDoctorReview": true, "disclaimer": "Assistive summary only. Requires licensed doctor review." } }`.
- **Validation:** `LabOrder` must belong to an assigned patient and contain structured results; direct PII stripped.
- **Error Responses:** `400`, `401`, `403`, `404`, `429`, `503`.

### 12.2 Doctor Notes Summarizer
- **HTTP Method:** `POST`
- **URL:** `/api/v1/ai/notes-summary`
- **Authentication:** Required
- **Required Role:** `doctor`
- **Request Body:** `{ "patientId": "ObjectId", "encounterLimit?": "integer (1-10, default 5)" }`
- **Response Format:** `200 OK` `{ "success": true, "data": { "summary": "string", "keyHighlights": [], "requiresDoctorReview": true, "disclaimer": "Assistive summary only. Requires doctor review." } }`.
- **Validation:** Doctor must have care relationship with `patientId`; direct PII stripped before Gemini prompt.
- **Error Responses:** `400`, `401`, `403`, `404`, `429`, `503`.

### 12.3 Prescription Explanation
- **HTTP Method:** `POST`
- **URL:** `/api/v1/ai/prescription-explanation`
- **Authentication:** Required
- **Required Role:** `patient` (own `Finalized` prescription), `doctor`
- **Request Body:** `{ "prescriptionId": "ObjectId" }`
- **Response Format:** `200 OK` `{ "success": true, "data": { "explanation": "string", "medicationBreakdown": [], "questionsForDoctor": [], "disclaimer": "For informational purposes only; follow your doctor's instructions." } }`.
- **Validation:** Prescription must be `Finalized`; strict `patientId` ownership check for `patient`.
- **Error Responses:** `400`, `401`, `403`, `404`, `429`, `503`.

### 12.4 AI Appointment Assistant
- **HTTP Method:** `POST`
- **URL:** `/api/v1/ai/appointment-assistant`
- **Authentication:** Required
- **Required Role:** `patient`, `receptionist`
- **Request Body:** `{ "symptoms": "string (10-1000 chars)", "preferredDate?": "YYYY-MM-DD", "severity?": "mild|moderate|severe" }`
- **Response Format:** `200 OK` `{ "success": true, "data": { "structuredReason": "string", "suggestedDepartments": [], "recommendedQuestions": [], "disclaimer": "Not a medical diagnosis. Booking assistance only." } }`.
- **Validation:** Sanitized bounded text; active departments fetched server-side for non-diagnostic matching.
- **Error Responses:** `400`, `401`, `403`, `429`, `503`.

### 12.5 AI Hospital Analytics *(Aggregated Non-Identifiable Data Only)*
- **HTTP Method:** `POST`
- **URL:** `/api/v1/ai/hospital-analytics`
- **Authentication:** Required
- **Required Role:** `super_admin`, `accountant`
- **Request Body:** `{ "from": "YYYY-MM-DD", "to": "YYYY-MM-DD", "focus?": "operations|finance|combined" }`
- **Response Format:** `200 OK` `{ "success": true, "data": { "insights": "string", "trends": [], "recommendations": [], "dataScope": "aggregated_non_identifiable", "disclaimer": "Generated strictly from anonymized facility aggregates." } }`.
- **Validation:** Valid date range (`from <= to`); server computes anonymous numerical counts/revenue aggregates (zero patient names, MRNs, or clinical PHI) prior to calling Gemini; `accountant` queries `finance` aggregates only.
- **Error Responses:** `400`, `401`, `403`, `429`, `503`.

---

## 13. Reports APIs (`/api/v1/reports`)

### 13.1 Admin Operational Overview
- **HTTP Method:** `GET`
- **URL:** `/api/v1/reports/admin-overview`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** None
- **Response Format:** `200 OK` returning non-PHI aggregate counts (active staff by role, total patients, today's appointments by status in `Asia/Dhaka (+06:00)`, bed occupancy %, aggregate billed/collected/outstanding totals in `HospitalSettings` integer minor units).
- **Validation:** None.
- **Error Responses:** `401`, `403`.

### 13.2 Financial Summary Report
- **HTTP Method:** `GET`
- **URL:** `/api/v1/reports/financial?from=YYYY-MM-DD&to=YYYY-MM-DD`
- **Authentication:** Required
- **Required Role:** `accountant`, `super_admin` (high-level totals only)
- **Request Body:** None
- **Response Format:** `200 OK` returning integer minor-unit `summary` (`billedMinor`, `collectedMinor`, `refundedMinor`, `netCollectedMinor`, `outstandingMinor`, `voidCount`, `voidedMinor`, `refundCount`; excluding `Draft`/`Void` from billed totals and computing collections/refunds from `PaymentTransaction`) for both roles, plus `byCategory` and `byPaymentMethod` breakdowns for `accountant` only (zero clinical PHI).
- **Validation:** Valid `YYYY-MM-DD` date range (`from <= to`, `Asia/Dhaka` boundaries).
- **Error Responses:** `400`, `401`, `403`.

### 13.3 Appointment Utilization Report
- **HTTP Method:** `GET`
- **URL:** `/api/v1/reports/appointments?from=YYYY-MM-DD&to=YYYY-MM-DD&departmentId=`
- **Authentication:** Required
- **Required Role:** `super_admin`, `receptionist`, `doctor` (own stats only)
- **Request Body:** None
- **Response Format:** `200 OK` returning appointment counts by status (`Completed`, `Cancelled`, `No_Show`, etc.), department breakdown, daily trend (`Asia/Dhaka`), and `avgTurnaroundMinutes` (mean minutes from `scheduledStart` to `statusUpdatedAt` for `Completed` appointments, or `null` when none).
- **Validation:** Valid dates and optional ObjectId; `doctor` auto-scoped to own `doctorId`.
- **Error Responses:** `400`, `401`, `403`.

### 13.4 Security & Audit Logs Report
- **HTTP Method:** `GET`
- **URL:** `/api/v1/reports/audit-logs?domain=&action=&outcome=&from=&to=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `super_admin` (all domains), `accountant` (`domain=billing` forced server-side)
- **Request Body:** None
- **Response Format:** `200 OK` paginated immutable `AuditLog` entries (non-PHI metadata only).
- **Validation:** Valid domain/outcome enums and pagination bounds.
- **Error Responses:** `400`, `401`, `403`.

---

## Assumptions

1. **Versioned Base Path (`/api/v1`):** Adopted `/api/v1` as the canonical REST prefix across all implemented and planned endpoints.
2. **Confirmed 6-Role Scope & Nurse Permission Flag:** Pharmacy (`Medication` collection) and Lab (Doctor + Nurse with `User.permissions.canPublishLabResults === true` + PDF/image attachments) operate strictly within the 6 canonical roles.
3. **Integer Minor-Unit Billing:** All monetary API payloads and responses use `amountMinor` / `*Minor` integers paired with `currencyCode` and `minorUnitDigits` from `HospitalSettings`.
4. **Configurable Operational Rules:** `/api/v1/settings` manages currency, minor-unit digits, default tax, bed cleaning transitions, and partial-payment discharge allowance.
5. **OpenAPI Draft Included:** Companion OpenAPI 3.0.3 draft is synchronized at [openapi.yaml](./openapi.yaml).

---

## Remaining Unresolved Questions

None — all REST API specifications are finalized and ready for implementation upon user approval.
