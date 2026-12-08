# MediCare HMS — Security Audit Report (OWASP ASVS Reference)

**Document ID:** `12-security-audit.md`  
**Project Name:** MediCare HMS  
**Audit Date:** 2026-12-08
**Prepared By:** Senior QA Engineer & DevOps Engineer  
**Reference Standard:** OWASP Application Security Verification Standard (ASVS) v4.0.3 (Level 1 / Level 2 Baseline)  
**Scope Audited:** Complete `/client` and `/server` Modules 1–13 (Auth, Clinical EMR/Rx/Labs/Pharmacy/Admissions, Billing/Settings, Reports, and Gemini AI Suite)

---

## 1. OWASP ASVS Control Verification Matrix

| ASVS Category | Control Area | Current Implementation & Evidence | Status |
| :--- | :--- | :--- | :--- |
| **V1 Architecture** | Separate client/server & secret isolation | Separate `/client` and `/server`; zero secrets in `client/` or Vite bundle (`VITE_API_BASE_URL` only); `.gitignore` excludes `.env`. | **PASS** |
| **V2 Authentication** | Password hashing & credential strength | `bcryptjs` salted hashing (`cost=12` in dev/prod, `cost=6` in test); Zod enforces `>= 8` chars with letter + number; generic `"Invalid email or password"` error (`401`). | **PASS** |
| **V2 Authentication** | Brute-force protection | `express-rate-limit` enforced on `/api/v1/auth/login` and `/api/v1/auth/register` (`30` req / `15 min` outside test). | **PASS** |
| **V3 Session Management** | HTTP-only JWT cookies & attributes | JWT transmitted solely via `HttpOnly`, `SameSite=Lax`, `Secure` (in `production`), `Path=/` cookie (`medicare_token`). Never stored in `localStorage`. | **PASS** |
| **V3 Session Management** | Session revocation on role/status/password change | `User.tokenVersion` verified against JWT claim on every `requireAuth` request; incremented on password change, role change, and deactivation (`auth.test.js`, `users.test.js`). | **PASS** |
| **V4 Access Control** | Deny-by-default RBAC | `requireAuth` + explicit `requireRole(...)` tested across all 6 roles (`super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient`) with `401`/`403` assertions. | **PASS** |
| **V4 Access Control** | Anti-privilege-escalation & Last Admin guard | `.strict()` Zod schemas block `role`/`isActive` on `/register`, `/users/me`, and `PATCH /users/:id`; sole active `super_admin` cannot be demoted/deactivated (`409`). | **PASS** |
| **V5 Validation & Sanitization** | Schema validation, NoSQL & prototype defense | Zod validates `params`, `query`, `body`; `sanitizeRequest` strips `$`, `.`, `__proto__`, `constructor`, `prototype`; `express.json({ limit: '100kb' })`. | **PASS** |
| **V7 Error Handling & Logging** | Safe errors & immutable audit logs | Global `errorHandler` hides stack traces from clients, normalizes Mongoose errors, attaches `requestId`; `AuditLog` blocks `updateOne`/`deleteOne`. | **PASS** |
| **V8 Data Protection** | Credential & PHI projection hygiene | `User.passwordHash` `select: false`; Tier 2 clinical PHI masked from `super_admin`, `receptionist`, `accountant`; `assertClinicalPatientAccess` & strict ownership enforced across EMR/Rx/Labs/Admissions/Files. | **PASS** |
| **V13 API & Web Service** | CORS, security headers, health readiness | `helmet` active, `X-Powered-By` disabled, explicit `allowedOrigins` CORS with `credentials: true`, DB-aware `/api/v1/health`. | **PASS** |
| **V13 AI & External APIs** | Google Gemini gateway & PII stripping | `@google/genai` server-only key, `piiSanitizer` (strips direct identifiers, nested fields, free-text PII, known patient names), `18s` timeout, `20/15m` rate limit, Zod output checks, PHI-free `AUDIT_DOMAINS.AI`. *(Mocked + offline `503` verified; live key NOT RUN.)* | **PASS (Mocked & Offline)** |
| **V14 Configuration** | Dependency vulnerability audit (`npm audit`) | `/client`: **0 vulnerabilities**. `/server` (`--omit=dev`): **1 high** advisory on `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`). | **ACTION TRACKED** |

---

## 2. Dependency Vulnerability Findings (`npm audit --omit=dev`)

| Package | Workspace | Severity | Advisory | Current Mitigation | Recommended Action |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `zod <4.6.6` (`3.24.x`) | `/server` | **High** | `GHSA-mrhx-c7xc-m3w5` (memory exhaustion on oversized constrained collections) | `express.json({ limit: '100kb' })` caps payload size and array validators enforce bounded `.max(...)` limits (`<= 50` items); no compatible `3.x` patch exists (`4.6.7` is a breaking major change). | Schedule dedicated `zod@4.x` major-version upgrade + full regression test before production release. |
| All client prod deps | `/client` | **None** | `0 vulnerabilities` observed. | N/A | Maintain periodic `npm audit` checks. |

---

## 3. Security Verification Notes & Residual Risks

1. **CSRF Protection Note (`COOKIE_SAME_SITE`):** Cookie auth defaults to `COOKIE_SAME_SITE=lax`, blocking cross-site state-changing form submissions alongside strict CORS `allowedOrigins`. Only set `COOKIE_SAME_SITE=none` when cross-origin HTTPS hosting is required.
2. **Module 2–13 Verification:** All clinical IDOR checks, minor-unit billing integrity, file-proxy authorization (`StoredFile`), and Gemini `piiSanitizer` controls are verified by `67/67` backend tests and `60/60` frontend tests (`TS_COUNT=0`).
3. **Production TLS, Reverse Proxy & Storage:** Enable `TRUST_PROXY=true` **only** behind an actual trusted TLS reverse proxy, and mount a persistent volume at `FILE_STORAGE_DIR` for lab attachments.
