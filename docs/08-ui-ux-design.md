# MediCare HMS — UI/UX Design Specification

**Document ID:** `08-ui-ux-design.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.2  
**Status:** Reconciled — Updated per Stakeholder Final Implementation Decisions  
**Date:** 2026-12-06  
**Prepared By:** Senior UI/UX Designer  
**References:** [01-project-brief.md](./01-project-brief.md), [02-software-requirements.md](./02-software-requirements.md), [03-roles-permissions.md](./03-roles-permissions.md), [04-user-journeys-use-cases.md](./04-user-journeys-use-cases.md), [07-api-documentation.md](./07-api-documentation.md)

> **Revision Note (v1.2):** Confirmed **Recharts** for Reports and AI Hospital Analytics charts, standardized `InvoiceLedgerCard` & financial inputs on **integer minor-unit (`amountMinor` + `currencyCode`) conversion & formatting** via `HospitalSettings.minorUnitDigits`, and added Super Admin per-nurse `canPublishLabResults` UI toggle in `Staff & Roles`. Builds on v1.1.

---

## Visual Identity Overview

MediCare HMS uses a **clean Blue & White Healthcare SaaS aesthetic** built on Tailwind CSS and shadcn/ui primitives. The interface prioritizes clinical calm, zero visual clutter, clear role boundaries, high contrast for rapid scanning during busy hospital shifts, and explicit safety badges around assistive Google Gemini AI features.

---

## 1. Public Website Sitemap

The public-facing website serves prospective and returning patients before authentication, routing authenticated users directly into their role-scoped `/app/*` workspace.

### 1.1 Sitemap Diagram

```mermaid
flowchart TD
    Root["/ (MediCare HMS Public Home)"] --> Depts["/departments (Clinical Specialties)"]
    Root --> Doctors["/doctors (Doctor Directory & Schedules)"]
    Root --> Services["/services (Hospital Care & Diagnostics Overview)"]
    Root --> About["/about (Facility & AI Safety Commitment)"]
    Root --> Contact["/contact (Location, Emergency Info & Hours)"]
    Root --> Login["/login (Unified Staff & Patient Sign In)"]
    Root --> Register["/register (Patient Self-Registration - Provisional)"]

    Doctors --> BookCTA["Book Appointment CTA -> /login or /app/patient/book"]
    Login --> RoleRouter{"Authenticated Role Redirect"}
    RoleRouter -- "super_admin" --> AdminApp["/app/admin"]
    RoleRouter -- "doctor" --> DoctorApp["/app/doctor"]
    RoleRouter -- "receptionist" --> RecepApp["/app/receptionist"]
    RoleRouter -- "nurse" --> NurseApp["/app/nurse"]
    RoleRouter -- "accountant" --> AccApp["/app/accountant"]
    RoleRouter -- "patient" --> PatientApp["/app/patient"]
```

### 1.2 Public Landing Page Wireframe (`/`)

```text
+-----------------------------------------------------------------------------------+
| [MediCare+]   Home   Departments   Doctors   Services   Contact   [Sign In] [Book]|
+-----------------------------------------------------------------------------------+
|  HERO (Clean White Canvas + Soft Blue Gradient Accent #EFF6FF)                    |
|  "Modern, Secure Hospital Care Powered by Intelligent Workflows"                  |
|  Subtext: Book appointments, view digital reports & track care in one portal.     |
|  [ Book an Appointment (Primary Blue) ]   [ Explore Doctors (Outline) ]           |
+-----------------------------------------------------------------------------------+
|  QUICK HIGHLIGHTS (3-Column White Cards on #F8FAFC)                               |
|  [1. Instant Scheduling]   [2. Unified Digital EMR]   [3. AI Report Explanations] |
+-----------------------------------------------------------------------------------+
|  FEATURED DEPARTMENTS & DOCTORS PREVIEW (4-Column Grid)                           |
|  [Cardiology]   [General Medicine]   [Pediatrics]   [Diagnostics & Lab]           |
+-----------------------------------------------------------------------------------+
|  FOOTER: Hospital Hours | Emergency Contact | Privacy & AI Non-Diagnostic Notice  |
+-----------------------------------------------------------------------------------+
```

---

## 2. Admin Dashboard (`super_admin` — `/app/admin`)

**Design Goal:** Facility governance, staff provisioning, catalog administration, and security audit visibility with **zero clinical PHI exposure**.

### Wireframe
```text
+--------------------+--------------------------------------------------------------+
| MediCare HMS       | Search staff or audit logs...            [SA] Super Admin  |
| [Super Admin]      +--------------------------------------------------------------+
|                    |  Facility Governance Overview               [+ Add Staff]    |
| > Overview         |  +--------------+ +--------------+ +------------+ +--------+ |
|   Staff & Roles    |  | Active Staff | | Today Appts  | | Bed Occup. | | Billing| |
|   Departments      |  |     48       | |     124      | |   78%      | | $14.2k | |
|   Wards & Beds     |  +--------------+ +--------------+ +------------+ +--------+ |
|   Service Catalog  |                                                              |
|   Pharmacy Catalog |  +----------------------------+ +--------------------------+ |
|   Reports          |  | Staff & Role Distribution  | | Recent Security Audits   | |
|   Audit Logs       |  | Doctors: 14 | Nurses: 18   | | [SUCCESS] Role Updated   | |
|                    |  | Recep: 6    | Acct: 4      | | [DENIED]  403 Probe      | |
|   My Profile       |  | [Manage Staff Table ->]    | | [View Full Audit Log ->] | |
|   Logout           |  +----------------------------+ +--------------------------+ |
+--------------------+--------------------------------------------------------------+
```
- **Primary Widgets:** Role count KPIs, Staff CRUD drawer (assigns single canonical role), Department/Ward/Bed configuration tabs, Service Fee Catalog manager, Audit Log filterable table.

---

## 3. Doctor Dashboard (`doctor` — `/app/doctor`)

**Design Goal:** Clinical efficiency—see triaged patients immediately, inspect consolidated EMR + vitals + labs, author notes/prescriptions, and optionally invoke Gemini AI summarization.

### Wireframe
```text
+--------------------+--------------------------------------------------------------+
| MediCare HMS       | Search assigned patient / MRN...        [DR] Dr. A. Rahman   |
| [Doctor]           +--------------------------------------------------------------+
|                    |  Good morning, Dr. Ayesha Rahman (Cardiology)                |
| > Dashboard        |  +--------------+ +--------------+ +------------+ +--------+ |
|   My Appointments  |  | Today Slots  | | Ready Queue  | | Draft Notes| | Inptnt | |
|   Patient EMR      |  |     16       | |   3 Waiting  | |     2      | |   4    | |
|   Encounters       |  +--------------+ +--------------+ +------------+ +--------+ |
|   Prescriptions    |                                                              |
|   Lab Orders       |  +----------------------------------+ +--------------------+ |
|   Inpatients       |  | Today's Patient Queue            | | Gemini AI Summary  | |
|   My Schedule      |  | 09:00 Tariq Hasan [Ready] [Start]| | [Assistive Only]   | |
|                    |  | 09:20 Sara Ali    [In Triage]    | | Select patient to  | |
|   My Profile       |  | 09:40 Omar Khan   [Scheduled]    | | summarize last 5   | |
|   Logout           |  +----------------------------------+ | encounters & labs. | |
|                    |                                       | [Generate Summary] | |
+--------------------+---------------------------------------+--------------------+
```
- **Clinical Consultation Split View (`/app/doctor/consult/:appointmentId`):** Left 65% hosts Encounter SOAP Form + Prescription Builder + Lab Order Trigger; Right 35% sticky drawer shows Patient Allergies (Rose alert badge if present), Nurse Vitals card, Historical Encounters, and Gemini AI Clinical Summary tab.

---

## 4. Patient Dashboard (`patient` — `/app/patient`)

**Design Goal:** Calm, jargon-free self-service portal strictly scoped to the logged-in patient's own appointments, finalized records, bills, and safe Gemini plain-language explanations.

### Wireframe
```text
+--------------------+--------------------------------------------------------------+
| MediCare HMS       |                                         [PT] Tariq Hasan     |
| [Patient Portal]   +--------------------------------------------------------------+
|                    |  Welcome back, Tariq (MRN-2026-0001)   [+ Book Appointment]  |
| > My Health Home   |  +--------------+ +--------------+ +------------+ +--------+ |
|   Book Visit       |  | Next Visit   | | Active Rx    | | Lab Reports| | Balance| |
|   My Appointments  |  | Today 09:00  | |      2       | |  1 Ready   | |  $0.00 | |
|   Prescriptions    |  +--------------+ +--------------+ +------------+ +--------+ |
|   Lab Reports      |                                                              |
|   Vitals & Visits  |  +-----------------------------+ +-------------------------+ |
|   My Billing       |  | Published Lab & Rx Cards    | | AI Health Assistant     | |
|   Symptom Precheck |  | - CBC Panel [Published]     | | [Informational Only]    | |
|                    |  |   [View] [Explain with AI]  | | Plain-language summary  | |
|   My Profile       |  | - Amlodipine 5mg [Active]   | | of selected report or   | |
|   Logout           |  |   [View] [Explain with AI]  | | pre-visit symptom prep. | |
|                    +--+-----------------------------+ +-------------------------+ |
```

---

## 5. Receptionist Dashboard (`receptionist` — `/app/receptionist`)

**Design Goal:** High-speed front-desk intake, conflict-free appointment booking, arrival check-in, bed assignment assistance, and front-desk checkout billing—with clinical PHI strictly excluded.

### Wireframe
```text
+--------------------+--------------------------------------------------------------+
| MediCare HMS       | Quick Lookup (Name / Phone / MRN)...    [RC] Front Desk      |
| [Receptionist]     +--------------------------------------------------------------+
|                    |  Front Desk Operations        [+ Register Patient] [+ Book]  |
| > Front Desk       |  +--------------+ +--------------+ +------------+ +--------+ |
|   Patients         |  | Today Appts  | | Checked In   | | Open Beds  | | Unpaid | |
|   Appointments     |  |     124      | |     18       | |     12     | |   7    | |
|   Bed Admissions   |  +--------------+ +--------------+ +------------+ +--------+ |
|   Front-Desk Bill  |                                                              |
|   AI Intake Assist |  +----------------------------------+ +--------------------+ |
|                    |  | Arrival & Check-In Queue         | | Pending Admissions | |
|   My Profile       |  | 09:00 Tariq Hasan [Scheduled]    | | Admission_Ordered  | |
|   Logout           |  |   -> [Mark Checked-In] [Cancel]  | | [Assign Open Bed]  | |
|                    |  | 09:20 Sara Ali    [Checked_In]   | +--------------------+ |
|                    |  +----------------------------------+ | Quick Invoice Card | |
|                    |                                       | [Generate Bill]    | |
+--------------------+---------------------------------------+--------------------+
```

---

## 6. Nurse Dashboard (`nurse` — `/app/nurse`)

**Design Goal:** Immediate triage queue clarity, rapid vitals capture with range validation feedback, lab sample collection tracking, ward bed care, and discharge readiness checklists.

### Wireframe
```text
+--------------------+--------------------------------------------------------------+
| MediCare HMS       | Search patient / bed...                 [NR] Nurse S. Karim  |
| [Nurse]            +--------------------------------------------------------------+
|                    |  Clinical Support & Triage Station                           |
| > Triage & Ward    |  +--------------+ +--------------+ +------------+ +--------+ |
|   Triage Queue     |  | Need Triage  | | Lab Samples  | | Inpatients | | Dischrg| |
|   Vitals Entry     |  |      5       | |  4 Ordered   | |     19     | |   2    | |
|   Lab Samples      |  +--------------+ +--------------+ +------------+ +--------+ |
|   Inpatient Wards  |                                                              |
|   Rx & Dispense    |  +----------------------------------+ +--------------------+ |
|                    |  | Checked-In Triage Queue          | | Ward & Sample Task | |
|   My Profile       |  | Tariq Hasan (Dr. Rahman)         | | - CBC Sample       | |
|   Logout           |  |   [Capture Vitals & Mark Ready]  | |   [Mark Collected] | |
|                    |  | Sara Ali    (Dr. Patel)          | | - Ward B-104       | |
|                    |  |   [Start Triage]                 | |   [Discharge Check]| |
+--------------------+-------------------------------------+ +--------------------+
```

---

## 7. Accountant Dashboard (`accountant` — `/app/accountant`)

**Design Goal:** Complete financial precision—invoice auditing, simulated payment reconciliation, refunds/voids with mandatory reasons, discharge financial clearance, and revenue analytics with **all clinical PHI masked**.

### Wireframe
```text
+--------------------+--------------------------------------------------------------+
| MediCare HMS       | Search Invoice # or Patient MRN...      [AC] Finance Office  |
| [Accountant]       +--------------------------------------------------------------+
|                    |  Billing & Financial Reconciliation                          |
| > Finance Home     |  +--------------+ +--------------+ +------------+ +--------+ |
|   Invoices         |  | Collected    | | Outstanding  | | Disch.Gate | | Refunds| |
|   Payments Ledger  |  |   $14,250    | |   $3,420     | |  2 Pending | |  $180  | |
|   Discharge Clear  |  +--------------+ +--------------+ +------------+ +--------+ |
|   Service Pricing  |                                                              |
|   Financial Rpts   |  +----------------------------------+ +--------------------+ |
|   Billing Audit    |  | Invoice Reconciliation Queue     | | Discharge Billing  | |
|                    |  | INV-2026-0001 | $105 | Paid      | | ADM-2026-0014      | |
|   My Profile       |  | INV-2026-0002 | $450 | Partial   | | Balance: $0.00     | |
|   Logout           |  |   [Record Pay] [Void] [Refund]   | | [Grant Clearance]  | |
+--------------------+-------------------------------------+ +--------------------+
```

---

## 8. Sidebar Navigation Specification

The sidebar dynamically renders **only** the navigation items permitted by the authenticated user's canonical role (`03-roles-permissions.md`).

| Role | Sidebar Menu Items (Top to Bottom) |
| :--- | :--- |
| **`super_admin`** | Overview, Staff & Roles (`+ Nurse Lab Publish Toggle`), Departments, Doctors, Wards & Beds, Service Catalog, Pharmacy Catalog, Reports & AI Analytics (`Recharts`), Hospital Settings, Audit Logs, My Profile |
| **`doctor`** | Dashboard, My Appointments, Patient EMR, Encounters, Prescriptions, Lab Orders & Results, Pharmacy Dispense, Inpatients, My Schedule, My Profile |
| **`receptionist`** | Front Desk, Patients (+ Portal Toggle), Appointments, AI Appointment Assistant, Bed Admissions, Front-Desk Billing, My Profile |
| **`nurse`** | Triage & Ward Home, Triage Queue, Lab Samples & Results, Inpatient Wards, Pharmacy Dispense & Stock, My Profile |
| **`accountant`** | Finance Home, Invoices, Payments Ledger, Discharge Clearance, Service & Rx Pricing, Reports & AI Analytics, Billing Settings, Billing Audit, My Profile |
| **`patient`** | My Health Home, Book Appointment (+ AI Assistant), My Appointments, Prescriptions (+ AI Explain), Lab Reports & PDFs, Vitals & Visits, My Billing, My Profile |

- **Behavior:** Collapsible to `72px` icon-only rail on desktop/tablet (`lg` toggle) and slides out as a `280px` shadcn/ui `Sheet` drawer on mobile (`< 1024px`).
- **Active Item State:** Soft clinical blue background (`#EFF6FF`), crisp `#2563EB` text and left `3px` indicator bar, semibold label.

---

## 9. Page Layouts

MediCare HMS standardizes on **four reusable page layout archetypes**:

1. **Master SaaS Shell (Authenticated App):**
   - Fixed/sticky left Sidebar (`260px` expanded / `72px` collapsed) + Top Header (`64px` height, global contextual search, role badge, notification/status pill, user avatar dropdown) + Main Canvas (`#F8FAFC` background, `24px`–`32px` padding, max content width `1440px`).
2. **Overview Dashboard Grid:**
   - Top Page Header (Title + subtitle + 1–2 primary CTA buttons) → 4-column KPI Stat Card row → 12-column asymmetric content grid (`8 cols` primary queue/table + `4 cols` contextual action/AI panel).
3. **Directory / Queue Table Layout:**
   - Sticky Filter & Search Toolbar (Search input + status/date Select filters + Reset) → Clean Card-wrapped DataTable (sortable headers, status badges, row action dropdown) → Footer Pagination bar (`Showing X–Y of Z`).
4. **Split Clinical / Detail Workspace:**
   - Top Patient/Record Summary Banner (Name, MRN, Age/Gender, Allergy alert pill, Status badge) → 2-column split (`7 cols` primary form/timeline + `5 cols` supporting vitals/orders/AI assistant drawer).

---

## 10. Design System (Tailwind CSS + shadcn/ui)

- **Component Philosophy:** Built directly on **shadcn/ui** unstyled Radix primitives + **Tailwind CSS** utility tokens for accessible keyboard navigation, focus rings, screen-reader ARIA attributes, and clean visual consistency.
- **Spacing Grid:** Strict `4px` base unit (`p-4` = `16px` compact cards, `p-6` = `24px` dashboard cards, `gap-6` = `24px` grid gutters).
- **Border Radius:**
  - Cards & Panels: `rounded-xl` (`12px`)
  - Inputs, Buttons & Alerts: `rounded-lg` (`8px`)
  - Status Badges & Pills: `rounded-full` (`9999px`)
- **Surface Hierarchy & Borders:** Flat modern SaaS depth relying on crisp `1px` borders (`#E2E8F0`) on `#FFFFFF` cards over `#F8FAFC` canvas, with subtle `shadow-xs` only on cards and `shadow-lg` on modals/popovers/drawers.
- **Form UX Standards:** Every form uses top-aligned labels, inline validation messages beneath fields, disabled submit buttons with spinner during async API calls, and non-blocking toast notifications on success/failure.

---

## 11. Colors and Typography

### 11.1 Blue & White Healthcare Color Palette

| Token Role | Name | Hex Code | Usage |
| :--- | :--- | :--- | :--- |
| **Primary Brand** | Clinical Blue 600 | `#2563EB` | Primary buttons, active navigation, links, focus rings |
| **Primary Hover** | Clinical Blue 700 | `#1D4ED8` | Primary button hover/pressed state |
| **Primary Tint** | Ice Blue 50 | `#EFF6FF` | Active sidebar highlight, hero subtle tint, AI card tint |
| **Secondary Accent** | Medical Sky 600 | `#0284C7` | Secondary highlights, chart lines, doctor/AI badges |
| **App Canvas** | Slate 50 | `#F8FAFC` | Main dashboard background canvas |
| **Card / Header Surface** | Pure White | `#FFFFFF` | Cards, sidebar, top bar, modals, tables |
| **Border / Divider** | Slate 200 | `#E2E8F0` | Crisp card borders, table dividers |
| **Primary Text** | Slate 900 | `#0F172A` | Headings, KPI figures, table primary values |
| **Secondary Text** | Slate 600 | `#475569` | Descriptions, table headers, supporting labels |
| **Muted Text** | Slate 400 | `#94A3B8` | Placeholders, timestamps |
| **Success Status** | Emerald 600 / 50 | `#059669` / `#ECFDF5` | `Completed`, `Paid`, `Published`, `Available`, `Normal` |
| **Warning Status** | Amber 600 / 50 | `#D97706` / `#FFFBEB` | `Partially_Paid`, `Pending`, `In_Triage`, `Cleaning` |
| **Danger / Critical** | Rose 600 / 50 | `#E11D48` / `#FFF1F2` | `STAT`, `Critical` lab flag, `Allergy` alert, `Void`, `Cancelled` |
| **Info / Active Care** | Blue 600 / 50 | `#2563EB` / `#EFF6FF` | `Ready_For_Doctor`, `In_Consultation`, `Under_Care` |

### 11.2 Typography Scale

- **Primary UI Font:** `'Inter', system-ui, -apple-system, sans-serif` (clean legibility at small clinical table sizes).
- **Display / Headings Font:** `'Plus Jakarta Sans', 'Inter', sans-serif` (modern SaaS polish for page titles and public hero).
- **Monospace Data Font:** `'JetBrains Mono', monospace` (`tabular-nums` for MRNs `MRN-2026-0001`, Invoice numbers `INV-2026-0001`, currency totals, and vital measurements).

| Text Level | Size / Line-Height | Weight | Usage |
| :--- | :--- | :--- | :--- |
| **Hero / Display** | `36px–48px` / `1.15` | `700 Bold` | Public homepage hero |
| **Page Title (`H1`)** | `24px` / `32px` | `600 SemiBold` | Dashboard & module page headings |
| **Section Heading (`H2`)** | `18px` / `28px` | `600 SemiBold` | Card titles, drawer headers |
| **Body / Table Text** | `14px` / `20px` | `400 Regular` | Forms, table rows, clinical notes |
| **KPI Metric Value** | `28px` / `34px` | `700 Bold` | Stat card figures (`tabular-nums`) |
| **Caption / Badge** | `12px` / `16px` | `500 Medium` | Status pills, timestamps, helper text |

---

## 12. Reusable UI Components

All shared components map cleanly to `shadcn/ui` primitives and live in `/client/src/components/`:

| Component | Purpose | Key Props / Behavior |
| :--- | :--- | :--- |
| **`AppShell` & `RoleSidebar`** | Master layout frame | Dynamically builds nav from `user.role`; mobile drawer via `Sheet`. |
| **`KpiStatCard`** | Metric summary card | Icon, label, formatted value, optional delta badge, subtle hover border. |
| **`StatusBadge`** | Uniform lifecycle pills | Maps Appointment, Admission, Lab, and Invoice enums to semantic Blue/Emerald/Amber/Rose pills. |
| **`DataTable`** | Searchable, paginated tables | Server-side pagination controls, loading skeleton rows, empty state, mobile card fallback. |
| **`PatientBanner`** | Clinical context header | Displays Name, MRN, Age/Sex, Blood Group, and prominent Rose Allergy warning pills (clinical roles only). |
| **`VitalsCardGrid`** | Vitals display & input | Color-codes abnormal measurements; validates physiological ranges inline. |
| **`AppointmentSlotPicker`** | Interactive time-slot selector | Calls `/doctors/:id/availability`, grays out booked slots, shows instant conflict errors. |
| **`AiAssistPanel`** | Gemini AI interaction card | Blue-tinted card (`#EFF6FF`), loading shimmer, graceful `503` retry banner, **mandatory non-diagnostic disclaimer badge**. |
| **`InvoiceLedgerCard`** | Financial breakdown | Formats integer minor units (`amountMinor`, `subtotalMinor`, `discountAmountMinor`, `taxTotalMinor`, `totalAmountMinor`, `amountPaidMinor`, `balanceDueMinor`) using `HospitalSettings.currencyCode` / `minorUnitDigits`; parses UI inputs safely to integer minor units. |
| **`AnalyticsChartCard`** | Visual analytics widget | Wraps **Recharts** (`ResponsiveContainer`, `BarChart`, `LineChart`, `PieChart`) using clinical blue/emerald/slate tokens for Reports & AI Hospital Analytics (`super_admin`, `accountant`). |
| **`ConfirmActionDialog`** | Destructive/irreversible guard | Used for finalizing encounters, voiding invoices, refunds, toggling `canPublishLabResults`, or deactivating staff (with mandatory reason textarea where required). |

---

## 13. Mobile Responsive Guidelines

Hospital staff (especially Nurses and Doctors on ward rounds) and Patients frequently use tablets (`768px–1024px`) and phones (`375px–640px`).

1. **Breakpoints (Tailwind Standard):**
   - Mobile: `< 640px` (`default`) | Large Phone: `640px` (`sm`) | Tablet: `768px` (`md`) | Laptop/Desktop: `1024px` (`lg`) | Wide: `1280px` (`xl`).
2. **Navigation Collapse:**
   - At `< 1024px` (`lg`), fixed sidebar hides and is replaced by a top-left hamburger trigger opening a `Sheet` slide-over drawer.
3. **Responsive Grid Stacking:**
   - 4-column KPI rows stack `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4`.
   - Split Clinical Workspace (`7/5` on desktop) stacks vertically on `< 1024px`, placing the Patient Allergy & Vitals summary at the top for immediate safety context.
4. **Data Tables on Mobile (`< 768px`):**
   - Wide multi-column tables (Appointments, Invoices, Lab Orders) switch to stacked **Mobile Summary Cards** showing 3–4 primary fields + status badge + tap-to-open action button (eliminating horizontal page scroll).
5. **Touch Targets & Ergonomics:**
   - All interactive buttons, slot pills, and status toggles maintain a minimum `44px × 44px` hit target on touch devices (`min-h-11`).
   - Primary form actions (e.g., "Save Vitals", "Finalize Consultation") stick to the bottom bar on mobile viewports for one-thumb reach.

---

## High-Fidelity Design Previews

The following high-fidelity visual concept previews illustrate the clean blue (`#2563EB` / `#EFF6FF`) and white (`#FFFFFF` / `#F8FAFC`) healthcare SaaS identity:

1. **Public Website & Quick Booking Preview:** [preview-public-portal.jpg](./assets/preview-public-portal.jpg)
   ![MediCare HMS Public Website Preview](./assets/preview-public-portal.jpg)
2. **Doctor Dashboard & Gemini AI Clinical Summary Preview:** [preview-doctor-dashboard.jpg](./assets/preview-doctor-dashboard.jpg)
   ![MediCare HMS Doctor Dashboard Preview](./assets/preview-doctor-dashboard.jpg)

> *Note: Previews are conceptual visual mockups generated to illustrate layout, hierarchy, color palette, and component spacing; exact production copy and tabular data will be driven by live API schemas during implementation.*

---

## Assumptions

1. **Light Theme Default (v1):** Bright, high-contrast **Light Mode** healthcare palette (clean white surfaces + clinical blue accents).
2. **Patient Booking & Onboarding:** Public "Book Appointment" CTAs route unauthenticated visitors through `/login` or `/register`; Receptionists can toggle `createPortalAccount` during patient registration.
3. **5 AI Panels & Doctor Review Badges:** `AiAssistPanel` renders a prominent `"Requires Doctor Review"` badge on *Medical Report Summarizer* and *Doctor Notes Summarizer*, and `"Aggregated Non-Identifiable Data Only"` on *AI Hospital Analytics* (`Super Admin` / `Accountant`).
4. **Allergy Visibility on Patient Banner:** Allergies appear only on `Doctor` and `Nurse` views and remain omitted from `Receptionist`, `Accountant`, and `Super Admin` views.
5. **Recharts Visualization & Minor-Unit Display Standard:** All Reports and AI Hospital Analytics charts use **Recharts**; all monetary amounts display formatted `amountMinor` using `HospitalSettings.currencyCode` and `minorUnitDigits` while submitting exact integers to the API.

---

## Remaining Unresolved Questions

None — all UI/UX specifications are finalized and ready for implementation upon user approval.
