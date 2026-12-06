# MediCare HMS — REST API Specification

**Document ID:** `07-api-documentation.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.0  
**Status:** Draft — Pending Stakeholder Approval  
**Date:** 2026-12-06  
**Prepared By:** Senior Backend API Architect  
**OpenAPI Draft:** [openapi.yaml](./openapi.yaml)  
**References:** [03-roles-permissions.md](./03-roles-permissions.md), [04-user-journeys-use-cases.md](./04-user-journeys-use-cases.md), [05-system-architecture.md](./05-system-architecture.md), [06-database-design.md](./06-database-design.md)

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
- **Request Body:** `{ "fullName": "string", "email": "string", "password": "string", "phone": "string", "dateOfBirth": "ISO Date", "gender": "male|female|other|prefer_not_to_say" }`
- **Response Format:** `201 Created` + sets `HttpOnly` JWT cookie; returns safe user + created `Patient` MRN.
- **Validation:** Password strength (`>= 8 chars`), unique email, valid DOB `<= today`; any client-supplied `role` field is stripped/rejected.
- **Error Responses:** `400` (validation failure), `409` (email already exists), `429` (rate limit exceeded).

### 1.3 Logout
- **HTTP Method:** `POST`
- **URL:** `/api/v1/auth/logout`
- **Authentication:** Required (or idempotent cookie clear)
- **Required Role:** Any authenticated role
- **Request Body:** None
- **Response Format:** `200 OK` + clears `medicare_token` cookie; `{ "success": true, "message": "Logged out successfully" }`.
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
- **Validation:** `currentPassword` must match stored hash; `newPassword >= 8 chars` and must differ from `currentPassword`.
- **Error Responses:** `400` (weak/same password), `401` (wrong current password or unauthenticated).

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
- **Validation:** Strict allowlist (`fullName`, `phone` only); any `role`, `isActive`, or `tokenVersion` fields are rejected (`400`) or stripped.
- **Error Responses:** `400`, `401`.

### 2.5 Assign / Change User Role
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/users/:id/role`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** `{ "role": "super_admin|doctor|receptionist|nurse|accountant|patient" }`
- **Response Format:** `200 OK` with updated user; increments `tokenVersion` and writes `USER_ROLE_CHANGED` audit log.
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
- **Request Body:** `{ "firstName": "string", "lastName": "string", "dateOfBirth": "ISO Date", "gender": "enum", "phone": "string", "email?": "string", "bloodGroup?": "enum", "address?": {}, "emergencyContact?": {}, "createPortalAccount?": "boolean" }`
- **Response Format:** `201 Created` returning patient with server-generated `mrn`.
- **Validation:** Required demographics; DOB `<= today`; unique email if portal account created.
- **Error Responses:** `400`, `401`, `403`, `409`.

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

### 9.5 Enter & Publish Lab Results *(Actor provisional per `UCR-009`)*
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/labs/:id/results`
- **Authentication:** Required
- **Required Role:** `doctor` *(provisional within 6-role model)*
- **Request Body:** `{ "results": [{ "parameter", "value", "unit?", "referenceRange?", "flag": "Normal|High|Low|Critical" }], "interpretation?": "string", "publish": "boolean" }`
- **Response Format:** `200 OK` returning updated/published lab order.
- **Validation:** At least 1 result parameter when publishing; immutable once `Published` (`409`).
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

---

## 10. Pharmacy APIs (`/api/v1/pharmacy`) *(Provisional — Mapped to 6-Role Model)*

> **Scope Note:** Pending confirmation of `UCR-002` and whether a dedicated `Pharmacist` role is added later, pharmacy inventory & dispensing endpoints are mapped to `super_admin`, `doctor`, and `nurse` under least-privilege rules.

### 10.1 List Medications & Stock
- **HTTP Method:** `GET`
- **URL:** `/api/v1/pharmacy/medications?search=&lowStockOnly=false&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `super_admin`, `doctor`, `nurse`, `accountant`
- **Request Body:** None
- **Response Format:** `200 OK` paginated medication catalog with `sku`, `name`, `form`, `strength`, `stockQuantity`, `reorderLevel`, `unitPrice`.
- **Validation:** Pagination bounds.
- **Error Responses:** `400`, `401`, `403`.

### 10.2 Add Medication Catalog Item
- **HTTP Method:** `POST`
- **URL:** `/api/v1/pharmacy/medications`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** `{ "sku": "string", "name": "string", "form": "Tablet|Capsule|Syrup|Injection|Other", "strength": "string", "stockQuantity": "number >= 0", "reorderLevel": "number >= 0", "unitPrice": "number >= 0" }`
- **Response Format:** `201 Created` returning medication record.
- **Validation:** Unique `sku`; non-negative stock and price.
- **Error Responses:** `400`, `401`, `403`, `409`.

### 10.3 Adjust Medication Stock
- **HTTP Method:** `PATCH`
- **URL:** `/api/v1/pharmacy/medications/:id/stock`
- **Authentication:** Required
- **Required Role:** `super_admin`, `nurse`
- **Request Body:** `{ "delta": "integer (positive or negative)", "reason": "string" }`
- **Response Format:** `200 OK` returning updated stock quantity.
- **Validation:** Resulting `stockQuantity` must remain `>= 0`; mandatory reason logged.
- **Error Responses:** `400`, `401`, `403`, `404`, `409` (insufficient stock).

### 10.4 Pharmacy Dispense Queue
- **HTTP Method:** `GET`
- **URL:** `/api/v1/pharmacy/dispense-queue?status=Pending&page=1&limit=20`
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
- **Request Body:** `{ "items": [{ "medicationId?": "ObjectId", "medicationName": "string", "quantityDispensed": "number >= 1" }], "notes?": "string" }`
- **Response Format:** `200 OK` updating fulfillment status (`Dispensed` / `Partially_Dispensed`) and decrementing linked catalog stock atomically.
- **Validation:** Prescription must be `Finalized`; atomic stock check `stockQuantity >= quantityDispensed`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

---

## 11. Billing & Payment APIs (`/api/v1/services`, `/api/v1/invoices`)

### 11.1 Service Fee Catalog Endpoints
- `GET /api/v1/services?category=&isActive=true` — **Auth:** Required | **Roles:** `super_admin`, `accountant`, `receptionist`, `doctor`, `nurse` | **Returns:** Standard billable codes and unit prices.
- `POST /api/v1/services` — **Auth:** Required | **Roles:** `super_admin`, `accountant` | **Body:** `{ "code", "name", "category", "unitPrice", "taxRatePercent?" }` | **Returns:** `201 Created`.

### 11.2 List Invoices
- **HTTP Method:** `GET`
- **URL:** `/api/v1/invoices?patientId=&status=&from=&to=&page=1&limit=20`
- **Authentication:** Required
- **Required Role:** `accountant`, `receptionist`, `patient` (own only)
- **Request Body:** None
- **Response Format:** `200 OK` paginated invoices (non-PHI billing descriptions only; `Draft` hidden from `patient`).
- **Validation:** `patient` automatically scoped to own `patientId`; valid date/status filters.
- **Error Responses:** `400`, `401`, `403` (`doctor`, `nurse` denied).

### 11.3 Generate Invoice
- **HTTP Method:** `POST`
- **URL:** `/api/v1/invoices`
- **Authentication:** Required
- **Required Role:** `receptionist` (creates `Issued_Unpaid` directly), `accountant` (`Draft` or `Issued_Unpaid`)
- **Request Body:** `{ "patientId": "ObjectId", "appointmentId?": "ObjectId", "admissionId?": "ObjectId", "items": [{ "serviceId": "ObjectId", "quantity": "integer >= 1" }], "discountAmount?": "number (accountant only)", "asDraft?": "boolean (accountant only)" }`
- **Response Format:** `201 Created` returning server-calculated invoice (`invoiceNo`, `subtotal`, `taxTotal`, `totalAmount`, `balanceDue`, `status`).
- **Validation:** All prices fetched from `ServiceCatalog` (never trusted from client); `discountAmount` rejected for `receptionist` (`403`).
- **Error Responses:** `400`, `401`, `403`, `404`.

### 11.4 Get Invoice & Payment History
- **HTTP Method:** `GET`
- **URL:** `/api/v1/invoices/:id`
- **Authentication:** Required
- **Required Role:** `accountant`, `receptionist`, `patient` (own, non-`Draft`)
- **Request Body:** None
- **Response Format:** `200 OK` returning invoice details + associated `PaymentTransaction` list.
- **Validation:** ObjectId + ownership check.
- **Error Responses:** `400`, `401`, `403`, `404`.

### 11.5 Update Draft / Apply Discount / Issue Invoice
- **HTTP Method:** `PATCH` (`/api/v1/invoices/:id` and `/api/v1/invoices/:id/issue`)
- **Authentication:** Required
- **Required Role:** `accountant`
- **Request Body:** `{ "items?": [{ "serviceId", "quantity" }], "discountAmount?": "number" }` (none for `/issue`)
- **Response Format:** `200 OK` returning recalculated invoice.
- **Validation:** Editable only while `status === 'Draft'`; `discountAmount <= subtotal`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 11.6 Record Simulated Payment
- **HTTP Method:** `POST`
- **URL:** `/api/v1/invoices/:id/payments`
- **Authentication:** Required
- **Required Role:** `receptionist`, `accountant`
- **Request Body:** `{ "amount": "number > 0", "method": "Cash|Card_Sim|Insurance_Sim", "notes?": "string" }`
- **Response Format:** `201 Created` returning created `PaymentTransaction` and updated `Invoice` (`Partially_Paid` or `Paid`).
- **Validation:** Invoice must be `Issued_Unpaid` or `Partially_Paid`; `0 < amount <= balanceDue`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

### 11.7 Void Invoice / Issue Simulated Refund
- **HTTP Method:** `PATCH` (`/api/v1/invoices/:id/void`) and `POST` (`/api/v1/invoices/:id/refund`)
- **Authentication:** Required
- **Required Role:** `accountant`
- **Request Body:** `{ "reason": "string (required, min 5 chars)", "amount?": "number (for refund)" }`
- **Response Format:** `200 OK` transitioning invoice to `Void` or `Refunded` + immutable `AuditLog` & `PaymentTransaction` (for refund).
- **Validation:** `Void` allowed only when `amountPaid === 0`; `Refund` allowed only when `amountPaid > 0`.
- **Error Responses:** `400`, `401`, `403`, `404`, `409`.

---

## 12. AI APIs (`/api/v1/ai` — Google Gemini Gateway)

> **Security & Safety Rules:** All `/api/v1/ai/*` endpoints use server-side `GEMINI_API_KEY`, enforce per-user rate limits, verify resource ownership before calling Gemini, strip direct PII (`name`, `MRN`, `phone`, `email`, `DOB`, `address`), and return a mandatory non-diagnostic disclaimer.

### 12.1 Clinical Note & EMR Summarization
- **HTTP Method:** `POST`
- **URL:** `/api/v1/ai/clinical-summary`
- **Authentication:** Required
- **Required Role:** `doctor`
- **Request Body:** `{ "patientId": "ObjectId", "encounterLimit?": "integer (1-10, default 5)" }`
- **Response Format:** `200 OK` `{ "success": true, "data": { "summary": "string", "keyHighlights": [], "disclaimer": "Assistive AI summary only..." } }`.
- **Validation:** Doctor must have care relationship with `patientId`; rate-limited; direct PII stripped before Gemini prompt.
- **Error Responses:** `400`, `401`, `403`, `404`, `429`, `503` (Gemini timeout/unavailable fallback).

### 12.2 Plain-Language Lab or Prescription Explanation
- **HTTP Method:** `POST`
- **URL:** `/api/v1/ai/explain-report`
- **Authentication:** Required
- **Required Role:** `patient` (own published/finalized record), `doctor`
- **Request Body:** `{ "resourceType": "lab_order|prescription", "resourceId": "ObjectId" }`
- **Response Format:** `200 OK` `{ "success": true, "data": { "explanation": "string", "questionsForDoctor": [], "disclaimer": "For informational purposes only..." } }`.
- **Validation:** Target record must be `Published` (lab) or `Finalized` (prescription); strict `patientId` ownership check for `patient`.
- **Error Responses:** `400`, `401`, `403`, `404`, `429`, `503`.

### 12.3 Symptom Intake Pre-Screening
- **HTTP Method:** `POST`
- **URL:** `/api/v1/ai/intake-prescreen`
- **Authentication:** Required
- **Required Role:** `patient`, `receptionist`
- **Request Body:** `{ "symptoms": "string (10-1000 chars)", "duration?": "string", "severity?": "mild|moderate|severe", "notes?": "string" }`
- **Response Format:** `200 OK` `{ "success": true, "data": { "structuredIntake": "string", "suggestedDepartment?": "string", "disclaimer": "Not a medical diagnosis..." } }`.
- **Validation:** Sanitized bounded text; prompt rejects personal contact fields and enforces non-diagnostic system instructions.
- **Error Responses:** `400`, `401`, `403`, `429`, `503`.

---

## 13. Reports APIs (`/api/v1/reports`)

### 13.1 Admin Operational Overview
- **HTTP Method:** `GET`
- **URL:** `/api/v1/reports/admin-overview`
- **Authentication:** Required
- **Required Role:** `super_admin`
- **Request Body:** None
- **Response Format:** `200 OK` returning non-PHI aggregate counts (active staff by role, total patients, today's appointments by status, bed occupancy %, aggregate billed/collected totals).
- **Validation:** None.
- **Error Responses:** `401`, `403`.

### 13.2 Financial Summary Report
- **HTTP Method:** `GET`
- **URL:** `/api/v1/reports/financial?from=YYYY-MM-DD&to=YYYY-MM-DD`
- **Authentication:** Required
- **Required Role:** `accountant`, `super_admin` (high-level totals only)
- **Request Body:** None
- **Response Format:** `200 OK` returning revenue by service category, payment method totals, outstanding balances, voids, and refunds (zero clinical PHI).
- **Validation:** Valid date range (`from <= to`).
- **Error Responses:** `400`, `401`, `403`.

### 13.3 Appointment Utilization Report
- **HTTP Method:** `GET`
- **URL:** `/api/v1/reports/appointments?from=YYYY-MM-DD&to=YYYY-MM-DD&departmentId=`
- **Authentication:** Required
- **Required Role:** `super_admin`, `receptionist`, `doctor` (own stats only)
- **Request Body:** None
- **Response Format:** `200 OK` returning appointment counts by status (`Completed`, `Cancelled`, `No_Show`) and average queue wait metrics.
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

1. **Versioned Base Path (`/api/v1`):** Endpoints adopt `/api/v1` as the canonical REST prefix over the `/api` modules sketched in `04` and `05` to enable future non-breaking API evolution.
2. **Pharmacy Endpoints Mapped to Existing 6 Roles:** Because Section 10 explicitly requested Pharmacy APIs while `03-roles-permissions.md` defines 6 roles (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`) without a `pharmacist` role, Pharmacy catalog/dispensing routes are provisionally assigned to `super_admin`, `nurse`, and `doctor`.
3. **Lab Result Publishing Actor:** `PATCH /api/v1/labs/:id/results` is provisionally assigned to `doctor` pending confirmation of `UCR-009`.
4. **OpenAPI Draft Included:** A companion OpenAPI 3.0.3 draft is saved at [openapi.yaml](./openapi.yaml).

---

## Unresolved Questions (For Stakeholder Review)

1. **Pharmacy Role & Scope (`UCR-002` / `03-roles-permissions.md`):** Should Pharmacy APIs (Section 10) be executed by `Nurse`/`Doctor` as currently mapped, or do you want to introduce a 7th `pharmacist` role and add a `medications` collection to `06-database-design.md`?
2. **API Prefix Preference:** Do you prefer `/api/v1/...` or unversioned `/api/...`?
3. **Patient Self-Registration (`UCR-004`):** Should `POST /api/v1/auth/register` be active in v1, or disabled so only `Receptionist`/`Super Admin` create patient accounts?
4. **Lab Result Entry (`UCR-009`):** Confirm whether `Doctor`, `Nurse`, or both can publish lab results via `PATCH /api/v1/labs/:id/results`.
