# MediCare HMS — Implementation Log

**Document ID:** `10-implementation-log.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Last Updated:** 2026-12-06  
**Prepared By:** Senior Full Stack Engineer  
**References:** [03-roles-permissions.md](./03-roles-permissions.md), [05-system-architecture.md](./05-system-architecture.md), [06-database-design.md](./06-database-design.md), [07-api-documentation.md](./07-api-documentation.md), [08-ui-ux-design.md](./08-ui-ux-design.md), [09-development-roadmap.md](./09-development-roadmap.md)

---

## Entry 1 — Foundation, Authentication, HTTP-Only Cookies, RBAC & Protected Routes

**Date:** 2026-12-06  
**Scope Completed:** Core `/client` and `/server` scaffolding, Express + Mongoose setup, environment config, secure registration/login/logout/session/password-change, HTTP-only JWT cookie authentication, 6-role RBAC middleware, protected API & UI routes, centralized error handling, Zod DTO + NoSQL input validation, and automated authentication/RBAC tests.  
**Excluded Per Rule:** Hospital business modules (Patients EMR, Appointments, Vitals, Encounters, Prescriptions, Labs, Pharmacy, Billing, Gemini AI) were intentionally **not** implemented in this stage.

### 1. Created Files Summary

#### Root
- `.gitignore` — Excludes `node_modules/`, `.env`, `dist/`, `server/storage/private/`, and logs.

#### Server (`/server` — Node.js + Express.js + MongoDB/Mongoose, JavaScript ESM)
- `server/package.json` & `server/.env.example`
- `server/src/app.js` — Configures `helmet`, credentialed `cors`, `express.json`, `cookie-parser`, `requestIdMiddleware`, `sanitizeRequest`, `/api/v1/health`, `/api/v1/auth`, `/api/v1/users`, `/api/v1/protected`, `notFoundHandler`, and `errorHandler`.
- `server/src/server.js` — Connects MongoDB via Mongoose and starts HTTP server with graceful `SIGINT`/`SIGTERM` shutdown.
- `server/src/config/env.js` — Fail-fast validation for `MONGO_URI` and `JWT_SECRET` (min 32 chars) outside `NODE_ENV=test`.
- `server/src/config/db.js` — Mongoose `connectDB` and `disconnectDB` helpers.
- `server/src/errors/AppError.js` — Typed HTTP operational errors (`400`, `401`, `403`, `404`, `409`, `429`, `503`).
- `server/src/middlewares/requestId.js` — Attaches unique `X-Request-Id` per request.
- `server/src/middlewares/sanitize.js` — Recursively strips `$` and `.` keys from `body`, `query`, and `params`.
- `server/src/middlewares/validate.js` — Zod request validation middleware returning field-level `400 BAD_REQUEST` details.
- `server/src/middlewares/rateLimiter.js` — Brute-force rate limiter for `/api/v1/auth/login` and `/register`.
- `server/src/middlewares/auth.js` — `requireAuth` (verifies HTTP-only JWT cookie + DB `isActive` + `tokenVersion` + `role`) and `requireRole(...allowedRoles)` (deny-by-default RBAC + audit log on denial).
- `server/src/middlewares/errorHandler.js` — Normalizes `AppError`, Mongoose `ValidationError`/`CastError`, duplicate key (`11000`), and malformed JSON into uniform `{ success: false, error, requestId }`.
- `server/src/models/User.js` — `User` schema with `passwordHash` (`select: false`), 6 canonical roles, `tokenVersion`, `isActive`, and safe DTO transform.
- `server/src/models/AuditLog.js` — Append-only `AuditLog` schema blocking updates/deletes via Mongoose pre-hooks.
- `server/src/services/audit.service.js` — Non-blocking audit event writer.
- `server/src/services/auth.service.js` — Patient-hardcoded `registerPatient`, `loginUser`, `changeUserPassword` (increments `tokenVersion`), and `updateOwnProfile`.
- `server/src/validators/auth.validator.js` — `.strict()` Zod schemas preventing privilege-escalation properties (`role`, `isActive`).
- `server/src/controllers/auth.controller.js` — Auth & `/users/me` handlers issuing/clearing `HttpOnly`, `SameSite=Lax` cookies.
- `server/src/routes/auth.routes.js`, `user.routes.js`, `protected.routes.js` — Auth endpoints, safe `/users/me`, and 6-role RBAC verification endpoints (`/api/v1/protected/*`).
- `server/src/utils/constants.js`, `asyncHandler.js`, `jwt.js`
- `server/src/seeds/seedUsers.js` — Synthetic dev-only dummy user seed script for all 6 roles.
- `server/tests/auth.test.js` — Integration test suite using `node --test`, `supertest`, and `mongodb-memory-server`.

#### Client (`/client` — React.js + Vite JSX + Tailwind CSS + shadcn/ui patterns)
- `client/package.json`, `client/.env.example`, `client/vite.config.js` (`/api` dev proxy), `client/tailwind.config.js`, `client/postcss.config.js`, `client/index.html`
- `client/src/index.css` & `client/src/lib/utils.js`
- `client/src/utils/roles.js` — Canonical 6-role route mapping and role-filtered sidebar items.
- `client/src/components/ui/` — `button.jsx`, `card.jsx`, `input.jsx`, `badge.jsx`
- `client/src/components/layout/AppShell.jsx` — Blue & white healthcare SaaS shell with responsive mobile drawer.
- `client/src/services/apiClient.js` & `authApi.js` — Credentialed `fetch` client (`credentials: 'include'`) and auth API bindings.
- `client/src/context/AuthContext.jsx` — Hydrates session via `GET /api/v1/auth/me` on boot.
- `client/src/routes/ProtectedRoute.jsx` & `RoleRoute.jsx`
- `client/src/pages/` — `LandingPage.jsx`, `LoginPage.jsx`, `RegisterPage.jsx`, `RoleDashboardShellPage.jsx`, `ProfilePage.jsx`, `UnauthorizedPage.jsx`
- `client/src/App.jsx` & `client/src/main.jsx`

---

### 2. Verification Results (Observed After Final Edit)

| Check | Command | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| **Client Production Build** | `npm.cmd run build` (in `/client`) | **Passed** | `vite v6.4.6` built `dist/` cleanly in `3.66s` (1623 modules transformed). |
| **Server Auth & RBAC Tests** | `npm.cmd test` (in `/server`) | **Passed (7/7)** | All 7 integration tests passed against `mongodb-memory-server` in `2.64s` (0 failed, 0 skipped). |
| **JavaScript-Only Check** | File scan for `*.ts`, `*.tsx` in `client/src`, `server/src`, `server/tests` | **Passed (0 TS files)** | Strictly `.js` and `.jsx` source files. |

---

### 3. Local Run Instructions (Before Starting Next Module)
1. Copy `server/.env.example` to `server/.env` and set a local/Atlas `MONGO_URI` and strong `JWT_SECRET` (`>= 32` chars).
2. *(Optional)* Seed synthetic users for all 6 roles: `npm.cmd run seed` inside `/server`.
3. Start server: `npm.cmd run dev` inside `/server` (listens on port `5000`).
4. Start client: `npm.cmd run dev` inside `/client` (listens on port `5173`, proxying `/api` to `localhost:5000`).

---

### 4. Assumptions & Unresolved Questions

#### Assumptions
1. **In-Memory MongoDB for Automated Tests:** Because no local `mongod` service was running on `127.0.0.1:27017`, `mongodb-memory-server` was used to execute real Mongoose + Express HTTP tests without mocking database behavior.
2. **Registration Enabled for `patient` Role (`UCR-004`):** `POST /api/v1/auth/register` was implemented per Task #6 ("Implement secure registration and login") with `role` strictly locked to `patient`.
3. **Protected Foundation Routes:** `/api/v1/protected/*` endpoints and `RoleDashboardShellPage.jsx` provide verifiable role-gated placeholders without prematurely implementing hospital domain modules.

#### Unresolved Questions
1. **Next Approved Implementation Module:** Should the next implementation task cover **Super Admin Staff/Department/DoctorProfile/ServiceCatalog Governance** (`Sprint 1` remaining tasks `DB-004`, `BE-007`–`BE-008`, `FE-007`), or would you like to confirm open scope items (`UCR-002` Inpatient/Pharmacy, `UCR-008` File uploads, `UCR-009` Lab publisher) first?
2. **Self-Registration Policy:** Confirm whether `POST /api/v1/auth/register` should remain enabled alongside staff-created patient profiles in the upcoming Patient module.


---

## Entry 2 — Module 1: User and Staff Management

**Date:** 2026-12-06  
**Scope Completed:** Full CRUD, role governance, status lifecycle, Super Admin UI, RBAC enforcement, loading/error states, and automated integration tests for **Module 1: User and Staff Management**.  
**Module Boundaries Respected:** Hospital Modules 2–12 (Patients, Doctors, Departments, Appointments, Medical Records, Prescriptions, Labs, Pharmacy, Billing, Admissions, Reports, Gemini AI) were **not** started; awaiting approval before proceeding to Module 2 (Patient Management).

### 1. Created & Updated Files

#### Server (`/server`)
- `server/src/utils/pagination.js` — Reusable `escapeRegex`, `parsePagination`, and `buildPaginationMeta` helpers.
- `server/src/validators/user.validator.js` — Strict Zod schemas (`userIdParamSchema`, `listUsersQuerySchema`, `createUserSchema`, `updateUserSchema`, `updateUserRoleSchema`, `updateUserStatusSchema`).
- `server/src/services/user.service.js` — `listUsers` (search, role/isActive filter, pagination), `getUserById`, `createUser`, `updateUser`, `changeUserRole`, and `changeUserStatus` with **Last Super Admin Safeguard** (`409 Conflict`), immediate `tokenVersion` revocation, and `AuditLog` tracking.
- `server/src/controllers/user.controller.js` — REST handlers for `/api/v1/users/*`.
- `server/src/routes/user.routes.js` — Preserves `/me` for all authenticated roles and gates all staff CRUD (`GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/role`, `PATCH /:id/status`, `DELETE /:id` soft-deactivate) strictly behind `requireRole('super_admin')`.
- `server/tests/users.test.js` — Integration tests covering 6-role RBAC denials (`403`), Super Admin CRUD, search/filtering/pagination, `tokenVersion` invalidation on role/status change, and Last Super Admin guard (`409`).

#### Client (`/client`)
- `client/src/services/userApi.js` — API client bindings for `/users` CRUD, role assignment, and status updates.
- `client/src/components/ui/select.jsx` & `dialog.jsx` — Reusable accessible `Select` and `Modal` UI primitives.
- `client/src/utils/roles.js` & `client/src/components/layout/AppShell.jsx` — Updated `super_admin` sidebar navigation linking `Staff & Roles` to `/app/admin/users` with exact `NavLink` matching.
- `client/src/pages/admin/StaffManagementPage.jsx` — Blue-and-white Super Admin Staff & Role Management page with KPI summary cards, search/role/status filters, pagination, desktop table + mobile summary cards, Create/Edit/Change-Role/Activate-Deactivate modals, loading skeletons, and error/retry states.
- `client/src/pages/RoleDashboardShellPage.jsx` & `client/src/App.jsx` — Registered `/app/admin/users` under `RoleRoute` (`super_admin` only) and added dashboard shortcut.

### 2. Verification Results (Observed After Final Edit)

| Check | Command | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| **Client Production Build** | `npm.cmd run build` (in `/client`) | **Passed** | `vite v6.4.6` built `dist/` cleanly in `4.00s` (1627 modules transformed). |
| **Server Full Test Suite** | `npm.cmd test` (in `/server`) | **Passed (10/10)** | Suite 1 (`auth.test.js`: 7/7) + Suite 2 (`users.test.js`: 3/3) passed in `2.49s` (0 failed, 0 skipped). |
| **JavaScript-Only Check** | File scan for `*.ts`, `*.tsx` in `client/src`, `server/src`, `server/tests` | **Passed (0 TS files)** | Strictly `.js` and `.jsx` source files. |

### 3. Assumptions & Unresolved Questions

#### Assumptions
1. **DoctorProfile / Department Linkage Deferred to Modules 3 & 4:** Because Modules 3 (Doctor Management) and 4 (Department Management) are scheduled after Patient Management, `POST /api/v1/users` provisions the `User` account with `role: 'doctor'` now; profile/department assignment will attach cleanly when Modules 3 & 4 are built.
2. **Soft Delete Only (`DELETE /api/v1/users/:id`):** Per `03-roles-permissions.md`, `DELETE` sets `isActive: false` and increments `tokenVersion` rather than physically purging user documents.

#### Unresolved Questions (Before Starting Module 2: Patient Management)
1. **Patient Onboarding (`UCR-004`):** In Module 2, should `POST /api/v1/patients` support an optional `createPortalAccount` flag (to link a `patient` User login when Receptionist registers a patient), while keeping `POST /api/v1/auth/register` active as well?
2. **Approval to Proceed:** Do you approve Module 1 (User and Staff Management) and authorize starting **Module 2: Patient Management**?


---

## Entry 3 — Complete Quality & OWASP ASVS Security Audit Fixes

**Date:** 2026-12-06  
**Scope Completed:** Audited `/client` and `/server` against OWASP ASVS v4.0.3 and QA readiness criteria, fixed 7 verified issues (`trustProxy`, DB-aware `/health`, prod secret/origin checks, JWT malformed `sub` `401` guard, prototype-pollution key stripping, `AUTH_LOGOUT` audit recording, Modal `Escape` accessibility + frontend test suite), added `server/tests/security-db-perf.test.js` and `client/tests/app.test.jsx`, and generated audit/deployment/env/production docs (`11`–`15`).

### Verification Results (Observed After Final Code Edit)
- **Server Tests (`npm.cmd test` in `/server`):** `15/15` passed across `auth.test.js`, `users.test.js`, and `security-db-perf.test.js` (`0` failed, `0` skipped; `/api/v1/auth/me` p95 latency = `7.51 ms`).
- **Client Tests (`npm.cmd test` in `/client`):** `5/5` passed (`vitest run`, `0` warnings).
- **Client Production Build (`npm.cmd run build` in `/client`):** Passed (`1,627` modules in `3.03 s`).
- **Dependency Audit (`npm.cmd audit --omit=dev`):** `/client` = `0` vulnerabilities; `/server` = `1` high advisory (`zod <4.6.6`, `GHSA-mrhx-c7xc-m3w5`, mitigated via `100kb` payload limit and tracked in `12-security-audit.md`).

---

## Entry 4 — Sprint 2: Patient Management (Backend, Frontend, QA & Audit Fixes)

**Date:** 2026-12-06  
**Aligned Specification Version:** v1.2 ([03-roles-permissions.md](./03-roles-permissions.md), [06-database-design.md](./06-database-design.md), [07-api-documentation.md](./07-api-documentation.md), [openapi.yaml](./openapi.yaml), [08-ui-ux-design.md](./08-ui-ux-design.md))  
**Scope Completed:** Implemented Module 2 (**Patient Management**) across `/server` and `/client`, verified all 6 Sprint 2 user stories (`US-201`–`US-206`), performed Sprint 2 backend/frontend QA and audit remediations, and preserved strict separation from unrelated modules.

### 1. Created & Updated Files Summary

#### Server (`/server` — Express.js ESM + Mongoose)
- `server/src/models/Counter.js` *(new)* — Atomic `Counter` schema and race-safe `generateSequenceId('MRN')` generating immutable `MRN-YYYY-NNNN` identifiers.
- `server/src/models/Patient.js` *(new)* — `Patient` schema with unique immutable `mrn`, partial sparse unique `userId`, DOB `<= today` guard, demographic/blood-group enums, embedded `address` / `emergencyContact`, Tier 2 clinical `allergies[]` / `chronicConditions[]`, temporary `assignedClinicianIds[]`, and directory indexes.
- `server/src/validators/patient.validator.js` *(new)* — Strict Zod DTOs (`patientIdParamSchema`, `listPatientsQuerySchema` bounded `limit <= 100`, `createPatientSchema` with conditional `createPortalAccount` email/password, `patchPatientSchema`, `updateSelfPatientSchema`).
- `server/src/services/patient.service.js` *(new)* — Role-masked projections (`projectPatientForRole`), deny-by-default `assertClinicalPatientAccess`, `executeWithOptionalTransaction` (MongoDB multi-document transaction when supported + compensating rollback fallback on standalone servers preventing orphaned `User`/`Patient` docs), cross-domain `403` guards, and non-PHI `AuditLog` events (`PATIENT_CREATED`, `PATIENT_PORTAL_ACCOUNT_CREATED`, `PATIENT_UPDATED`, `PATIENT_CLINICAL_BACKGROUND_UPDATED`, `PATIENT_SELF_PROFILE_UPDATED`, and RBAC/IDOR denials).
- `server/src/controllers/patient.controller.js` & `server/src/routes/patient.routes.js` *(new)* — Protected `/api/v1/patients` router (`GET /`, `POST /`, `GET /me`, `PATCH /me`, `GET /:id`, `PATCH /:id`), matching v1.2 §3.1–3.5 RBAC (restricting `super_admin` to directory summary and intake, excluding `GET/PATCH /:id`).
- `server/src/app.js` & `server/package.json` *(updated)* — Mounted `/api/v1/patients` and added `seed:patients` script.
- `server/src/seeds/seedPatients.js` *(new)* — Idempotent synthetic patient seed (`MRN-2026-0001` Tariq Hasan linked to `patient@medicare.local`, unassigned `MRN-2026-0002` Sara Ali, and `Counter` `$max: { seq: 2 }`).
- `server/tests/patients.test.js` *(new)* — 8 unit/integration test cases covering schema/MRN concurrency, portal transactions + rollback + `409`, role projections, deny-by-default clinical scoping, self-ownership/IDOR, pagination bounds, idempotent seed, and all non-PHI audit events.

#### Client (`/client` — React + Vite JSX)
- `client/src/services/patientApi.js` *(new)* — API wrapper for `/patients` and `/patients/me`.
- `client/src/components/patients/PatientForm.jsx` *(new)* — Validated registration/edit form with conditional `createPortalAccount` fields and inline error handling.
- `client/src/pages/patients/PatientsDirectoryPage.jsx` *(new)* — Patient Management dashboard (KPI summary cards, search by name/MRN/phone, gender/blood-group/status filters, pagination, desktop table + `< 1024px` mobile cards, responsive `sm:grid-cols-2 lg:grid-cols-12` toolbar, `super_admin` directory-summary mode, loading/error/empty/success states, and registration modal).
- `client/src/pages/patients/PatientDetailPage.jsx` & `client/src/pages/patients/MyPatientProfilePage.jsx` *(new)* — Role-projected detail view, `receptionist`-only demographic editor, `doctor`/`nurse`-only `Clinical Background (PHI)` editor with blank-substance validation, and patient `/app/patient/record` self-service contact page (showing `MRN`, `DOB`, `gender`, `bloodGroup`, read-only `allergies` & `chronicConditions`, and unlinked `404` guidance).
- `client/src/App.jsx`, `client/src/utils/roles.js`, & `client/src/pages/RoleDashboardShellPage.jsx` *(updated)* — Protected `RoleRoute` entries (`/app/patients`, `/app/patients/:id`, `/app/patient/record`), dynamic role sidebar links, and Module 2 workspace cards.
- `client/tests/patients.test.jsx` *(new)* — 8 Vitest + React Testing Library integration tests covering directory rendering, search/filters/pagination, `createPortalAccount`, client validation errors, role PHI masking, self-service updates, loading/empty/error states, and responsive mobile cards.

### 2. Completed Sprint 2 User Stories (`US-201` – `US-206`)
- **`US-201`:** Patient registration with validated demographics & atomic `MRN-YYYY-NNNN` generation.
- **`US-202`:** Optional linked Patient Portal provisioning (`createPortalAccount`) with transaction & compensating rollback safety.
- **`US-203`:** Role-scoped directory search, gender/blood-group/status filters, and bounded pagination.
- **`US-204`:** Role-partitioned Patient Profile viewing (`Accountant` billing contact only; `Super Admin` directory summary; `Receptionist` demographics; `Doctor`/`Nurse` assigned PHI) and updates.
- **`US-205`:** Patient self-service `/app/patient/record` (`/api/v1/patients/me`) contact updates with read-only clinical identity.
- **`US-206`:** Responsive desktop/tablet/mobile React UI with loading, error/retry, empty, and success states.

### 3. Verification Results (Observed After Final Code Edit)

| Check | Command | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| **Backend Test Suite** | `npm.cmd test` (in `/server`) | **Passed (23 / 23)** | `auth.test.js`: 7/7, `patients.test.js`: 8/8, `security-db-perf.test.js`: 5/5 (`/auth/me` p95 `8.98ms`), `users.test.js`: 3/3 (`0` failed, `0` skipped). |
| **Frontend Test Suite** | `npm.cmd test` (in `/client`) | **Passed (13 / 13)** | `app.test.jsx`: 5/5, `patients.test.jsx`: 8/8 (`0` failed, `0` skipped). |
| **Client Production Build** | `npm.cmd run build` (in `/client`) | **Passed** | `vite v6.4.6` built `dist/` cleanly in `4.16s` (`1632` modules, `dist/assets/index-BW3Xjv36.js` `390.89 kB`). |
| **JavaScript-Only Check** | File scan for `*.ts`, `*.tsx` in `server/`, `client/` | **Passed (0 TS files)** | Strictly `.js` and `.jsx` files across backend and frontend. |

### 4. Known Technical Debt (`TD-01` – `TD-05`)
- **`TD-01` (`Sprint 1` → `Sprint 8`):** Implement `User.permissions.canPublishLabResults` (`Boolean`, default `false`), `PATCH /api/v1/users/:id/permissions`, and Staff Management UI toggle from `v1.2` prior to Laboratory Management (`Sprint 8`).
- **`TD-02` (`Sprint 2` → `Sprints 4, 5, 11`):** `assertClinicalPatientAccess` uses temporary deny-by-default `assignedClinicianIds` scoping until `Appointment` (`Sprint 5`) and `Admission` (`Sprint 11`) models exist; UI clinician assignment awaits Doctor Management (`Sprint 4`).
- **`TD-03` (`Sprint 2` → `Sprint 6`):** Consolidated `GET /api/v1/patients/:id/emr` awaits `Vitals`, `Encounter`, `Prescription`, and `LabOrder` collections (`Sprints 6–8`).
- **`TD-04` (Replica-Set Native Tx vs Standalone Rollback):** Local `MongoMemoryServer` runs standalone topology, verifying compensating rollback rather than live wiredTiger multi-document transactions (supported structurally via `executeWithOptionalTransaction`).
- **`TD-05` (Live Browser E2E Coverage):** Live browser session + MongoDB inspection verified Scenarios 1–8 (`Super Admin`, `Receptionist` registering `MRN-2026-0003` + portal login, `Patient` login + self-update + `403` directory check, `Doctor` login/logout) prior to user tab takeover at `Nurse` (`MRN-2026-0001`); automated unit/integration suites cover all Nurse & Accountant paths.

---

## Entry 5 — Sprint 3: Department Management (Module 3)
**Date:** 2026-12-06 | **Status:** Complete (Ready for Commit)

### 1. Sprint Goal & Completed User Stories (`US-301` – `US-304`)
Delivered end-to-end **Department Management (Module 3)** in pure JavaScript/JSX (`0` TypeScript files) aligned with `v1.2` specifications:
- **`US-301` — Department Directory & Search:** All six authenticated roles (`super_admin`, `doctor`, `nurse`, `receptionist`, `accountant`, `patient`) can view active departments and search by department name or code; `includeInactive=true` is strictly restricted to `super_admin` (`403` otherwise).
- **`US-302` — Create Department:** `super_admin` can create departments with uppercase-normalized `code` (`2–15` chars), unique `name` (`2–80` chars, case-insensitive uniqueness), and optional `description` (`<= 500` chars), returning `409` on conflicts.
- **`US-303` — Edit Department:** `super_admin` can edit department `name` and `description`; `code` is immutable after creation (`400` if supplied on `PATCH`).
- **`US-304` — Archive & Reactivate Department:** `super_admin` can archive (`isActive: false`) and reactivate (`isActive: true`) departments, guarded against archiving when active doctors are assigned.

### 2. Backend Implementation (`server/`)
- **Database Model:** Created [Department.js](file:///c:/PROJECTS/hospital-management-system/server/src/models/Department.js) (`code` uppercase/trimmed/unique `2–15`, `name` trimmed/unique `2–80`, `description` trimmed `<= 500`, `isActive` boolean default `true`, timestamps, JSON transform exposing `id` and omitting `_id`/`__v`, collection `Department`).
- **Validation:** Created [department.validator.js](file:///c:/PROJECTS/hospital-management-system/server/src/validators/department.validator.js) with Zod schemas for list query (`includeInactive`, `search`, `page`, `limit`), `:id` ObjectId param, `POST` body, and `PATCH` body (explicitly rejecting `code` mutation and empty updates).
- **Service & Archive Guard:** Created [department.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/department.service.js) with list/create/update operations, case-insensitive duplicate name/code checks (`409`), `activeCount`/`inactiveCount` metadata, `AuditLog` persistence (`DEPARTMENT_CREATED`, `DEPARTMENT_UPDATED`, `DEPARTMENT_ARCHIVED`, `DEPARTMENT_REACTIVATED`), and defensive `assertDepartmentCanBeArchived(departmentId)` checking `mongoose.models.DoctorProfile` when registered (`409 DEPARTMENT_HAS_ACTIVE_DOCTORS` if active doctors exist).
- **Controller, Routes & Seed:** Created [department.controller.js](file:///c:/PROJECTS/hospital-management-system/server/src/controllers/department.controller.js), [department.routes.js](file:///c:/PROJECTS/hospital-management-system/server/src/routes/department.routes.js), and [seedDepartments.js](file:///c:/PROJECTS/hospital-management-system/server/src/seeds/seedDepartments.js); mounted `/api/v1/departments` in [app.js](file:///c:/PROJECTS/hospital-management-system/server/src/app.js) and added `"seed:departments"` to [package.json](file:///c:/PROJECTS/hospital-management-system/server/package.json).
- **RBAC Rules:** `GET /api/v1/departments` allows all 6 authenticated roles for active departments (`includeInactive=true` requires `super_admin`); `POST /api/v1/departments` and `PATCH /api/v1/departments/:id` require `super_admin`.

### 3. Frontend Implementation (`client/`)
- **API Service:** Created [departmentApi.js](file:///c:/PROJECTS/hospital-management-system/client/src/services/departmentApi.js) wrapping `apiClient.js` (`getDepartments`, `createDepartment`, `updateDepartment`).
- **Admin UI:** Created [DepartmentManagementPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/admin/DepartmentManagementPage.jsx) with KPI cards (`Total`, `Active`, `Archived`), search by name/code, status filters (`All`, `Active`, `Archived`, `Reset`), Create/Edit modals with inline validation and conflict display, and Archive/Reactivate confirmation flow.
- **Routing & Navigation:** Registered `/app/admin/departments` under `RoleRoute([ROLES.SUPER_ADMIN])` in [App.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/App.jsx), enabled `Departments` sidebar navigation in [roles.js](file:///c:/PROJECTS/hospital-management-system/client/src/utils/roles.js), and added Module 3 quick access on [RoleDashboardShellPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/RoleDashboardShellPage.jsx).

### 4. Verification, Build & Known Limitations
- **Backend Automated Tests (`server`: `npm test`):** **`30/30` passed** across `5` suites (`auth.test.js` `7/7`, `departments.test.js` `7/7`, `patients.test.js` `8/8`, `security-db-perf.test.js` `5/5`, `users.test.js` `3/3`).
- **Frontend Automated Tests (`client`: `npm test`):** **`20/20` passed** across `3` files (`app.test.jsx` `5/5`, `patients.test.jsx` `8/8`, `departments.test.jsx` `7/7`).
- **Live HTTP Integration Verification:** Verified `GET`, `POST`, and `PATCH /api/v1/departments` against `MongoMemoryServer` + Express + `seedDevDepartments` (`4` seeded + `1` created = `5`), confirming `403` for non-`super_admin` on `includeInactive=true`/`POST`, uppercase normalization, `409` duplicate code, `400` immutable `code`, archive/reactivate filtering, and `AuditLog` persistence.
- **Production Build (`client`: `npm run build`):** Passed (`vite v6.4.6`, `1634` modules, `dist/assets/index-36BooKfK.js` `406.90 kB` / `19.69 kB` CSS in `3.52s`).
- **Known Limitations:** `DoctorProfile` is scheduled for Sprint 4, so `assertDepartmentCanBeArchived` is currently verified using an isolated test-only Mongoose model in [departments.test.js](file:///c:/PROJECTS/hospital-management-system/server/tests/departments.test.js) and becomes active automatically once Sprint 4 registers `DoctorProfile`; `TD-01`–`TD-05` remain tracked.

---

## Entry 6 — Sprint 4: Doctor Management (Module 4)
**Date:** 2026-12-07 | **Status:** Complete (Ready for Commit)

### 1. Backend Implementation (`server/`)
- **Database Model (`S4-BE-01`):** Created [DoctorProfile.js](file:///c:/PROJECTS/hospital-management-system/server/src/models/DoctorProfile.js) (`userId` unique ref `User`, `departmentId` ref `Department`, `specialization` `2–100`, `licenseNumber` unique `2–60`, `qualification` `<= 150`, optional `consultationServiceId`, `slotDurationMinutes` `10–120` default `20`, `weeklySchedule` `{ dayOfWeek (0–6), startTime ('HH:mm'), endTime ('HH:mm'), isAvailable }`, `bio` `<= 500`, `isActive` default `true`, timestamps, JSON `id` transform).
- **Zod Validators (`S4-BE-02`):** Created [doctor.validator.js](file:///c:/PROJECTS/hospital-management-system/server/src/validators/doctor.validator.js) covering public/authenticated list queries, `:id` param, `POST`, `PATCH` (strictly rejecting `userId` mutation), and `PUT /:id/schedule` (rejecting duplicate `dayOfWeek`, invalid `HH:mm`, and `startTime >= endTime` when `isAvailable: true`).
- **Service & Privacy (`S4-BE-03`):** Created [doctor.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/doctor.service.js):
  - Validates linked `User` exists, has `role === 'doctor'`, and `isActive === true` on creation and reactivation, plus active `Department` validation.
  - Excludes inactive `DoctorProfile`, inactive `User`, and inactive `Department` from active-only and public listings; restricts `includeInactive=true` to `super_admin` (`403`).
  - Public directory uses `.populate('userId', 'fullName isActive')` and strict `toPublicDoctorDto(doc)` whitelist (`id`, `fullName`, `department`, `specialization`, `qualification`, `bio`, `slotDurationMinutes`, `weeklySchedule`), never exposing `email`, `phone`, `passwordHash`, `tokenVersion`, `lastLoginAt`, `createdBy`, `role`, `User._id`, or `licenseNumber`.
  - Enforces doctor schedule ownership (`super_admin` or `profile.userId === req.user.id`, `403` otherwise) and records `AuditLog` events (`DOCTOR_CREATED`, `DOCTOR_UPDATED`, `DOCTOR_ACTIVATED`, `DOCTOR_DEACTIVATED`, `DOCTOR_SCHEDULE_UPDATED`, `AUTH_RBAC_DENIED`).
- **Controller, Routes & App Mount (`S4-BE-04`):** Created [doctor.controller.js](file:///c:/PROJECTS/hospital-management-system/server/src/controllers/doctor.controller.js) and [doctor.routes.js](file:///c:/PROJECTS/hospital-management-system/server/src/routes/doctor.routes.js), registering `GET /public` before `requireAuth`, and mounted `/api/v1/doctors` in [app.js](file:///c:/PROJECTS/hospital-management-system/server/src/app.js):
  - `GET /api/v1/doctors/public` (unauthenticated), `GET /api/v1/doctors` & `GET /api/v1/doctors/:id` (all 6 authenticated roles; `includeInactive=true` restricted to `super_admin`), `POST /api/v1/doctors` & `PATCH /api/v1/doctors/:id` (`super_admin` only), `PUT /api/v1/doctors/:id/schedule` (`super_admin` or owning `doctor`).
- **Idempotent Seed (`S4-BE-05`):** Created [seedDoctors.js](file:///c:/PROJECTS/hospital-management-system/server/src/seeds/seedDoctors.js) and added `"seed:doctors"` in [package.json](file:///c:/PROJECTS/hospital-management-system/server/package.json). Requires execution order `npm run seed` → `npm run seed:departments` → `npm run seed:doctors`; never creates or modifies `User` records.

### 2. Backend Verification
- **Backend Automated Tests (`server`: `npm test`):** **`36/36` passed** across `6` suites (`0` failed, `0` skipped), including **`6/6` passed** in [doctors.test.js](file:///c:/PROJECTS/hospital-management-system/server/tests/doctors.test.js) and updated Sprint 3 archive-guard integration in [departments.test.js](file:///c:/PROJECTS/hospital-management-system/server/tests/departments.test.js).
- **TypeScript Check:** `0` `.ts`/`.tsx` files.

### 3. Frontend Implementation (`client/` — Stage 04)
- **Doctor API Service (`S4-FE-01`):** Created [doctorApi.js](file:///c:/PROJECTS/hospital-management-system/client/src/services/doctorApi.js) wrapping `apiClient.js` (`getPublicDoctors`, `getDoctors`, `getDoctorById`, `createDoctor`, `updateDoctor`, `updateDoctorSchedule`).
- **Admin Doctor Management (`S4-FE-02`):** Created [DoctorManagementPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/admin/DoctorManagementPage.jsx) (`/app/admin/doctors`, `super_admin` only) with 4 KPI cards (`Total Doctors`, `Active Doctors`, `Inactive Doctors`, `Department Coverage`), search, department/status filters, pagination, Create Doctor modal (linking existing active `doctor` `User` + active `Department` + initial weekly schedule), Edit Doctor modal (without `userId` mutation), Weekly Schedule Editor modal, and Activate/Deactivate confirmation flow.
- **Public Doctor Directory (`S4-FE-03`):** Created [DoctorDirectoryPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/public/DoctorDirectoryPage.jsx) (`/doctors`, unauthenticated) with search, department filter, weekly availability summary, loading/empty/error states, and strict privacy (no `licenseNumber`, `email`, `phone`, or internal `userId`), plus a `"Browse Doctors"` link on [LandingPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/LandingPage.jsx).
- **Routing & Navigation (`S4-FE-04`):** Registered `/doctors` and `/app/admin/doctors` in [App.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/App.jsx), enabled `Doctors` sidebar item in [roles.js](file:///c:/PROJECTS/hospital-management-system/client/src/utils/roles.js), and added Module 4 card on [RoleDashboardShellPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/RoleDashboardShellPage.jsx).

### 4. Frontend Verification, Live Integration & Build
- **Frontend Automated Tests (`client`: `npm test`):** **`24/24` passed** across `4` files (`0` failed, `0` skipped), including **`4/4` passed** in [doctors.test.jsx](file:///c:/PROJECTS/hospital-management-system/client/tests/doctors.test.jsx) (`0` `console.error` calls).
- **Live Integration Verification (Stage 06):** Verified seed order (`seedUsers` → `seedDepartments` → `seedDoctors` idempotency), `GET /api/v1/health` (`database: 'connected'`), unauthenticated `/doctors` public directory privacy, `super_admin` CRUD/schedule/activate-deactivate workflows on `/app/admin/doctors`, non-admin RBAC (`403` API & `/unauthorized` browser redirect), and Sprint 3 `Department` archive guard (`409` while active `DoctorProfile` assigned), with `0` browser console errors.
- **UI Bug Fix:** Removed a duplicate `Module 4: Doctor Management` card in [RoleDashboardShellPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/RoleDashboardShellPage.jsx) so `super_admin` renders each module card exactly once.
- **Production Build (`client`: `npm run build`):** Passed (`vite v6.4.6`, `1637` modules, `dist/assets/index-BMW6vQ_X.js` `437.17 kB` / `20.44 kB` CSS in `3.70s`).

---

## Entry 7 — Sprint 5: Appointment Management (Module 5)
**Date:** 2026-12-07 | **Status:** Complete (Ready for Commit)

### 1. Backend Implementation (`server/`)
- **Environment & Timezone Utility:** Added `FACILITY_TIMEZONE` (default `Asia/Dhaka`) in [env.js](file:///c:/PROJECTS/hospital-management-system/server/src/config/env.js) and created [timezone.js](file:///c:/PROJECTS/hospital-management-system/server/src/utils/timezone.js) using built-in `Intl.DateTimeFormat` (no new dependencies) to convert `weeklySchedule` `HH:mm` facility local times to UTC `Date` bounds and validate strict `YYYY-MM-DD` dates.
- **Database Model & Indexes:** Created [Appointment.js](file:///c:/PROJECTS/hospital-management-system/server/src/models/Appointment.js) with `appointmentNo` (`APT-YYYY-NNNN` via `Counter`), `patientId` (`Patient`), `doctorId` (`User`), `departmentId` (`Department`), `scheduledStart`/`scheduledEnd`, `visitType`, `reason`, `intakePreScreenSummary`, `status` (`Scheduled`, `Checked_In`, `In_Triage`, `Ready_For_Doctor`, `In_Consultation`, `Completed`, `Cancelled`, `No_Show`), `statusUpdatedAt`, `statusUpdatedBy`, `cancellationReason`, `createdBy`, plus partial unique index `{ doctorId: 1, scheduledStart: 1 }` across active statuses and query indexes.
- **Doctor Availability (`GET /api/v1/doctors/:id/availability`):** Added `getDoctorAvailability` in [doctor.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/doctor.service.js) + [doctor.validator.js](file:///c:/PROJECTS/hospital-management-system/server/src/validators/doctor.validator.js) + [doctor.controller.js](file:///c:/PROJECTS/hospital-management-system/server/src/controllers/doctor.controller.js) + [doctor.routes.js](file:///c:/PROJECTS/hospital-management-system/server/src/routes/doctor.routes.js) for all 6 authenticated roles (`:id` is `DoctorProfile._id`).
- **Appointment Service, Validators, Routes & Seed:** Created [appointment.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/appointment.service.js), [appointment.validator.js](file:///c:/PROJECTS/hospital-management-system/server/src/validators/appointment.validator.js), [appointment.controller.js](file:///c:/PROJECTS/hospital-management-system/server/src/controllers/appointment.controller.js), [appointment.routes.js](file:///c:/PROJECTS/hospital-management-system/server/src/routes/appointment.routes.js), and [seedAppointments.js](file:///c:/PROJECTS/hospital-management-system/server/src/seeds/seedAppointments.js) (`seed:appointments` in [package.json](file:///c:/PROJECTS/hospital-management-system/server/package.json)); mounted `/api/v1/appointments` in [app.js](file:///c:/PROJECTS/hospital-management-system/server/src/app.js).
- **Approved Deviations / Scoping:** Accepts `doctorProfileId` on booking (deriving `doctorId = DoctorProfile.userId` and `departmentId = DoctorProfile.departmentId`), enforces fixed server-generated slots + interval overlap check + partial unique index (`409` on conflict), grants `super_admin` read-only non-PHI summary list access (`reason`/`intakePreScreenSummary` stripped), denies `accountant` (`403`), and leaves `patient.service.js` (`TD-02`) untouched until Sprint 6.

### 2. Backend Verification
- **Backend Automated Tests (`server`: `npm test`):** **`40/40` passed** across `7` suites (`0` failed, `0` skipped), including **`4/4` passed** in [appointments.test.js](file:///c:/PROJECTS/hospital-management-system/server/tests/appointments.test.js).
- **TypeScript Check:** `0` `.ts`/`.tsx` files.

### 3. Frontend Implementation (`client/` — Stage 04)
- **Appointment API Service:** Created [appointmentApi.js](file:///c:/PROJECTS/hospital-management-system/client/src/services/appointmentApi.js) wrapping `apiClient.js` (`getDoctorAvailability`, `getAppointments`, `getAppointmentById`, `createAppointment`, `rescheduleAppointment`, `updateAppointmentStatus`).
- **Slot Picker Component:** Created [AppointmentSlotPicker.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/components/appointments/AppointmentSlotPicker.jsx) consuming `GET /doctors/:id/availability?date=YYYY-MM-DD`, displaying facility timezone slots with loading, empty, error + Retry, and `409` refresh support.
- **Role-Scoped Appointment Pages:**
  - Created [AppointmentsPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/appointments/AppointmentsPage.jsx) (`/app/appointments` for `receptionist`, `doctor`, `nurse`, and read-only summary `super_admin`) with booking, rescheduling, cancellation (`cancellationReason` required), role-specific lifecycle transitions, filters, pagination, and `409` conflict handling.
  - Created [PatientAppointmentsPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/appointments/PatientAppointmentsPage.jsx) (`/app/patient/appointments` for `patient`) with self-booking (omitting `patientId` and `scheduledEnd`), rescheduling, and cancellation.
- **Routing, Navigation & Dashboard:** Registered `/app/appointments` and `/app/patient/appointments` in [App.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/App.jsx) (excluding `accountant`), enabled sidebar items in [roles.js](file:///c:/PROJECTS/hospital-management-system/client/src/utils/roles.js), and added **Module 5: Appointment Management** card on [RoleDashboardShellPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/RoleDashboardShellPage.jsx).

### 4. Frontend Verification, Live Browser QA & Build
- **Frontend Automated Tests (`client`: `npm test`):** **`29/29` passed** across `5` files (`0` failed, `0` skipped), including **`5/5` passed** in [appointments.test.jsx](file:///c:/PROJECTS/hospital-management-system/client/tests/appointments.test.jsx) (`0` `console.error` calls).
- **Live Multi-Role Browser Verification:** Verified full lifecycle on `http://localhost:5173` (`Patient` booking `APT-2026-0002` with live availability exclusion → `Receptionist` check-in → `Nurse` triage to `Ready For Doctor` → `Doctor` consultation to `Completed` → `Accountant` `403` denial → `Super Admin` read-only summary), with `0` browser console errors.
- **Production Build (`client`: `npm run build`):** Passed (`vite v6.4.6`, `1641` modules, `dist/assets/index-5wD_fXAe.js` `471.07 kB` / `20.66 kB` CSS in `3.88s`).

---

## Entry 8 — Sprint 6: Medical Records (Module 6 — Stages 02–07)
**Date:** 2026-12-07 | **Status:** Backend, Frontend, QA, Live Integration & Docs Review Complete (Awaiting Stage 08 Git Review)

### 1. Backend Implementation (`server/`)
- **Models & Validators:** Created [Vitals.js](file:///c:/PROJECTS/hospital-management-system/server/src/models/Vitals.js), [vitals.validator.js](file:///c:/PROJECTS/hospital-management-system/server/src/validators/vitals.validator.js), [Encounter.js](file:///c:/PROJECTS/hospital-management-system/server/src/models/Encounter.js) (`ENC-YYYY-NNNN` via `Counter`, `Draft`/`Finalized` lifecycle + append-only `addendums[]`), and [encounter.validator.js](file:///c:/PROJECTS/hospital-management-system/server/src/validators/encounter.validator.js).
- **`TD-02` Care Scope ([patient.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/patient.service.js)):** Updated `assertClinicalPatientAccess` and added `getCareScopePatientIds` so `doctor` access requires `assignedClinicianIds` or an active outpatient appointment (`Scheduled`, `Checked_In`, `In_Triage`, `Ready_For_Doctor`, `In_Consultation` — excluding `Cancelled`, `No_Show`, `Completed`), and `nurse` access requires `assignedClinicianIds` or an active triage/care appointment (`Checked_In`, `In_Triage`, `Ready_For_Doctor`, `In_Consultation`).
- **Services, Controllers & Routes:** Created [vitals.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/vitals.service.js), [encounter.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/encounter.service.js), [emr.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/emr.service.js) (`TD-03`), [vitals.controller.js](file:///c:/PROJECTS/hospital-management-system/server/src/controllers/vitals.controller.js), [vitals.routes.js](file:///c:/PROJECTS/hospital-management-system/server/src/routes/vitals.routes.js), [encounter.controller.js](file:///c:/PROJECTS/hospital-management-system/server/src/controllers/encounter.controller.js), [encounter.routes.js](file:///c:/PROJECTS/hospital-management-system/server/src/routes/encounter.routes.js); added `GET /:patientId/vitals` and `GET /:id/emr` on [patient.routes.js](file:///c:/PROJECTS/hospital-management-system/server/src/routes/patient.routes.js); mounted `POST /api/v1/vitals` and `/api/v1/encounters` (`GET /`, `POST /`, `GET /:id`, `PATCH /:id`, `PATCH /:id/finalize`, `POST /:id/addendums`) in [app.js](file:///c:/PROJECTS/hospital-management-system/server/src/app.js).
- **Atomicity, Security & Audits:** Reused `executeWithOptionalTransaction` for atomic `finalizeEncounter` + `completeAppointment: true` (`Ready_For_Doctor` / `In_Consultation` → `Completed`, also verifying `linkedAppointment.patientId === encounter.patientId`); enforced author-only `Draft` edits, finalization, and append-only `addendums[]`; hid `Draft` encounters from `patient` and `nurse`; denied `super_admin`, `receptionist`, `accountant` (`403`); recorded `VITALS_RECORDED`, `ENCOUNTER_CREATED`, `ENCOUNTER_UPDATED`, `ENCOUNTER_FINALIZED`, `ENCOUNTER_ADDENDUM_ADDED`, `EMR_VIEWED`, `APPOINTMENT_STATUS_CHANGED`, `PATIENT_CLINICAL_ACCESS_DENIED`, and `AUTH_RBAC_DENIED` without PHI in audit metadata.

### 2. Stage 03 Backend QA & Verification
- **Defects Fixed:** Added explicit `linkedAppointment.patientId === encounter.patientId` verification inside `finalizeEncounter` ([encounter.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/encounter.service.js)) when `completeAppointment: true`.
- **Focused Medical Records Tests ([medicalRecords.test.js](file:///c:/PROJECTS/hospital-management-system/server/tests/medicalRecords.test.js)):** **`4/4` passed** (`0` failed) covering all physiological bounds, descending `recordedAt` sort, `TD-02` status matrix across all 8 appointment statuses for Doctor & Nurse, Draft/Finalized/Addendum lifecycle, `completeAppointment` atomicity & failure preservation, `TD-03` 20-vitals EMR cap, RBAC (`403`), and audit-log privacy.
- **Full Backend Regression (`server`: `npm test`):** **`44/44` passed** across `8` suites (`0` failed, `0` skipped).
- **Backend Startup Check:** Verified `connectDB` + `createApp()` + `GET /api/v1/health` → `200` (`{ status: 'ok', database: 'connected' }`).
- **Transaction Limitation Note:** Local `MongoMemoryServer` runs standalone topology, so `executeWithOptionalTransaction` exercised the standalone compensating-rollback path rather than live wiredTiger replica-set multi-document transactions.
- **TypeScript Check:** `0` `.ts`/`.tsx` files.

### 3. Frontend Implementation (`client/` — Stage 04)
- **Medical Records API Service:** Created [medicalRecordsApi.js](file:///c:/PROJECTS/hospital-management-system/client/src/services/medicalRecordsApi.js) wrapping `apiClient.js` for all documented `/vitals`, `/encounters`, `/patients/:patientId/vitals`, and `/patients/:id/emr` endpoints.
- **Shared Vitals Capture:** Created [VitalsCaptureModal.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/components/medical/VitalsCaptureModal.jsx) matching backend physiological bounds and `diastolicBp < systolicBp` rules, omitting empty numeric fields and displaying recent vitals.
- **Nurse Triage & Vitals:** Enhanced [AppointmentsPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/appointments/AppointmentsPage.jsx) with `"Record Vitals"` for `nurse` on active care/triage rows (`Checked_In`, `In_Triage`, `Ready_For_Doctor`, `In_Consultation`) and `"Open EMR"` deep-link for `doctor`.
- **Doctor Clinical Workspace (`/app/emr`):** Created [DoctorEmrPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/emr/DoctorEmrPage.jsx) with paginated authorized patient discovery, clinical header (allergies, chronic conditions, blood group), recent vitals, split `Draft`/`Finalized` encounter editor, confirmation-gated finalization (`completeAppointment` offered only for `Ready_For_Doctor`/`In_Consultation`), and author-only append-only addendums.
- **Patient Health Record (`/app/patient/record`):** Enhanced [MyPatientProfilePage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/patients/MyPatientProfilePage.jsx) to display read-only recent vitals and `Finalized` encounters (never `Draft`s) while preserving contact/emergency updates.
- **Routing, Navigation & Dashboard:** Registered `/app/emr` (`doctor` only) in [App.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/App.jsx), enabled `Patient EMR` sidebar link in [roles.js](file:///c:/PROJECTS/hospital-management-system/client/src/utils/roles.js), and added **Module 6: Medical Records** card on [RoleDashboardShellPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/RoleDashboardShellPage.jsx).

### 4. Stage 04 Frontend Verification & Build
- **Focused Medical Records Tests ([medicalRecords.test.jsx](file:///c:/PROJECTS/hospital-management-system/client/tests/medicalRecords.test.jsx)):** **`4/4` passed** (`0` failed, `0` `console.error` calls).
- **Full Frontend Regression (`client`: `npm test`):** **`33/33` passed** across `6` test files (`0` failed, `0` skipped).
- **Production Build (`client`: `npm run build`):** Passed (`vite v6.4.6`, `1644` modules, `dist/assets/index--p7cG3sj.js` `501.19 kB` / `dist/assets/index-BBkJyhTj.css` `21.68 kB` in `4.02s`).

### 5. Stage 05 Frontend QA & Verification
- **QA Test Expansion ([medicalRecords.test.jsx](file:///c:/PROJECTS/hospital-management-system/client/tests/medicalRecords.test.jsx)):** Added Tests `E` (all 5 non-doctor roles blocked from `/app/emr` + `RoleDashboardShellPage` Module 6 card visible once only for `doctor`, `nurse`, `patient`) and `F` (Doctor unauthorized `?patientId=` `403` error handling + Patient missing MRN `404` prompt & `Retry`).
- **Regression Fix ([appointments.test.jsx](file:///c:/PROJECTS/hospital-management-system/client/tests/appointments.test.jsx)):** Updated synchronous `screen.getByText('Read-only')` to `await screen.findByText('Read-only')` for deterministic async rendering after `AppointmentsPage` integrated `VitalsCaptureModal`.
- **Focused Medical Records Tests (`npx vitest run tests/medicalRecords.test.jsx`):** **`6/6` passed** (`0` failed, `0` `console.error` calls).
- **Full Frontend Regression (`client`: `npm test`):** **`35/35` passed** across `6` test files (`app.test.jsx` `5/5`, `doctors.test.jsx` `4/4`, `appointments.test.jsx` `5/5`, `medicalRecords.test.jsx` `6/6`, `patients.test.jsx` `8/8`, `departments.test.jsx` `7/7`; `0` failed, `0` skipped).
- **Production Build (`client`: `npm run build`):** Passed (`vite v6.4.6`, `1644` modules, `dist/index.html` `0.49 kB`, `dist/assets/index-BBkJyhTj.css` `21.68 kB`, `dist/assets/index--p7cG3sj.js` `501.19 kB` in `3.64s`).
- **Hygiene & Scope Checks:** `0` `.ts`/`.tsx` files in `client/` and `server/`; `git diff --check` exited `0`; live browser E2E testing against running backend is **NOT TESTED** in Stage 05 (deferred to Stage 06 Live Integration).

### 6. Stage 06 Live Integration & Browser QA
- **API Contract Audit:** Verified [medicalRecordsApi.js](file:///c:/PROJECTS/hospital-management-system/client/src/services/medicalRecordsApi.js), [VitalsCaptureModal.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/components/medical/VitalsCaptureModal.jsx), and [DoctorEmrPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/emr/DoctorEmrPage.jsx) match all 9 backend routes (`PATCH /api/v1/encounters/:id/finalize`, `POST /api/v1/encounters/:id/addendums`, etc.) and `.strict()` Zod validators with zero contract mismatches.
- **Live Stack:** Started ephemeral `MongoMemoryServer` + Express API on port `5000` (`GET /api/v1/health` → `200`, `database: 'connected'`) seeded with all 5 project seed scripts plus synthetic Stage 06 isolation fixtures, paired with Vite dev server (`http://localhost:5173`).
- **Live Browser & API QA (All 6 Roles):**
  - **Nurse:** Recorded valid vitals (`201 Created`), verified page-refresh persistence, confirmed invalid BP rejection (`diastolicBp >= systolicBp`), transitioned `APT-2026-0002` (`Checked_In` → `In_Triage` → `Ready_For_Doctor`), verified `/app/emr` blocked (`/unauthorized`), and verified `0` `Draft` encounters exposed to Nurse via `/encounters` and `/emr`.
  - **Doctor:** Loaded EMR + Nurse vitals, created/edited `Draft` encounter (`ENC-2026-0001`), finalized via `PATCH /api/v1/encounters/:id/finalize` with `completeAppointment: true` (`APT-2026-0002` → `Completed`), appended addendum (`POST /api/v1/encounters/:id/addendums`) with locked core fields preserved, verified other-doctor `Draft`/`Finalized` isolation, and confirmed unassigned patient `/app/emr?patientId=...` returns `403`.
  - **Patient:** Verified `/app/patient/record` shows clinical header, vitals, and `Finalized` encounters (plus addendum) while never exposing `Draft`s, updated emergency contact (`200`), and confirmed cross-patient EMR returns `403`.
  - **Admin, Receptionist & Accountant:** Verified `"Module 6: Medical Records"` card and `"Patient EMR"` sidebar link hidden, `/app/emr` redirected to `/unauthorized`, and `/vitals`, `/encounters`, `/emr` APIs return `403`.
  - **Browser Console / Network:** `0` console errors and `0` unexpected failed HTTP requests.
- **Post-Live Regression & Build:** Focused `medicalRecords.test.jsx` (`6/6`), full `client` (`35/35` across `6` files), full `server` (`44/44` across `8` suites), Vite production build (`6.25s`, `dist/assets/index--p7cG3sj.js` `501.19 kB`, `0` `.ts`/`.tsx`), and `git diff --check` (`0`) all passed.
- **Limitations / NOT TESTED:** Live QA ran against an ephemeral standalone `MongoMemoryServer` instance (no local `mongod` or `server/.env`), so `executeWithOptionalTransaction` exercised the compensating-rollback path; live replica-set WiredTiger multi-document transaction behavior and external MongoDB Atlas/host `mongod` connectivity are **NOT TESTED**.
- **Remaining Risks:** Production environment provisioning (`server/.env`) and replica-set deployment/transaction verification remain outstanding; Vite bundle size warning (`501.19 kB`, informational); minor non-blocking role-switch redirect observation (`location.state.from` retained across Sign Out when logging in immediately as another role from a restricted page, redirecting to `/unauthorized` with `"Return to Permitted Dashboard"`) was left unmodified.

---

## Entry 9 — Sprint 7: Prescription Management (Module 7 — Stages 02–07)
**Date:** 2026-12-07 | **Status:** Backend, Frontend, QA, Live Integration & Docs Review Complete (Awaiting Stage 08 Git Review)

### 1. Backend Implementation & Stage 03 QA (`server/`)
- **Model & Validation:** Created [Prescription.js](file:///c:/PROJECTS/hospital-management-system/server/src/models/Prescription.js) (`RX-YYYY-NNNN` via `generateSequenceId('RX')`, `1`–`20` embedded `medications[]`, `Draft`/`Finalized`/`Cancelled` status enum, `Pending`/`Partially_Dispensed`/`Dispensed` dispenseStatus, and documented compound indexes) and [prescription.validator.js](file:///c:/PROJECTS/hospital-management-system/server/src/validators/prescription.validator.js) (`.strict()` Zod schemas rejecting unknown and client-controlled `prescriptionNo`, `doctorId`, `patientId`, `status`, `dispenseStatus`, `finalizedAt`, and `quantityDispensed`).
- **Service, Controller & Routes:** Created [prescription.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/prescription.service.js), [prescription.controller.js](file:///c:/PROJECTS/hospital-management-system/server/src/controllers/prescription.controller.js), and [prescription.routes.js](file:///c:/PROJECTS/hospital-management-system/server/src/routes/prescription.routes.js), mounted at `/api/v1/prescriptions` in [app.js](file:///c:/PROJECTS/hospital-management-system/server/src/app.js):
  - `GET /api/v1/prescriptions` (`doctor`, `nurse`, `patient`)
  - `POST /api/v1/prescriptions` (`doctor` — supports both `Draft` and `Finalized` encounters within `TD-02` care scope; blocks prescribing against another doctor's `Draft` encounter)
  - `GET /api/v1/prescriptions/:id` (`doctor`, `nurse`, `patient`)
  - `PATCH /api/v1/prescriptions/:id` (authoring `doctor` only, `Draft` only; `409 Conflict` once `Finalized`)
  - `PATCH /api/v1/prescriptions/:id/finalize` (authoring `doctor` only, `Draft` only; `409 Conflict` on repeat)
  - *(No cancellation endpoint or `Cancelled` transition implemented in Sprint 7 per approved decision.)*
- **RBAC, `TD-03` EMR & Audits:** Enforced query-level scoping (`patient`: own `Finalized` only; `nurse`: care-scope `Finalized` only; `doctor`: care-scope `Finalized` + own `Draft`s; `super_admin`, `receptionist`, `accountant`: `403`); integrated `prescriptions[]` into [emr.service.js](file:///c:/PROJECTS/hospital-management-system/server/src/services/emr.service.js) (`GET /api/v1/patients/:id/emr`, sorted newest first, `Draft`s hidden from `patient`/`nurse`); recorded non-PHI `PRESCRIPTION_CREATED`, `PRESCRIPTION_UPDATED`, `PRESCRIPTION_FINALIZED`, and `AUTH_RBAC_DENIED` events.
- **Backend Verification:** [prescriptions.test.js](file:///c:/PROJECTS/hospital-management-system/server/tests/prescriptions.test.js) passed **`4/4`**; full `server` regression (`npm test`) passed **`49/49` across `9` suites** (`0` failed, `0` skipped).

### 2. Frontend Implementation & Stage 05 QA (`client/`)
- **API & Components:** Created [prescriptionApi.js](file:///c:/PROJECTS/hospital-management-system/client/src/services/prescriptionApi.js), [PrescriptionFormModal.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/components/prescriptions/PrescriptionFormModal.jsx) (`1`–`20` dynamic medication rows, validation with `noValidate`, `"Save as Draft"` and confirmation-gated `"Create & Finalize"` / `"Save & Finalize"`), and [PrescriptionsPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/prescriptions/PrescriptionsPage.jsx) (`/app/prescriptions`).
- **EMR, Patient Portal & Navigation:** Integrated `emr.prescriptions[]` into [DoctorEmrPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/emr/DoctorEmrPage.jsx); added read-only `<Card id="prescriptions">` **Prescription History** in [MyPatientProfilePage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/patients/MyPatientProfilePage.jsx); registered `/app/prescriptions` (`doctor` only) in [App.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/App.jsx), activated `Prescriptions` sidebar items for `doctor` and `patient` (`/app/patient/record#prescriptions`) in [roles.js](file:///c:/PROJECTS/hospital-management-system/client/src/utils/roles.js), and added **Module 7: Prescription Management** dashboard card strictly for `doctor` and `patient` in [RoleDashboardShellPage.jsx](file:///c:/PROJECTS/hospital-management-system/client/src/pages/RoleDashboardShellPage.jsx) (Nurse kept write-free with no Module 7 card).
- **Frontend Verification & Build:** [prescriptions.test.jsx](file:///c:/PROJECTS/hospital-management-system/client/tests/prescriptions.test.jsx) passed **`5/5`**; full `client` regression (`npm test`) passed **`40/40` across `7` files** (`0` failed, `0` skipped); Vite production build (`npm run build`) passed in `3.79s` (`1647` modules, `dist/assets/index-BYYBaYnU.js` `523.71 kB`); `0` `.ts`/`.tsx` files.

### 3. Stage 06 Live Integration & Browser QA
- **Isolated Live Stack:** Ran against an ephemeral standalone `MongoMemoryServer` backend (`http://localhost:5001`) + Vite dev server (`http://localhost:5174`), leaving external user data untouched.
- **Verified Live Workflows & Boundaries:** Doctor created `RX-2026-0001` (`Draft`, persisted across reload), edited, and finalized (`Finalized (Read-Only)`); Patient viewed `RX-2026-0001` at `/app/patient/record#prescriptions` with `Draft`s absent and emergency-contact save working; all 6 roles enforced RBAC; API boundary tests confirmed `20` meds (`201`), `21` meds (`400`), server-controlled fields (`400`), `Finalized` mutations (`409`), and `0` `Draft`s for `nurse`; `0` browser console errors and `0` unexpected failed HTTP requests.
- **Limitations / NOT TESTED & Remaining Risks:** MongoDB replica-set multi-document transactions and external MongoDB Atlas/host `mongod` connectivity are **NOT TESTED**; Vite bundle-size warning (`523.71 kB`, informational); minor non-blocking role-switch `location.state.from` redirect observation remains unresolved.

---

## Entry 10 — Sprint 8: Laboratory Management (Module 8 — Stages 02–06)

**Date:** 2026-12-07
**Status:** Stages 02–07 Complete (Backend, Backend QA, Frontend, Frontend QA, Live Browser Integration & Documentation Review)

### 1. Stage 02 & Stage 03 — Backend & QA (`server/`)
- **TD-01 (`canPublishLabResults`):** Implemented `User.permissions.canPublishLabResults` (`false` default) and `PATCH /api/v1/users/:id/permissions` (`super_admin` only, nurse-only target, resets to `false` if role changes away from `nurse`).
- **Service Catalog:** Implemented `ServiceCatalog` model, `/api/v1/services` routes (`GET /`, `POST /`), and `seedServices.js`.
- **Private File Storage & `StoredFile`:** Integrated `multer`, magic-byte validation, private local storage under `server/storage/private/`, orphan cleanup on DB failures, path-traversal guards, and `GET /api/v1/files/:fileId`.
- **Laboratory Orders (`LabOrder`):** Implemented `LAB-YYYY-NNNN` ordering, `/api/v1/labs` (`GET /`, `POST /`, `GET /:id`, `PATCH /:id/status`, `PATCH /:id/results`, `POST /:id/attachments`), lifecycle `Ordered → Sample_Collected → In_Progress → Published`/`Cancelled`, `TD-02` authorization boundaries, and `TD-03` integration into `emr.service.js` (`labOrders[]`).
- **Backend Verification:** `server/tests/labs.test.js` (`4/4` passed) and full backend regression (`53/53` passed across `10` suites).

### 2. Stage 04 — Frontend Implementation (`client/`)
- **API & Upload Support:** Updated `client/src/services/apiClient.js` to handle `FormData` payloads; added `updateUserPermissions` in `client/src/services/userApi.js`; created `client/src/services/serviceCatalogApi.js` and `client/src/services/labApi.js`.
- **UI Pages & Modals:** Created `client/src/pages/admin/ServiceCatalogPage.jsx` (`/app/services`), `client/src/components/labs/LabOrderModal.jsx`, `client/src/components/labs/LabResultModal.jsx`, and `client/src/pages/labs/LabsPage.jsx` (`/app/labs`).
- **Role & Permission Integration:**
  - `client/src/pages/admin/StaffManagementPage.jsx`: Added `Lab Publish: On/Off` badge and `Grant Lab Publish` / `Revoke Lab Publish` toggle for `ROLES.NURSE`.
  - `client/src/pages/labs/LabsPage.jsx`: Hides `Enter / Publish Results` when a `nurse` lacks `user?.permissions?.canPublishLabResults === true`, and locks `Published` orders read-only.
  - `client/src/pages/emr/DoctorEmrPage.jsx`: Integrated `emr.labOrders[]` card (`TD-03`) and `Order Lab` action while preserving Sprint 6–7 vitals, encounters, and prescriptions.
  - `client/src/pages/patients/MyPatientProfilePage.jsx`: Added `<Card id="labs">` **Laboratory Reports** displaying `Published` `emr.labOrders[]` and `/api/v1/files/:fileId` attachment download links with zero write actions.
  - `client/src/App.jsx`, `client/src/utils/roles.js`, `client/src/pages/RoleDashboardShellPage.jsx`: Registered `/app/services` and `/app/labs`, activated sidebar links (`Service Catalog`, `Lab Orders`, `Lab Samples`, `Lab Reports` -> `/app/patient/record#labs`), and added **Module 8: Laboratory Management** dashboard card for `doctor`, `nurse`, and `patient`.
- **Frontend Verification:**
  - `client/tests/labs.test.jsx`: `4/4` passed.
  - Full frontend regression (`npm.cmd test`): `44/44` passed across `8` test files (`app.test.jsx` `5/5`, `labs.test.jsx` `4/4`, `appointments.test.jsx` `5/5`, `doctors.test.jsx` `4/4`, `medicalRecords.test.jsx` `6/6`, `patients.test.jsx` `8/8`, `departments.test.jsx` `7/7`, `prescriptions.test.jsx` `5/5`).
  - Production build (`npm.cmd run build`): passed (`vite v6.4.6`, `4.06s`, `1653` modules, `dist/assets/index-C-s_2aJA.js` `559.95 kB`, informational chunk-size warning).
  - TypeScript file count: `0`.

### 3. Stage 05 & Stage 06 — Frontend QA & Live Integration
- **Defect Caught & Fixed During Live QA:** `client/src/components/labs/LabOrderModal.jsx` reset selected test/priority/clinical indication on parent re-renders due to array dependencies in `useEffect`. Fixed to initialize form fields only on modal open (`[open, defaultPatientId]`), and verified live (`LAB-2026-0002` retained `Complete Blood Count (CBC)`, `Urgent`, `Routine checkup`) as well as via post-fix Vitest (`44/44`) and Vite production build (`4.06s`).
- **Isolated Live Stack:** Executed against an ephemeral `MongoMemoryServer` Express backend (`http://localhost:5001`) + Vite dev server (`http://localhost:5174`) with `seedDevServices` and dev users, leaving external user data untouched.
- **Verified Live Workflows Across All 6 Roles:**
  - `super_admin`: Created `LIPID-QA` in `/app/services` and toggled `canPublishLabResults` (`Off → On → Off`) on Nurse `Sarah Karim` in `/app/admin/users`.
  - `doctor`: Verified `/app/emr` Vitals, Encounters, Prescriptions, and `Laboratory Orders`; ordered labs; uploaded `sample-cbc-report.pdf`; saved draft results; published `LAB-2026-0001` (`Published` read-only lock persisted across reload).
  - `nurse` (`canPublishLabResults: false`): Confirmed `Enter / Publish Results` and result/attachment actions were hidden; transitioned `LAB-2026-0001` through `Ordered → Sample_Collected → In_Progress`; confirmed `/app/services` read-only view.
  - `patient`: Verified `/app/patient/record#labs` rendered only `Published` reports (`LAB-2026-0001`, attachment download link, `0` write actions) and `/app/labs` redirected to `/unauthorized`.
  - `accountant` & `receptionist`: Confirmed `/app/services` create access for `accountant` vs. read-only for `receptionist`, and `/app/labs` -> `/unauthorized` for both.
- **Live QA Telemetry & Notes:** `0` browser console errors; `0` unexpected HTTP >= 400 failures; minor UX note observed in `LabResultModal.jsx` (uploading an attachment refreshes the order and clears unsaved parameter inputs if typed before upload).

---

## Entry 11 — Sprint 9: Pharmacy Management (Module 9 — Stages 02–07)

**Date:** 2026-12-07
**Status:** Stages 02–07 Complete (Backend, Backend QA, Frontend, Frontend QA, Live Browser Integration & Documentation Review)

### 1. Approved Sprint 9 Decisions
- **HospitalSettings Singleton Helper:** Added minimal `server/src/models/HospitalSettings.js` (`USD`, `minorUnitDigits=2`) without Settings CRUD UI.
- **Catalog-Linked Prescriptions:** Added optional `Medication` selector in `PrescriptionFormModal.jsx` preserving free-text fallback; dispensing strictly requires a valid `medicationId` (never guessing/mapping free-text items).
- **Audit Domain:** Added `AUDIT_DOMAINS.PHARMACY` (`'pharmacy'`) in `server/src/utils/constants.js`.

### 2. Stage 02 & Stage 03 — Backend & QA (`server/`)
- **Schema & Seed:** Created `server/src/models/Medication.js` (`sku`, `name`, `genericName`, `form`, `strength`, integer `stockQuantity >= 0`, `reorderLevel >= 0`, `unitPrice: { amountMinor, currencyCode }`, `isActive`, `updatedBy`) and idempotent `server/src/seeds/seedMedications.js`.
- **APIs & RBAC (`/api/v1/pharmacy`):** Created `pharmacy.validator.js`, `pharmacy.service.js`, `pharmacy.controller.js`, and `pharmacy.routes.js`, mounted in `server/src/app.js`:
  - `GET /medications` (`super_admin`, `doctor`, `nurse`, `accountant`)
  - `POST /medications` (`super_admin`)
  - `PATCH /medications/:id` (`super_admin` all fields; `accountant` `unitPrice` only, `403` on other fields)
  - `PATCH /medications/:id/stock` (`super_admin`, `nurse`, mandatory `reason`, atomic negative-stock guard `409`)
  - `GET /dispense-queue` (`nurse`, `doctor`, finalized prescriptions)
  - `PATCH /prescriptions/:id/dispense` (`nurse`, `doctor`, atomic conditional `$inc` decrement + compensating rollback on multi-item failure or save error, partial/full `dispenseStatus`)
- **Backend Verification:** `server/tests/pharmacy.test.js` (`3/3` passed) and full backend regression (`56/56` passed across `11` suites).

### 3. Stage 04–06 — Frontend, QA & Live Integration (`client/`)
- **UI & Services:** Created `client/src/services/pharmacyApi.js`, `MedicationFormModal.jsx`, `StockAdjustModal.jsx`, `DispenseModal.jsx`, `PharmacyCatalogPage.jsx` (`/app/pharmacy/catalog`), `PharmacyDispensePage.jsx` (`/app/pharmacy/dispense`); updated `PrescriptionFormModal.jsx`, `App.jsx`, `roles.js`, and `RoleDashboardShellPage.jsx` (Module 9 card).
- **Frontend Verification:** `client/tests/pharmacy.test.jsx` (`4/4` passed), full frontend regression (`48/48` passed across `9` files), Vite production build (`4.02s`, `1659` modules, `dist/assets/index-BIL7jnyG.js` `586.73 kB`, informational chunk-size warning), `TS_COUNT=0`.
- **Live Browser QA (`http://localhost:5001` + `http://localhost:5174`):** Verified all 6 canonical roles (`super_admin`, `accountant`, `doctor`, `nurse`, `receptionist`, `patient`), stock arithmetic (`MED-METF-500MG` `8 + 12 = 20`, `MED-AMLO-5MG` `120 - 4 - 6 = 110`, `MED-OMEP-20MG` `40`), `0` console errors, and `0` unexpected HTTP `>= 400` failures.

---

## Entry 12 — Sprint 10: Billing, Payments & Hospital Settings (Module 10 — Stages 02–08)

**Date:** 2026-12-07
**Status:** Complete (Working Tree — Pending User Commit Approval)

### 1. Approved Decisions Implemented
1. Added `GET/PATCH /api/v1/settings` + `HospitalSettingsPage.jsx` (`/app/settings`) and `PATCH /api/v1/services/:id` + `ServiceCatalogPage.jsx` Edit support.
2. Enforced `403 Forbidden` for `super_admin`, `doctor`, and `nurse` on `/api/v1/invoices` and `/app/billing`.
3. Partial refunds decrement `amountPaidMinor`, recalculate `balanceDueMinor`, and set `status: 'Partially_Paid'`; full refunds transition `status: 'Refunded'`.
4. `ServiceCatalog.taxRatePercent === 0` yields `0%` tax (no fallback to `HospitalSettings.defaultTaxRatePercent`).
5. Invoice creation and Draft updates enforce currency match against `HospitalSettings.currencyCode` (`409 Conflict` on mismatch).
6. Draft invoices record creator in `issuedBy` (`issuedAt: null`), updated to actual issuer and timestamp on `/issue`.

### 2. Backend Implementation & QA (`server/`)
- **Models:** Created `Invoice.js` (`INV-YYYY-NNNN`, `admissionId` optional for Sprint 11) and append-only `PaymentTransaction.js` (`TXN-YYYY-NNNN`, mutation hooks blocked).
- **APIs & Services:** Added `settings.{validator,service,controller,routes}.js` (`/api/v1/settings`), `invoice.{validator,service,controller,routes}.js` (`/api/v1/invoices`), extended `service.{validator,controller,routes}.js` + `serviceCatalog.service.js` (`PATCH /api/v1/services/:id`), and mounted routes in `server/src/app.js`.
- **Backend Verification:** `server/tests/billing.test.js` (`3/3` passed) and full backend regression (`59/59` passed across `12` suites).

### 3. Frontend Implementation, QA & Live Integration (`client/`)
- **UI & Services:** Created `client/src/utils/money.js`, `settingsApi.js`, `billingApi.js`, `HospitalSettingsPage.jsx` (`/app/settings`), `BillingPage.jsx` (`/app/billing`), `InvoiceFormModal.jsx`, and `InvoiceLedgerModal.jsx`; extended `serviceCatalogApi.js` and `ServiceCatalogPage.jsx`; wired `App.jsx`, `roles.js`, and `RoleDashboardShellPage.jsx` (Module 10 card).
- **Live QA Defect Caught & Fixed:** Replaced `patientApi.getPatients` with `patientApi.listPatients` in `BillingPage.jsx` and added `firstName`/`lastName` fallback in `InvoiceFormModal.jsx`.
- **Verification (Post-Fix):** `client/tests/billing.test.jsx` (`3/3` passed), full frontend regression (`51/51` passed across `10` files), Vite production build (`13.53s`, `1666` modules, `dist/assets/index-oJMaVfX2.js` `616.84 kB`, informational chunk-size warning), `TS_COUNT=0`.
- **Live Browser QA (`http://localhost:5001` + `http://localhost:5174`):** All 6 roles verified (`super_admin` settings/service edit + `/app/billing` `403`, `accountant` Draft → Issue → Cash payment → Partial refund → Void, `receptionist` Quick Invoice without discount/draft/void/refund + partial `Card_Sim` payment, `patient` read-only receipt view, `doctor` & `nurse` `/app/billing` & `/app/settings` `403`), `0` console errors, `0` unexpected HTTP `>= 400` failures.

---

## Entry 13 — Sprint 11: Bed & Admission Management (Module 11 — Stages 02–08)

**Date:** 2026-12-07
**Status:** Complete (Working Tree — Pending User Commit Approval)

### 1. Approved Decisions Implemented
1. **Ward & Bed APIs (`/api/v1/wards`):** `super_admin` creates/updates Wards (`dailyRateServiceId` validated as `bed_charge`) and creates Beds; `super_admin` and `nurse` manage Bed statuses (`Cleaning → Available`, `Maintenance ↔ Available`; `Occupied` locked to Admission workflow).
2. **Admission Lifecycle (`/api/v1/admissions`):** `doctor` orders & cancels (`Admission_Ordered` only) and initiates discharge (`Under_Care` only); `receptionist`/`nurse` assign beds and transfer beds (`Under_Care` only); `nurse`/`doctor` start care (`Admitted_Bed_Assigned → Under_Care`); `nurse` clears nursing checklist; `accountant` clears billing; `receptionist`/`nurse` finalize discharge. Terminal admissions reject all workflow mutations (`409`).
3. **Billing Integration:** `billing-clear` requires at least 1 active linked invoice (`non-Draft/Void/Refunded`), enforcing `HospitalSettings.allowPartialPaymentDischarge` (`Paid` required when `false`, or `Partially_Paid` with `amountPaidMinor > 0` when `true`). Added optional Admission selector and `Calculate Bed Stay` helper to `InvoiceFormModal.jsx` (manual accountant creation).
4. **Concurrency, Uniqueness & Settings:** Enforced max 1 active admission per patient (`409`), atomic conditional bed claiming with compensating rollback, and `HospitalSettings.requireBedCleaning` on transfers/discharges (`Cleaning` vs `Available`).
5. **RBAC, PHI Masking & Seeds:** `super_admin` receives `403` on `/api/v1/admissions` and `/app/admissions`; `admittingDiagnosis` & `dischargeSummary` masked (`null`) from `accountant` and `receptionist`; added idempotent `bed_charge` services (`seedServices.js`) and `seedWards.js` (non-production only).

### 2. Backend & Frontend Verification
- **Backend Regression (`npm.cmd test`):** `61/61` passed across `13` suites (`server/tests/admissions.test.js` `2/2` passed).
- **Frontend Regression (`npm.cmd test`):** `54/54` passed across `11` test files (`client/tests/admissions.test.jsx` `3/3` passed).
- **Production Build (`npm.cmd run build`):** Passed (`vite v6.4.6`, `10.53s`, `1670` modules, `dist/assets/index-Cx86gyEc.js` `643.93 kB`, informational chunk-size warning).
- **TypeScript Count:** `0`.
- **Live Browser QA (`http://localhost:5001` + `http://localhost:5174`):** All 9 end-to-end flows across all 6 roles passed (`0` console errors, `0` unexpected HTTP `>= 400` failures).

---

## Entry 14 — Sprint 12: Reports & Analytics (Module 12 — Stages 02–09)

**Date:** 2026-12-08
**Status:** Complete (Working Tree — Pending User Commit Approval)

### 1. Approved Decisions Implemented
1. **Recharts & React 19:** Installed `recharts` + `react-is` in `client/` and added `ResizeObserver` stub in `client/tests/setup.js`.
2. **Appointment Turnaround Metric:** Preserved `Appointment.js` schema unchanged; computed `avgTurnaroundMinutes` from `Completed` appointments (`scheduledStart → statusUpdatedAt`, `null` when empty), labeled **Average Appointment Turnaround** in UI.
3. **Financial Report Scoping & Integer Math:** Billed category totals exclude `Draft`/`Void` invoices; collected payment-method totals and refunds are aggregated from `PaymentTransaction`; voids and refunds tracked separately; `super_admin` receives high-level `summary` totals only while `accountant` receives `byCategory` and `byPaymentMethod` breakdowns.
4. **Timezone:** `Asia/Dhaka (+06:00)` day boundaries enforced via `utils/timezone.js` across `admin-overview` and `from`/`to` date range filters.
5. **Frontend Routes:** Added `/app/reports` (`super_admin`, `accountant`, `receptionist`, `doctor`) and `/app/audit-logs` (`super_admin`, `accountant`).

### 2. Backend & Frontend Verification
- **Backend Regression (`server` `npm.cmd test`):** `64/64` passed across `14` suites (`server/tests/reports.test.js` `3/3` passed).
- **Frontend Regression (`client` `npm.cmd test`):** `57/57` passed across `12` test files (`client/tests/reports.test.jsx` `3/3` passed).
- **Production Build (`client` `npm.cmd run build`):** Passed (`vite v6.4.6`, `7.62s`, `2288` modules, `dist/assets/index-BhOMFjOA.js` `1,161.72 kB`, informational chunk-size warning).
- **TypeScript Count:** `0`.
- **Live Browser QA (`http://localhost:5001` + `http://localhost:5174`):** All 6 canonical roles verified (`accountant` invoice/payment reconciliation + Recharts SVGs + billing-locked audit logs, `super_admin` overview + high-level financial totals + date validation + all-domain audit logs, `receptionist` appointment reports, `doctor` scoped appointment analytics, `nurse` & `patient` `403` guards), `0` console errors, `0` unexpected HTTP `>= 400` failures.


---

## Entry 15 — Sprint 13: Google Gemini AI Suite (`AI-001`–`AI-009`, `FE-019`)

**Date:** 2026-12-08
**Status:** Complete (Working Tree — Pending User Commit Approval)

### 1. Approved Design Decisions Implemented
1. **Strict Doctor-Only Clinical Summaries (`AI-004` & `AI-005`):** Restricted `/api/v1/ai/report-summary` and `/api/v1/ai/notes-summary` to `doctor` only (`nurse` receives `403 Forbidden`).
2. **Environment & Offline Resilience (`AI-001`, `AI-009`):** Installed `@google/genai` in `/server`; configured `GEMINI_API_KEY` and `GEMINI_MODEL` (default `gemini-2.5-flash`) in `server/src/config/env.js` and `server/.env.example`. Missing/placeholder key fails fast in `production`, while `development`/`test` start normally and return `503 SERVICE_UNAVAILABLE` on `/api/v1/ai/*` without impacting core HMS workflows.
3. **Gateway, Timeout & Rate Limiting (`AI-003`):** Implemented `server/src/services/gemini.service.js` (`18s` timeout, untrusted-data isolation, zero auto-retries, Zod output validation, `503` mapping) and `createAiRateLimiter()` in `server/src/middlewares/rateLimiter.js` (`20` req / `15` min per user ID; `200` in test).
4. **PII Sanitization (`AI-002`, `QA-001`):** Implemented `server/src/utils/piiSanitizer.js` stripping direct identifiers, nested objects/arrays, free-text email/phone/MRN patterns, and known patient names alongside allowlisted payload builders.
5. **Five AI Endpoints & Audit (`AI-004`–`AI-008`):** Created `ai.{validator,service,controller,routes}.js` mounted at `/api/v1/ai` in `server/src/app.js` with non-PHI `AUDIT_DOMAINS.AI` logging (`featureType`, `statusCode`, `latencyMs` only).
6. **Inline Frontend Integration (`FE-019`, `AI-009`):** Created `client/src/services/aiApi.js` and reusable `client/src/components/ai/AiAssistPanel.jsx` (explicit user trigger, shimmer loading, structured rendering, `503`/`429` alerts with Retry, mandatory doctor-review & non-diagnostic disclaimers), wired inline into `LabsPage.jsx`, `DoctorEmrPage.jsx`, `PrescriptionsPage.jsx`, `MyPatientProfilePage.jsx`, `PatientAppointmentsPage.jsx`, `AppointmentsPage.jsx`, `ReportsPage.jsx`, and `RoleDashboardShellPage.jsx` (Module 13 card).

### 2. Automated Verification, Live QA & Build
- **Backend Regression (`server` `npm.cmd test`):** **`67/67` passed across `15` suites** (`server/tests/ai.test.js` `3/3` passed with mocked Gemini SDK, `0` failed, `0` skipped).
- **Frontend Regression (`client` `npm.cmd test`):** **`60/60` passed across `13` test files** (`client/tests/ai.test.jsx` `3/3` passed with mocked `aiApi`, `0` failed, `0` skipped).
- **Vite Production Build (`client` `npm.cmd run build`):** Passed (`vite v6.4.6`, `2290` modules in `6.88s`, `dist/assets/index-FOOvJQbi.js` `1,174.31 kB`, informational chunk-size warning), `TS_COUNT=0`.
- **Live Integration QA (`http://localhost:5173` + ephemeral `MongoMemoryServer` port `5000`, offline mode without live `GEMINI_API_KEY`):** Verified all 6 canonical roles (`super_admin`, `doctor`, `nurse`, `receptionist`, `accountant`, `patient`), live `403` for `nurse` on `report-summary`/`notes-summary`, live `503` offline fallback + Retry across all 5 AI triggers after fixing `aiApi.js` JSON body serialization, zero console errors, and zero secret exposure. External live Gemini API call testing is **NOT RUN** (no live key configured in local `.env`).
- **Multi-Viewport Responsive QA (`QA-010`):** Verified `AiAssistPanel` across all 7 integrated pages at `375x812` (mobile), `768x1024` (tablet), and `1280x800` (desktop) with `0px` horizontal scroll overflow and clean badge/button/alert wrapping (`503` alert + `Retry` verified at `375px` and `768px`). *(Minor pre-existing observation outside Sprint 13 scope: fixed `44px` Doctor `<select>` in `AppointmentSlotPicker` wraps long option text at `375px`/`768px`.)*


---

## Entry 16 — Mandatory Production Readiness Remediation

**Date:** 2026-12-08
**Status:** Complete (Working Tree — Pending User Commit Approval; Stage 3 Optional Polish Excluded)

### 1. Stage 1 — Environment, Cookie Topology & Storage Config (`server/`, `docs/`)
- Extended `server/src/config/env.js` and `server/src/utils/jwt.js` with `COOKIE_SAME_SITE` (`lax` default; `strict` / `none` validated, auto-enabling `secure: true` for `none`), `FILE_STORAGE_DIR` awareness, and strict `TRUST_PROXY` (`process.env.TRUST_PROXY === 'true'` only when behind an actual trusted proxy).
- Updated `server/.env.example` and `docs/14-environment-variables.md` with `COOKIE_SAME_SITE`, `FILE_STORAGE_DIR`, and `TRUST_PROXY` topology guidance.

### 2. Stage 2 — Staging Replica-Set MongoDB & Live Gemini Verification
- **Staging Replica-Set MongoDB:** Verified live connection and real multi-document transaction rollback (`session.withTransaction` intentional abort -> `TX_ROLLED_BACK=true`, `COUNT_AFTER_ABORT=0`) against configured replica-set `MONGO_URI` using an isolated temporary collection (zero HMS collections modified).
- **Live External Gemini API Smoke Test (`QA-007`):**
  - Initial probe against `gemini-2.5-flash` failed with Google API `404 NOT_FOUND` (`"models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite"`).
  - Updated default `GEMINI_MODEL` in `server/src/config/env.js`, `server/.env.example`, `docs/07-api-documentation.md`, and `docs/14-environment-variables.md` to `gemini-3.5-flash-lite`.
  - Executed live synthetic smoke tests against real Google Gemini API (`gemini-3.5-flash-lite`) in isolated `MongoMemoryServer`: all 5 endpoints (`/ai/report-summary`, `/ai/notes-summary`, `/ai/prescription-explanation`, `/ai/appointment-assistant`, `/ai/hospital-analytics`) returned **HTTP 200** with valid structured JSON + mandatory disclaimers, `nurse` received **403**, `AuditLog` (`domain: 'ai'`) recorded `5` entries with `0` PHI leakage, and zero clinical records were mutated.

### 3. Stage 4 — Release, Security, Test & Roadmap Documentation Refresh
- Updated `docs/12-deployment-guide.md`, `docs/12-security-audit.md`, `docs/12-test-report.md`, `docs/15-production-readme.md`, and `docs/09-development-roadmap.md` to reflect Sprints 1–13 accurately while keeping live external Gemini smoke testing and final stakeholder sign-off pending.
- Excluded optional Stage 3 improvements (Vite `manualChunks` / `React.lazy`, `Payments Ledger` sidebar cleanup, `AppointmentSlotPicker` select wrapping, post-logout redirect tweak) for future work per approved scope.
