# MediCare HMS — System Architecture Document

**Document ID:** `05-system-architecture.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.2  
**Status:** Reconciled — Updated per Stakeholder Final Implementation Decisions  
**Date:** 2026-12-06  
**Prepared By:** Senior Software Architect  
**References:** [01-project-brief.md](./01-project-brief.md), [02-software-requirements.md](./02-software-requirements.md), [03-roles-permissions.md](./03-roles-permissions.md), [04-user-journeys-use-cases.md](./04-user-journeys-use-cases.md)

> **Revision Note (v1.2):** Finalized **Recharts** for Reports & AI Hospital Analytics charting in `/client`, enforced **integer minor-unit monetary architecture (`amountMinor` + `currencyCode` + `HospitalSettings.minorUnitDigits`)** across server calculations and UI currency formatting helpers (zero floating-point money storage), and locked `User.permissions.canPublishLabResults` (`false` default, `super_admin`-only, backend-enforced). Builds on v1.1.

---

## 1. High-Level Architecture

MediCare HMS follows a **decoupled 3-tier modular architecture** written strictly in **JavaScript (`.js` / `.jsx`)** with clear separation between the presentation client, RESTful API backend, and persistence/external AI services.

### Core Architectural Components
1. **Client Tier (`/client`):** Single-Page Application (SPA) built with **React.js + Vite (JSX)**, **Tailwind CSS**, and **shadcn/ui**. Responsible exclusively for UI rendering, client-side form UX validation, role-based navigation visibility, and authenticated API consumption.
2. **Application Tier (`/server`):** Modular **Node.js + Express.js** REST API server. Owns all business logic, JWT HTTP-only cookie authentication, RBAC & record-ownership enforcement, input sanitization, simulated billing calculations, file access gating, and server-side Google Gemini integration.
3. **Data & External Services Tier:**
   - **MongoDB + Mongoose ODM:** Primary document database storing users, patients, appointments, vitals, clinical encounters, prescriptions, lab orders, admissions/beds, invoices, and audit logs.
   - **Google Gemini API:** External generative AI service invoked strictly from the backend AI gateway service.
   - **File Storage Provider:** Abstracted storage adapter supporting private local disk storage in development and S3-compatible object storage in production.

### High-Level System Diagram

```mermaid
flowchart TB
    User["Hospital Staff & Patients (Web Browser)"] --> Client["React.js + Vite SPA (Tailwind CSS + shadcn/ui)"]

    subgraph Server["Node.js + Express.js Backend (/server)"]
        CORS["CORS, Helmet & Rate Limiters"]
        AuthMW["Auth & RBAC Middleware (HttpOnly JWT)"]
        Controllers["REST Controllers & Input Validators"]
        Services["Domain Services (EMR, Scheduling, Admission, Billing, Audit)"]
        AIGateway["Gemini AI Gateway (PII Stripper + Prompt Guard)"]
        StorageAdapter["File Storage Adapter"]
        PaymentAdapter["Simulated Billing & Payment Engine"]
    end

    Client -- "HTTPS / JSON REST + HttpOnly Cookies" --> CORS
    CORS --> AuthMW
    AuthMW --> Controllers
    Controllers --> Services
    Services --> AIGateway
    Services --> StorageAdapter
    Services --> PaymentAdapter

    Services -- "Mongoose ODM" --> MongoDB[("MongoDB Database")]
    AIGateway -- "HTTPS + Server GEMINI_API_KEY" --> Gemini["Google Gemini API"]
    StorageAdapter -- "Private Read / Write" --> FileStore[("Local Dev Disk / Cloud Object Storage")]
```

---

## 2. Client-Server Architecture

### 2.1 Strict Physical & Logical Decoupling
- `/client` and `/server` reside as independent top-level directories, each with its own `package.json`, environment configuration, lint rules, and startup/build scripts.
- **Zero Direct DB or Secret Access in Client:** The React client never imports Mongoose, database strings, or `GEMINI_API_KEY`. Only non-sensitive public configuration (such as `VITE_API_BASE_URL`) may exist in client environment variables.
- **Cookie-Based Cross-Origin / Proxied Communication:**
  - Every API request from the React HTTP client sets `credentials: 'include'` (or Axios `withCredentials: true`) so the browser automatically attaches the `HttpOnly` JWT cookie.
  - Express configures CORS with an explicit origin allowlist (`CLIENT_URL`) and `credentials: true` (never wildcard `*` when credentials are enabled).
  - In local development, Vite's dev server proxy (e.g., forwarding `/api` to the Express port) or explicit `localhost` CORS origin avoids third-party cookie blocking.

### 2.2 Client Modular Structure (`/client`)
- `src/app/` — Application shell, providers (AuthContext, Theme, Toast/Notifications).
- `src/routes/` — Route definitions and `ProtectedRoute` / `RoleRoute` UX guards.
- `src/services/` — Centralized HTTP client wrapper and domain API modules (`authApi`, `patientApi`, `appointmentApi`, `aiApi`, `billingApi`, etc.).
- `src/pages/` — Role-specific dashboards and module screens.
- `src/components/` — Reusable domain widgets, **Recharts** analytics charts, and `components/ui/` for shadcn/ui primitives.
- `src/hooks/` — Custom React hooks for data fetching, debounced search, and permissions helpers.
- `src/utils/` — Date formatting, status badge mappers, integer minor-unit currency conversion/display formatting (`formatMinorMoney`, `parseMajorToMinor`), and client-side form schemas.

### 2.3 Client-Server Interaction Diagram

```mermaid
flowchart LR
    UI["Role-Scoped React Views"] --> Hooks["Domain Hooks & Context"]
    Hooks --> ApiClient["Central HTTP Client (credentials: include)"]
    ApiClient -- "REST Request + HttpOnly Cookie" --> Express["Express API (/api/*)"]
    Express -- "JSON Envelope + HttpOnly Set-Cookie" --> ApiClient
    ApiClient -- "401 Interceptor" --> LoginRedirect["Clear Memory Auth State -> /login"]
    ApiClient -- "200 / 201 Data" --> UI
```

---

## 3. Backend Layer Architecture

The Express server uses a **5-layer modular architecture** organized by responsibility so business logic stays independent of HTTP transport and Mongoose internals.

### 3.1 Layer Responsibilities

| Layer | Directory | Responsibility | Prohibited Actions |
| :--- | :--- | :--- | :--- |
| **1. Routes** | `/server/src/routes` | Define REST endpoints, attach auth/RBAC/validation/rate-limit middleware, bind controller handlers. | No DB queries, no business logic, no direct response formatting. |
| **2. Middlewares** | `/server/src/middlewares` | JWT cookie verification, DB user status/version check, role allowlist guard, DTO validation, NoSQL sanitization, error handling. | No domain workflow orchestration. |
| **3. Controllers** | `/server/src/controllers` | Extract validated params/body/actor (`req.user`), call service methods, return standardized JSON responses (`200`, `201`). | No direct Mongoose queries; no leaking raw errors. |
| **4. Services** | `/server/src/services` | Enforce domain rules (slot conflict checks, bed locking, billing totals, state transitions), ownership checks, DTO field masking, Gemini calls, audit writes. | No `req`/`res` Express objects passed into services. |
| **5. Models** | `/server/src/models` | Mongoose schemas, field validation, indexes, `select: false` security projections, schema relationships. | No HTTP concerns or external API calls. |

### 3.2 Cross-Cutting Modules
- `/server/src/config` — Environment loader & validation (fail-fast on missing `MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`), DB connector, CORS & cookie options.
- `/server/src/errors` — Custom `AppError` classes and centralized Express error handler.
- `/server/src/utils` — Pagination builder, MRN/Invoice ID generators, PII redaction helpers, logger.
- `/server/src/seeds` — Synthetic dummy data seed scripts for development only (`SC-006`).

### 3.3 Backend Request Processing Pipeline

```mermaid
flowchart TD
    Req["Incoming HTTP Request"] --> SecMW["Security Middlewares (Helmet, CORS, CookieParser, Sanitizer)"]
    SecMW --> Router["Domain Router (/api/appointments, /api/encounters, etc.)"]
    Router --> AuthCheck["Auth + Role Middleware (requireAuth, requireRole)"]
    AuthCheck --> ValMW["Request Validator Middleware (Params, Query, Body)"]
    ValMW --> Controller["Domain Controller"]
    Controller --> Service["Domain Service (Business Rules + Ownership + Masking)"]
    Service --> Model["Mongoose Model"]
    Model --> DB[("MongoDB")]
    Service -. "Optional" .-> Ext["Gemini AI Gateway / Storage / Payment Adapter"]
    Service --> Controller
    Controller --> Res["Standardized JSON Response"]
```

---

## 4. Authentication Flow

MediCare HMS uses **JWT Authentication stored exclusively in HTTP-only cookies**, paired with a lightweight **tokenVersion** check to allow immediate session revocation when an account is deactivated or its role changes.

### 4.1 Token & Cookie Design
- **JWT Claims:** `{ sub: userId, role, tokenVersion, iat, exp }` — minimal non-sensitive claims.
- **Cookie Flags:**
  - `httpOnly: true` (inaccessible to `document.cookie` / XSS scripts)
  - `sameSite: 'lax'` (or `'strict'` when client and API share site; `'none'` + `secure: true` only if deployed cross-site over HTTPS)
  - `secure: true` in production (`NODE_ENV === 'production'`)
  - `path: '/'`
  - Bounded `maxAge` matching JWT expiration.
- **Password Verification:** Stored via `bcrypt` or `argon2` salted hashes (`passwordHash` has `select: false` in Mongoose).

### 4.2 Authentication Sequence Diagram

```mermaid
sequenceDiagram
    actor User
    participant Client as React SPA
    participant API as Express Auth & Middleware
    participant DB as MongoDB

    Note over User,DB: 1. Login Flow
    User->>Client: Enter email & password
    Client->>API: POST /api/auth/login (credentials: include)
    API->>DB: Find user by email (+passwordHash)
    DB-->>API: User record
    API->>API: Verify password hash & isActive === true
    API->>API: Sign JWT (sub, role, tokenVersion)
    API-->>Client: 200 OK + Set-Cookie (HttpOnly JWT) + safe user DTO

    Note over User,DB: 2. Session Restoration & Protected Request
    Client->>API: GET /api/auth/me (browser sends HttpOnly cookie)
    API->>API: Verify JWT signature & expiry
    API->>DB: Load user (isActive, role, tokenVersion)
    DB-->>API: Active user & matching tokenVersion
    API-->>Client: 200 OK + safe user profile

    Note over User,DB: 3. Immediate Revocation on Role Change / Deactivation
    API->>DB: Super Admin updates role or isActive=false (increments tokenVersion)
    Client->>API: Subsequent request with old cookie
    API->>DB: tokenVersion mismatch or isActive === false
    API-->>Client: 401 Unauthorized + Clear-Cookie

    Note over User,DB: 4. Logout Flow
    User->>Client: Click Logout
    Client->>API: POST /api/auth/logout
    API-->>Client: 200 OK + Clear-Cookie
    Client->>Client: Reset AuthContext & redirect to /login
```

---

## 5. RBAC Architecture

Authorization is enforced across **four coordinated defense layers** matching [03-roles-permissions.md](./03-roles-permissions.md):

1. **Layer 1 — Route Role Guard (`requireRole`):** Express middleware validates `req.user.role` against the endpoint's explicit allowlist (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`). Default is deny (`403 Forbidden`).
2. **Layer 2 — Service Ownership & Relationship Guard:**
   - `patient`: Queries and mutations automatically inject `patientId = req.user.patientId`.
   - `doctor`: Encounter/prescription writes verify `authorDoctorId === req.user.doctorId`; EMR reads verify care assignment.
   - `nurse`: Vitals and triage actions verify active care/queue context.
   - `accountant` / `receptionist`: Restricted strictly from clinical encounter/vitals/lab-finding services.
3. **Layer 3 — Role-Aware Field Projection (DTO Masking):**
   - Shared resources (such as Patient profile or Invoices) pass through role-specific projection functions in the service layer so clinical PHI is stripped for `accountant`, `receptionist`, and `super_admin`.
4. **Layer 4 — Client UX Route & Component Guards:**
   - React `RoleRoute` wrapper and sidebar menu builder render only authorized pages/actions for the authenticated role, preventing accidental navigation while relying on the backend for real enforcement.

### RBAC Enforcement Flow

```mermaid
flowchart TD
    Req["Authenticated Request (req.user attached)"] --> RouteGuard{"Role in Route Allowlist?"}
    RouteGuard -- "No" --> Deny403["403 Forbidden (Audit Logged)"]
    RouteGuard -- "Yes" --> ScopeInject["Service Injects Role Scope (e.g., patientId / doctorId)"]
    ScopeInject --> OwnCheck{"Resource Exists & Ownership Valid?"}
    OwnCheck -- "No" --> DenyOwn["403 Forbidden or 404 Not Found"]
    OwnCheck -- "Yes" --> StateCheck{"Valid Lifecycle State Transition?"}
    StateCheck -- "No" --> Conflict409["409 Conflict (Immutable / Invalid Transition)"]
    StateCheck -- "Yes" --> MaskDTO["Apply Role-Specific Field Projection / PHI Mask"]
    MaskDTO --> Success["Return Scoped Safe Payload"]
```

---

## 6. AI Integration Architecture (Google Gemini API)

The Google Gemini API operates strictly as a **server-side assistive intelligence layer** (`SC-005`, `SC-008`), decoupled behind a dedicated backend `ai.service.js` / Gemini Gateway.

### 6.1 Architectural Safeguards & 5 AI Capabilities
- **5 Approved AI Endpoints:**
  1. **Medical Report Summarizer** (`/api/v1/ai/report-summary` — `doctor`)
  2. **Doctor Notes Summarizer** (`/api/v1/ai/notes-summary` — `doctor`)
  3. **Prescription Explanation** (`/api/v1/ai/prescription-explanation` — `patient` own, `doctor`)
  4. **AI Appointment Assistant** (`/api/v1/ai/appointment-assistant` — `patient`, `receptionist`)
  5. **AI Hospital Analytics** (`/api/v1/ai/hospital-analytics` — strictly `super_admin` and `accountant`, using **aggregated, non-identifiable data only**)
- **Zero Client Exposure:** `GEMINI_API_KEY` is loaded only on the Express server. The React client interacts exclusively with `/api/v1/ai/*` endpoints.
- **Resource-First Authorization:** Clinical/patient AI endpoints accept target resource IDs (`patientId`, `labOrderId`, `prescriptionId`) and verify ownership and role permissions before loading records.
- **PII Stripping Layer (`piiSanitizer`):** Direct personal identifiers (name, MRN, phone, email, address, DOB) are stripped before clinical Gemini calls; **AI Hospital Analytics** transmits only numerical facility totals/rates with zero patient or staff identifiers.
- **Doctor Review & Disclaimers:** Every clinical AI response includes a mandatory `"Requires Doctor Review — Assistive AI Only"` flag/disclaimer.
- **Rate Limiting & Timeout Isolation:** Dedicated per-user rate limiter, `15–20s` timeout, and `503` graceful fallback ensuring core HMS workflows stay 100% operational.

### 6.2 Gemini AI Request Sequence

```mermaid
sequenceDiagram
    actor User as Doctor / Patient / Receptionist
    participant Client as React UI
    participant AIAPI as Express /api/ai/*
    participant Guard as Auth + RBAC + RateLimit
    participant DB as MongoDB
    participant Strip as PII Stripper & Prompt Builder
    participant Gemini as Google Gemini API

    User->>Client: Trigger AI Action (e.g., Summarize / Explain)
    Client->>AIAPI: POST /api/ai/... (with resourceId, HttpOnly Cookie)
    AIAPI->>Guard: Verify JWT, Role, AI Rate Limit
    Guard->>DB: Verify ownership & fetch bounded clinical/lab data
    DB-->>Strip: Return domain record
    Strip->>Strip: Remove name, MRN, phone, DOB, address
    Strip->>Gemini: Generate content (timeout 15-20s, server GEMINI_API_KEY)
    alt Gemini Responds
        Gemini-->>Strip: Generated text
        Strip-->>AIAPI: Format output + mandatory medical disclaimer
        AIAPI->>DB: Write non-PHI AI audit metadata (status, latency, actor)
        AIAPI-->>Client: 200 OK (assistive output + disclaimer)
    else Timeout or Provider Error
        Gemini-->>AIAPI: Error / Timeout
        AIAPI->>DB: Write failure audit metadata
        AIAPI-->>Client: 503 Graceful Fallback ("AI assistant temporarily unavailable")
    end
```

---

## 7. File Storage Architecture

MediCare HMS activates the **Storage Adapter Pattern** in **v1** to support secure **PDF and image (`PNG`/`JPEG`) uploads for Lab Reports** while keeping business services decoupled from storage backends.

### 7.1 Storage Design
- **Abstract Interface (`storage.service.js`):** Exposes `saveFile`, `getFileStream`, and `deleteFile` operations.
  - **Development Adapter (`localStorageProvider`):** Stores files outside `/public` in a private server directory (`/server/storage/private`), ignored by Git (`.gitignore`). Files are **never** exposed via `express.static`.
  - **Production-Ready Adapter (`objectStorageProvider`):** Designed to swap cleanly to S3-compatible / GCS private bucket storage via environment configuration (`STORAGE_DRIVER=local|s3`).
- **Metadata in MongoDB:** File records store `storageKey`, `originalNameSanitized`, `mimeType`, `sizeBytes`, `uploadedBy`, `linkedResourceType`, `linkedResourceId`, and `patientId`.

### 7.2 Upload & Download Security Controls
1. **Upload Validation:** Enforce strict MIME + magic-byte checks (e.g., `application/pdf`, `image/jpeg`, `image/png`), maximum file size (e.g., `5 MB`), and UUID-generated storage filenames to prevent path traversal (`../`) and executable uploads.
2. **Authenticated Download Proxy:** All file downloads flow through `GET /api/files/:fileId`, passing `requireAuth` → `requireRole` → `requireOwnership` (e.g., `Patient` can only download files linked to their own published lab orders) before streaming with `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment`.

### 7.3 File Storage Diagram

```mermaid
flowchart LR
    Upload["Authorized Upload (PDF / PNG / JPG)"] --> MulterGuard["Size <= 5MB + MIME & Magic-Byte Check"]
    MulterGuard --> UUID["Assign UUID Key + Store Metadata in MongoDB"]
    UUID --> Adapter{"STORAGE_DRIVER"}
    Adapter -- "dev" --> LocalDisk["Private Local Disk (/server/storage/private)"]
    Adapter -- "prod" --> CloudObj["Private Object Storage Bucket"]

    Download["GET /api/files/:id"] --> Gate["Auth + RBAC + Ownership Check"]
    Gate -- "Authorized" --> Stream["Stream File with nosniff & attachment headers"]
```

---

## 8. Payment Architecture

Per `SC-009` and [04-user-journeys-use-cases.md](./04-user-journeys-use-cases.md), v1 uses **simulated billing and payment workflows** with development dummy pricing data while maintaining enterprise-grade ledger integrity and future gateway readiness.

### 8.1 Architectural Principles
- **Server-Authoritative Integer Minor-Unit Totals & Configurable Rules:** Monetary values are **never** stored as floating-point decimal numbers. `ServiceCatalog` and `Medication` store `unitPrice: { amountMinor, currencyCode }`; `HospitalSettings` configures `currencyCode`, `currencySymbol`, `minorUnitDigits` (`0`, `2`, or `3` based on ISO currency), `defaultTaxRatePercent`, and `allowPartialPaymentDischarge`. Invoice line totals, discounts, integer-rounded tax totals (`Math.round`), `totalAmountMinor`, `amountPaidMinor`, and `balanceDueMinor` execute purely in integer minor units to prevent floating-point drift on partial payments.
- **Immutable Transaction Append Model:** Invoices maintain integer `totalAmountMinor`, `amountPaidMinor`, `balanceDueMinor`, `currencyCode`, `minorUnitDigits`, `status`, and an append-only collection of `PaymentTransaction` entries (`Payment`, `Refund`, `Adjustment`) storing positive integer `amountMinor` and matching `currencyCode`.
- **UI Conversion & Display Rule:** Client inputs parse currency strings deterministically to integer minor units using `HospitalSettings.minorUnitDigits` without binary float multiplication errors; display components format `amountMinor / (10 ** minorUnitDigits)` using `currencySymbol` / `Intl.NumberFormat`.
- **Role Partitioning:**
  - `Receptionist`: May generate visit invoices from catalog items and record simulated front-desk payments (`Cash`, `Card_Sim`, `Insurance_Sim`).
  - `Accountant`: Full control over `Draft` invoices, adjustments, `Void` operations, `Refunded` transactions, discharge billing clearance, and financial reports.
- **Gateway Adapter Boundary:** `paymentGateway.adapter.js` wraps simulated payment confirmation today so a real gateway (e.g., Stripe Checkout + signed Webhook verification) can be introduced post-v1 without altering core Invoice/Ledger controllers.

### 8.2 Payment & Ledger Architecture Diagram

```mermaid
flowchart TD
    Staff["Receptionist or Accountant"] --> InvAPI["/api/invoices & /api/finance"]
    InvAPI --> RoleRule{"Action Allowed for Role?"}
    RoleRule -- "Receptionist: Issue / Collect" --> CatalogLookup["Fetch Authoritative Fees from ServiceCatalog"]
    RoleRule -- "Accountant: Adjust / Void / Refund / Report" --> LedgerSvc["Billing & Ledger Service"]
    CatalogLookup --> LedgerSvc
    LedgerSvc --> PayAdapter["Payment Adapter (Simulated v1 Engine)"]
    PayAdapter --> TxLog["Append Immutable Payment / Refund Record"]
    TxLog --> UpdateInv["Recalculate amountPaidMinor, balanceDueMinor & Invoice Status"]
    UpdateInv --> MongoDB[("MongoDB: Invoices & Transactions")]
    LedgerSvc -. "Discharge Clearance Event" .-> AdmissionSvc["Inpatient Admission Gate"]
```

---

## 9. Error Handling Strategy

MediCare HMS enforces a **centralized, fail-closed error strategy** across backend and frontend layers.

### 9.1 Backend Error Handling
- **Typed Domain Errors (`AppError`):**
  - `ValidationError` (`400`) — Invalid DTOs, malformed ObjectIds, invalid state transitions.
  - `AuthenticationError` (`401`) — Missing, expired, or revoked HTTP-only JWT cookie; bad login credentials.
  - `AuthorizationError` (`403`) — RBAC denial or IDOR ownership mismatch.
  - `NotFoundError` (`404`) — Missing entity (also usable when hiding unauthorized resource existence if configured).
  - `ConflictError` (`409`) — Double-booked appointment slot, occupied bed, duplicate email/MRN, immutable finalized record edit.
  - `RateLimitError` (`429`) — Auth brute-force or Gemini AI quota throttle triggered.
  - `ExternalServiceError` (`503`) — Google Gemini API timeout/failure.
- **Async Wrapper + Global Error Middleware:** All async route handlers forward errors to a single Express error middleware `(err, req, res, next)`.
- **Mongoose Error Normalization:** Automatically maps `CastError` → `400`, `ValidationError` → `400`, and Mongo duplicate key (`code: 11000`) → `409`.
- **Consistent Response Envelope:**
  - Success: `{ success: true, data, meta? }`
  - Failure: `{ success: false, error: { code, message, details? }, requestId }`
- **Zero Secret Leakage:** Stack traces and internal query/AI SDK errors are logged server-side (with PII/secret redaction) and stripped from client responses in production.

### 9.2 Frontend Error Handling
- **HTTP Interceptor:** Automatically handles `401` by clearing in-memory auth state and redirecting to `/login`; displays non-intrusive toast/alert feedback for `400`/`403`/`409`/`429`.
- **AI Graceful Degradation:** AI panels isolate `503`/`429` errors locally within the AI widget so Doctors and Patients can continue using clinical/EMR views unimpeded.
- **React Error Boundaries:** Wrap major layout/module subtrees to catch unexpected render errors cleanly with a safe recovery option.

---

## 10. Security Architecture

MediCare HMS implements **Defense-in-Depth** across every architectural boundary:

```mermaid
flowchart TB
    L1["1. Transport & Edge: HTTPS (Prod), Strict CORS (credentials: true), Helmet Security Headers"]
    L2["2. Abuse & Session: Auth/AI Rate Limiters, HttpOnly + SameSite JWT Cookies, tokenVersion Revocation"]
    L3["3. Authorization: Deny-by-Default RBAC + Record Ownership + Immutable State Guards"]
    L4["4. Input & Data: Schema Validation, NoSQL Operator Sanitization, Bcrypt/Argon2 Passwords, Role DTO Masking"]
    L5["5. AI & Secrets: Server-Only GEMINI_API_KEY, PII Stripping, .env Excluded from Git, Synthetic Dev Data Only"]

    L1 --> L2 --> L3 --> L4 --> L5
```

### Key Security Controls Matrix

| Control Area | Implementation Strategy |
| :--- | :--- |
| **Session & Token Security** | JWT stored solely in `HttpOnly`, `SameSite` cookie (`Secure` in prod); `tokenVersion` check invalidates revoked/demoted sessions immediately. |
| **Password Security** | Adaptive salted hashing (`bcrypt`/`argon2`); `passwordHash` excluded by default (`select: false`); strong password validation on creation/change. |
| **Access Control** | 6-role least-privilege RBAC (`03-roles-permissions.md`) + service-layer ownership filters + cross-role PHI field masking. |
| **Injection & Payload Defense** | Server-side schema validation on all inputs; NoSQL `$` / `.` key sanitization; strict JSON body size limits; Mongoose parameterized queries. |
| **AI Privacy & Secret Safety** | `GEMINI_API_KEY`, `JWT_SECRET`, and `MONGO_URI` kept strictly in server `.env`; `.env` gitignored; direct PII stripped before Gemini calls. |
| **File Upload Defense** | Private storage outside static web root; MIME + magic-byte validation; UUID filenames; authenticated RBAC-gated download stream. |
| **Auditability** | Append-only `AuditLog` capturing logins, failed auth/RBAC denials, role/status changes, invoice voids/refunds, and AI usage metadata. |

---

## Assumptions

1. **Modular Monolith Backend (v1):** The Express backend is a single modular monolith (`/server`) structured cleanly by domain layers.
2. **Single-Cookie JWT + DB Status Check:** Implemented and verified (`HttpOnly`, `SameSite=Lax`, `Secure` in prod, `tokenVersion` revocation).
3. **Integer Minor-Unit Simulated Payments (v1):** Billing/payment engine uses `ServiceCatalog`, configurable `HospitalSettings`, and strict integer `amountMinor` + `currencyCode` storage/math (zero floats).
4. **Private Local Storage Default for Dev:** Lab PDF/image uploads use `/server/storage/private` via `localStorageProvider` in development, abstracted behind `storage.service.js`.
5. **Standard Libraries:** `Zod` (JavaScript) is used on `/server` (already implemented in Foundation + Module 1), and **Recharts** is used on `/client` for Reports & AI Hospital Analytics visualizations.

---

## Remaining Unresolved Questions

None — all system architecture decisions are finalized and ready for implementation upon user approval.
