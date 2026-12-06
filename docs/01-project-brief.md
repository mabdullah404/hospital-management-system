# MediCare HMS — Project Brief & Problem Statement

**Document ID:** `01-project-brief.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.0  
**Status:** Draft — Pending Stakeholder Approval  
**Date:** 2026-12-06  
**Prepared By:** Senior Business Analyst  

---

## 1. Project Introduction

**MediCare HMS** is an advanced, AI-powered Hospital Management System designed to modernize and unify core clinical, administrative, and patient-facing hospital workflows within a single, secure web platform.

The system is architected as a decoupled full-stack JavaScript application consisting of:
- **Client:** React.js + Vite (JavaScript JSX), styled with Tailwind CSS and shadcn/ui.
- **Server:** Node.js + Express.js RESTful backend.
- **Database:** MongoDB with Mongoose ODM.
- **Security:** Role-Based Access Control (RBAC) backed by JWT authentication stored in HTTP-only cookies.
- **AI Capabilities:** Server-side integration with the Google Gemini API to provide assistive intelligence for clinical and operational workflows.

This document establishes the foundational business rationale, problem statement, objectives, scope boundaries, and success criteria for MediCare HMS prior to detailed requirements gathering and technical design.

---

## 2. Background

Healthcare facilities rely on tightly coordinated workflows across front-desk reception, outpatient and inpatient clinical care, diagnostics, pharmacy, billing, and hospital administration. In many small-to-mid-sized hospitals and clinics, these processes are either paper-driven or split across disconnected software tools.

Disconnected tools create data silos: patient histories are duplicated or incomplete, appointment scheduling requires manual coordination, laboratory and prescription updates are delayed, and administrators lack real-time visibility into facility operations. At the same time, modern generative AI capabilities—such as those offered by the Google Gemini API—present an opportunity to reduce clerical workload (e.g., summarizing clinical notes, organizing patient intake information, and surfacing operational insights) while keeping licensed clinicians firmly in control of medical decisions.

MediCare HMS addresses this gap by consolidating hospital operations onto a unified, role-secured platform augmented by controlled AI assistance.

---

## 3. Problem Statement

Hospitals and clinics operating with manual processes or fragmented legacy software face four interrelated challenges:

1. **Fragmented Patient & Operational Data:** Patient demographics, appointment histories, clinical notes, lab results, prescriptions, and billing records reside in separate logs or systems, leading to duplicated data entry, lost records, and incomplete context at the point of care.
2. **Scheduling & Workflow Bottlenecks:** Manual appointment booking, walk-in triage, and inter-departmental handoffs (front desk → doctor → lab/pharmacy → billing) result in long patient wait times and inefficient utilization of clinician schedules.
3. **High Administrative & Documentation Overhead:** Clinicians and administrative staff spend excessive time manually drafting, reviewing, and summarizing routine records rather than focusing on patient care.
4. **Inadequate Access Governance & Security Risks:** Paper records and ad-hoc digital spreadsheets lack granular Role-Based Access Control (RBAC), auditability, and secure session handling, increasing the risk of unauthorized access to sensitive patient data.

Without an integrated, role-secured, and AI-assisted system, healthcare providers face reduced operational efficiency, higher error rates, and suboptimal patient experiences.

---

## 4. Project Objectives

The primary objectives of MediCare HMS are to:

1. **Centralize Hospital Workflows:** Provide a unified web platform connecting patient management, scheduling, clinical encounters, diagnostics/pharmacy coordination, and billing *(exact module depth subject to stakeholder scope confirmation)*.
2. **Accelerate Workflows with Assistive AI:** Leverage the Google Gemini API (invoked strictly from the backend) to assist staff and patients with non-autonomous, human-reviewed tasks such as intake pre-screening, clinical note summarization, or report explanations.
3. **Enforce Strong Security & Privacy Controls:** Implement JWT authentication using HTTP-only cookies, strict RBAC across all API endpoints and UI views, and zero exposure of API keys or secrets.
4. **Deliver a Clean, Modular Architecture:** Build a strictly decoupled JavaScript-only client (`React + Vite + Tailwind + shadcn/ui`) and server (`Node.js + Express + MongoDB/Mongoose`) structured for maintainability and future scaling.
5. **Maintain Traceable Documentation:** Produce and approve stage-by-stage documentation inside `/docs` prior to implementation.

---

## 5. Target Users

MediCare HMS is intended for the following user personas *(final role list and permission boundaries to be confirmed in the Requirements stage)*:

| User Group | Role Summary | Primary Needs |
| :--- | :--- | :--- |
| **Hospital Administrators** | System & facility managers | Manage staff accounts and roles, configure departments/services, monitor operational metrics, and oversee billing/compliance. |
| **Doctors / Physicians** | Clinical care providers | View assigned appointments and patient medical histories, record clinical notes/prescriptions, review lab results, and use AI summarization tools. |
| **Nurses** | Clinical support staff | Record patient vitals, assist with triage and ward/inpatient care updates, and coordinate physician orders. |
| **Receptionists / Front-Desk Staff** | Intake & scheduling coordinators | Register patients, book/reschedule appointments, manage check-ins, and handle basic billing/invoices. |
| **Lab Technicians** | Diagnostic staff | Manage lab test requests, upload/enter diagnostic results, and notify ordering clinicians. |
| **Pharmacists** | Medication fulfillment staff | View digital prescriptions, dispense medications, and track medicine inventory/status. |
| **Patients** | Care recipients | Book/view appointments, access prescriptions, lab reports, and invoices, and interact with approved AI intake/assistant features. |

---

## 6. Proposed Solution

MediCare HMS will be delivered as a modular, full-stack web application featuring:

- **Decoupled Client-Server Architecture:**
  - A responsive single-page application (SPA) built with **React.js (JSX)**, **Vite**, **Tailwind CSS**, and **shadcn/ui**, delivering tailored dashboards per user role.
  - A stateless REST API built with **Node.js** and **Express.js** handling business logic, validation, RBAC enforcement, and external integrations.
- **Persistent Data Layer:**
  - **MongoDB** with **Mongoose** schemas modeling users, roles, patients, appointments, clinical records, and operational entities.
- **Authentication & Authorization:**
  - **JWT-based authentication** delivered via **HTTP-only, Secure, SameSite cookies** to mitigate XSS token theft, paired with role-based middleware on the server and protected routes on the client.
- **Server-Side AI Integration (Google Gemini API):**
  - All Gemini API requests routed through dedicated backend services using environment-stored credentials, ensuring prompts, safety guardrails, and output formatting are centrally controlled and API keys are never exposed to the client.
- **Development Data Strategy:**
  - Realistic, seeded **dummy data** used exclusively during development and testing, with clear separation from production configuration.

---

## 7. Project Benefits

- **Operational Efficiency:** Eliminates duplicate manual entry across departments and streamlines appointment-to-billing handoffs.
- **Improved Clinical Context:** Gives authorized clinicians consolidated access to patient histories, vitals, lab findings, and AI-generated summaries in one view.
- **Enhanced Patient Experience:** Reduces wait times, improves appointment visibility, and offers clearer communication around visits and reports.
- **Stronger Data Security:** Enforces least-privilege access via RBAC and protects session credentials via HTTP-only cookies.
- **Maintainability & Extensibility:** Strict JavaScript-only modular client/server separation enables independent scaling, testing, and future feature additions.

---

## 8. Project Scope

The high-level scope of MediCare HMS includes:

1. **Project Planning & Architecture Documentation (`/docs`):**
   - Business brief, functional/non-functional requirements, system architecture, database schema, API specifications, UI/UX plan, and security/AI design—approved sequentially prior to coding.
2. **Authentication & Role-Based Access Control:**
   - Secure login/logout, session management via HTTP-only JWT cookies, and role-based route/API authorization.
3. **Core Hospital Management Modules** *(exact feature set per module to be finalized in Stage 2: Requirements)*:
   - User & Staff Management
   - Patient Registration & Electronic Medical Records (EMR)
   - Appointment Scheduling & Queue/Visit Tracking
   - Clinical Encounters, Prescriptions, & Diagnostics Coordination
   - Billing & Invoicing
4. **AI-Powered Assistance (Google Gemini API):**
   - Server-side Gemini endpoints supporting bounded, human-in-the-loop clinical/operational assistance *(specific AI use cases to be confirmed by stakeholders)*.
5. **Development & Testing Support:**
   - Environment configuration templates (`.env.example`), seeded dummy data for development, and verification of all deliverables.

---

## 9. Out of Scope

To prevent scope creep and maintain quality, the following items are explicitly **out of scope** for this project phase unless formally added in a future approved revision:

1. **TypeScript Migration:** The codebase is strictly JavaScript (`.js` / `.jsx`) per project rules.
2. **Autonomous Medical Diagnosis / Prescribing:** AI features powered by Google Gemini are strictly assistive; the system will not make autonomous clinical diagnoses or replace licensed medical judgment.
3. **Hardware & Medical Device Integrations:** Direct integration with physical hospital hardware (e.g., bedside monitors, DICOM imaging PACS servers, HL7/FHIR lab analyzer interfaces) is excluded.
4. **Live Payment Gateway & Insurance Clearinghouse Processing:** Real-money credit card processing and external insurance EDI integrations are excluded during development (dummy/simulated billing workflows only).
5. **Native Mobile Applications:** iOS and Android native apps are out of scope; mobile access is addressed through responsive web design.
6. **Legacy Data Migration:** Automated ETL migration from third-party legacy hospital databases is excluded unless separately scoped.

---

## 10. Success Criteria

MediCare HMS will be considered successful upon meeting the following criteria:

1. **Documentation & Stage Gate Compliance:** All planning and design documents in `/docs` are reviewed and approved sequentially before application code is written.
2. **Architectural Compliance:**
   - Client and server are cleanly separated in modular JavaScript (zero TypeScript files).
   - Technology stack strictly uses React + Vite + Tailwind + shadcn/ui (client) and Node.js + Express + MongoDB/Mongoose + Google Gemini API (server).
3. **Security & Privacy Verification:**
   - Authentication uses JWT in HTTP-only cookies.
   - Unauthorized or cross-role access attempts are consistently rejected by server-side RBAC middleware.
   - Zero API keys, database URIs, or JWT secrets are committed to version control or exposed to the browser.
4. **Functional Completeness:** All approved core HMS workflows and Gemini AI features operate end-to-end without critical defects using development dummy data.
5. **Verification:** Every deliverable is tested and verified before being marked complete.

---

## Assumptions

The following assumptions were made while preparing this Project Brief and must be validated during the next planning stage:

1. **Single-Facility Deployment (Initial Release):** MediCare HMS is initially scoped for a single hospital or clinic instance rather than a multi-tenant SaaS platform serving multiple independent hospital organizations.
2. **Role Set:** The seven user groups listed in Section 5 (Admin, Doctor, Nurse, Receptionist, Lab Technician, Pharmacist, Patient) represent the expected roles; some roles may be merged or expanded upon stakeholder feedback.
3. **Patient Portal Access:** Patients will be able to log into a patient-facing portal (either via self-registration or staff-provisioned credentials).
4. **AI as Human-in-the-Loop Support:** All Google Gemini API outputs (summaries, triage suggestions, explanations) will include appropriate disclaimers and require human review rather than acting as automated medical directives.
5. **Development Environment:** Initial development and verification will run locally using development MongoDB instances, dummy seed data, and a developer-provided Google Gemini API key stored in server environment variables.
6. **Regulatory Baseline:** While full formal HIPAA/GDPR legal certification is outside a development build's scope, the system will follow security best practices (encrypted transport readiness, hashed passwords, HTTP-only cookies, RBAC, and secret hygiene).

---

## Unresolved Questions (For Stakeholder Review)

Before proceeding to the next planning stage (Requirements Specification), please clarify:

1. **Exact User Roles:** Which of the seven listed roles are required for v1, and do you need a separate `Super Admin` vs. `Hospital Admin`?
2. **Module Prioritization:** Are Pharmacy Inventory and Inpatient/Bed Management required in v1, or should v1 focus on Outpatient/EMR, Appointments, Diagnostics, and Billing?
3. **Specific Gemini AI Features:** Which exact AI workflows should be built (e.g., patient symptom pre-screening chatbot, doctor consultation note summarizer, patient-friendly lab report explainer, admin analytics assistant)?
4. **Patient Onboarding:** Should patients register themselves online, or should receptionists/admins create patient accounts?
5. **Multi-Branch vs. Single-Branch:** Will the hospital operate as a single facility or multiple branches?
