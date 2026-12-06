# MediCare HMS — MongoDB Database Design Specification

**Document ID:** `06-database-design.md`  
**Project Name:** MediCare HMS (AI-Powered Hospital Management System)  
**Version:** 1.2  
**Status:** Reconciled — Updated per Stakeholder Final Implementation Decisions  
**Date:** 2026-12-06  
**Prepared By:** Senior MongoDB Database Architect  
**References:** [01-project-brief.md](./01-project-brief.md), [02-software-requirements.md](./02-software-requirements.md), [03-roles-permissions.md](./03-roles-permissions.md), [04-user-journeys-use-cases.md](./04-user-journeys-use-cases.md), [05-system-architecture.md](./05-system-architecture.md)

> **Revision Note (v1.2):** Standardized all monetary fields on **integer minor units** (`amountMinor` / `*Minor` with `Number.isInteger` validation, paired with `currencyCode` and `HospitalSettings.minorUnitDigits`)—eliminating floating-point monetary storage/math—and locked `User.permissions.canPublishLabResults` (`Boolean`, default `false`, `super_admin`-controlled) and `Recharts` alignment. Builds on v1.1 (`Medication`, `HospitalSettings`, `Counter`, `StoredFile`).

---

## 1. All Collections Overview

MediCare HMS uses **20 logical MongoDB collections** managed via Mongoose ODM, partitioned across Identity/Governance, Clinical EMR, Pharmacy, Inpatient Operations, Billing/Finance, Storage, Configuration, and Security Audit domains.

| # | Collection Name | Logical Model | Domain | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `users` | `User` | Identity & Auth | Credentials, canonical 6-role RBAC, `tokenVersion`, activation state. |
| 2 | `departments` | `Department` | Facility Config | Clinical/operational departments (Cardiology, Pediatrics, etc.). |
| 3 | `doctorprofiles` | `DoctorProfile` | Clinical Staff | Doctor specialty, license, department ref, schedule availability slots. |
| 4 | `patients` | `Patient` | Patient & EMR | Unique MRN, demographics, emergency contact, allergies, optional portal `userId`. |
| 5 | `appointments` | `Appointment` | Scheduling | Outpatient visits, slot window, queue lifecycle states. |
| 6 | `vitals` | `Vitals` | Clinical Triage | Timestamped patient vital signs captured by `Nurse` / `Doctor`. |
| 7 | `encounters` | `Encounter` | Clinical EMR | Consultation notes, diagnosis, care summary, immutable finalization + addendums. |
| 8 | `prescriptions` | `Prescription` | Clinical EMR | Digital medication orders linked to an encounter. |
| 9 | `laborders` | `LabOrder` | Diagnostics | Diagnostic test requests, sample status, structured results, optional file refs. |
| 10 | `wards` | `Ward` | Inpatient Ops | Hospital wards/units (General, ICU, Private), capacity, daily rate ref. |
| 11 | `beds` | `Bed` | Inpatient Ops | Individual beds per ward, atomic occupancy state (`Available` / `Occupied` / `Cleaning`). |
| 12 | `admissions` | `Admission` | Inpatient Ops | Inpatient admission/discharge lifecycle, bed transfer history, clearances. |
| 13 | `servicecatalogs` | `ServiceCatalog` | Catalog & Billing | Server-authoritative fees for consults, labs, ward beds, procedures. |
| 14 | `invoices` | `Invoice` | Billing & Finance | Itemized bills (PHI-free descriptions), balances, status lifecycle. |
| 15 | `paymenttransactions` | `PaymentTransaction` | Billing & Finance | Append-only simulated payments, refunds, and accounting adjustments. |
| 16 | `storedfiles` | `StoredFile` | Storage | Metadata for v1 private uploaded Lab PDF/image files & avatars. |
| 17 | `auditlogs` | `AuditLog` | Security & Audit | Append-only security, RBAC, role change, lab publish, billing void, and AI metadata logs. |
| 18 | `medications` | `Medication` | Pharmacy | Medication catalog, unit pricing, stock quantities, and reorder thresholds. |
| 19 | `hospitalsettings` | `HospitalSettings` | Configuration | Configurable currency, default tax rate, bed cleaning toggle, and partial-payment discharge rule. |
| 20 | `counters` | `Counter` | System Utility | Atomic sequential counters for `MRN`, `APT`, `ENC`, `RX`, `LAB`, `ADM`, `INV`, `TXN`. |

---

## 2 & 3. Schema Fields, Data Types, Required & Optional Specifications

> **Global Schema Conventions:**
> - Every collection includes MongoDB `_id` (`ObjectId`) and Mongoose `timestamps: true` (`createdAt`, `updatedAt` of type `Date`), except append-only `auditlogs` and `paymenttransactions` which require `createdAt` (`updatedAt` disabled to reinforce immutability).
> - **Monetary Storage Rule:** Monetary values are **never** stored as floating-point decimal numbers. All prices, taxes, discounts, invoice totals, and payment/refund amounts are stored strictly as **integer minor units** (`amountMinor` or `*Minor` integer fields validated with `Number.isInteger`) paired with an uppercase 3-letter ISO-4217 `currencyCode` (respecting currency-specific `minorUnitDigits` from `HospitalSettings`: e.g., `2` for `USD`/`EUR`/`GBP`/`BDT`, `0` for `JPY`, `3` for `KWD`), and are never trusted from untrusted client inputs.

### 2.1 `users` (`User`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `fullName` | `String` | **Required** | Trimmed, 2–100 chars | Displayed across authorized views. |
| `email` | `String` | **Required** | Lowercase, trimmed, unique, valid email regex | Primary login identifier. |
| `passwordHash` | `String` | **Required** | Bcrypt/Argon2 hash | **`select: false`**; never returned in API responses or logs. |
| `role` | `String` | **Required** | Enum: `super_admin`, `doctor`, `receptionist`, `nurse`, `accountant`, `patient` | Single primary role per user (`03-roles-permissions.md`). |
| `phone` | `String` | Optional | Trimmed, phone format | Contact metadata. |
| `isActive` | `Boolean` | **Required** | `true` | Soft deactivation flag (never hard-delete users). |
| `tokenVersion` | `Number` | **Required** | `0`, integer `>= 0` | Incremented on role change, password reset, or deactivation to revoke JWTs immediately. |
| `lastLoginAt` | `Date` | Optional | `null` | Updated on successful login. |
| `permissions` | `Object` | Optional | Embedded: `{ canPublishLabResults: Boolean (default false) }` | Default `false`. Only `super_admin` can grant/revoke for `nurse` accounts; enforced server-side. |
| `createdBy` | `ObjectId` | Optional | Ref: `User` | Null for seeded/self-registered accounts. |

### 2.2 `departments` (`Department`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `code` | `String` | **Required** | Uppercase, trimmed, unique, 2–15 chars | e.g., `CARD`, `GEN`, `PED`. |
| `name` | `String` | **Required** | Trimmed, unique, 2–80 chars | Human-readable department name. |
| `description` | `String` | Optional | Max 500 chars | Operational description. |
| `isActive` | `Boolean` | **Required** | `true` | Soft-archive only. |

### 2.3 `doctorprofiles` (`DoctorProfile`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `userId` | `ObjectId` | **Required** | Ref: `User`, unique | Links 1:1 to `User` where `role === 'doctor'`. |
| `departmentId` | `ObjectId` | **Required** | Ref: `Department` | Primary assigned clinical department. |
| `specialization` | `String` | **Required** | Trimmed, 2–100 chars | e.g., `Cardiologist`. |
| `licenseNumber` | `String` | **Required** | Trimmed, unique | Medical registration identifier. |
| `qualification` | `String` | Optional | Max 150 chars | e.g., `MBBS, MD`. |
| `consultationServiceId` | `ObjectId` | Optional | Ref: `ServiceCatalog` | Default consultation fee mapping. |
| `slotDurationMinutes` | `Number` | **Required** | `20`, min `10`, max `120` | Used by appointment slot generator. |
| `weeklySchedule` | `Array<Object>` | **Required** | Embedded: `{ dayOfWeek (0-6), startTime ('HH:mm'), endTime ('HH:mm'), isAvailable }` | Defines recurring bookable windows. |
| `bio` | `String` | Optional | Max 500 chars | Public directory bio. |

### 2.4 `patients` (`Patient`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `mrn` | `String` | **Required** | Unique, server-generated (e.g., `MRN-2026-0001`) | Immutable medical record number. |
| `userId` | `ObjectId` | Optional | Ref: `User`, sparse unique | Links to `patient` portal account if provisioned/registered. |
| `firstName` | `String` | **Required** | Trimmed, 1–60 chars | PII (Tier 3); stripped before Gemini AI calls. |
| `lastName` | `String` | **Required** | Trimmed, 1–60 chars | PII (Tier 3); stripped before Gemini AI calls. |
| `dateOfBirth` | `Date` | **Required** | Must be `<= today` | PII (Tier 3). |
| `gender` | `String` | **Required** | Enum: `male`, `female`, `other`, `prefer_not_to_say` | Clinical/demographic context. |
| `bloodGroup` | `String` | Optional | Enum: `A+`, `A-`, `B+`, `B-`, `AB+`, `AB-`, `O+`, `O-`, `Unknown` | Default: `Unknown`. |
| `phone` | `String` | **Required** | Trimmed, phone format | PII (Tier 3). |
| `email` | `String` | Optional | Lowercase, trimmed | PII (Tier 3). |
| `address` | `Object` | Optional | Embedded: `{ line1, city, state, postalCode }` | PII (Tier 3). |
| `emergencyContact` | `Object` | Optional | Embedded: `{ name, relationship, phone }` | Required recommended at intake. |
| `allergies` | `Array<Object>` | Optional | Embedded: `{ substance, reaction, severity ('mild'|'moderate'|'severe'), recordedAt }` | **Tier 2 Clinical PHI** — masked from `receptionist` and `accountant`. |
| `chronicConditions` | `Array<String>` | Optional | Max 50 items | **Tier 2 Clinical PHI** — masked from `receptionist` and `accountant`. |
| `registeredBy` | `ObjectId` | **Required** | Ref: `User` | Intake audit attribution. |
| `isActive` | `Boolean` | **Required** | `true` | Soft-archive flag; medical records never purged. |

### 2.5 `appointments` (`Appointment`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `appointmentNo` | `String` | **Required** | Unique, server-generated (e.g., `APT-2026-0001`) | Human-readable booking reference. |
| `patientId` | `ObjectId` | **Required** | Ref: `Patient` | Scopes `patient` ownership. |
| `doctorId` | `ObjectId` | **Required** | Ref: `User` (Doctor) | Scopes `doctor` schedule ownership. |
| `departmentId` | `ObjectId` | **Required** | Ref: `Department` | Operational reporting & filtering. |
| `scheduledStart` | `Date` | **Required** | Valid ISO Date | Slot start UTC timestamp. |
| `scheduledEnd` | `Date` | **Required** | Must be `> scheduledStart` | Slot end UTC timestamp. |
| `visitType` | `String` | **Required** | Enum: `new_consultation`, `follow_up`, `emergency`, `routine_checkup` | Non-PHI scheduling tag. |
| `reason` | `String` | Optional | Max 300 chars | Brief intake reason / pre-screen summary ref. |
| `intakePreScreenSummary` | `String` | Optional | Max 1500 chars | Optional AI-structured intake summary; visible to clinical staff (`Doctor`/`Nurse`), hidden from `Accountant`. |
| `status` | `String` | **Required** | Enum: `Scheduled`, `Checked_In`, `In_Triage`, `Ready_For_Doctor`, `In_Consultation`, `Completed`, `Cancelled`, `No_Show` | Default: `Scheduled`. |
| `statusUpdatedAt` | `Date` | **Required** | `Date.now` | Tracks queue wait times. |
| `statusUpdatedBy` | `ObjectId` | **Required** | Ref: `User` | Actor who performed last state change. |
| `cancellationReason` | `String` | Optional | Required if `status === 'Cancelled'` | Audit reason. |
| `createdBy` | `ObjectId` | **Required** | Ref: `User` | Booking actor (`Patient` or `Receptionist`). |

### 2.6 `vitals` (`Vitals`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `patientId` | `ObjectId` | **Required** | Ref: `Patient` | **Tier 2 Clinical PHI**. |
| `appointmentId` | `ObjectId` | Optional | Ref: `Appointment` | Set for outpatient triage vitals. |
| `admissionId` | `ObjectId` | Optional | Ref: `Admission` | Set for inpatient ward vitals. |
| `systolicBp` | `Number` | Optional | 40–300 mmHg | Physiological range guard. |
| `diastolicBp` | `Number` | Optional | 20–200 mmHg | Must be `< systolicBp` when both provided. |
| `heartRate` | `Number` | Optional | 20–250 bpm | Physiological range guard. |
| `temperatureC` | `Number` | Optional | 30.0–45.0 °C | Physiological range guard. |
| `respiratoryRate` | `Number` | Optional | 5–60 breaths/min | Physiological range guard. |
| `spo2` | `Number` | Optional | 50–100 % | Oxygen saturation. |
| `weightKg` | `Number` | Optional | 0.5–500 kg | Body weight. |
| `heightCm` | `Number` | Optional | 20–260 cm | Height. |
| `notes` | `String` | Optional | Max 500 chars | Triage nursing observations. |
| `recordedBy` | `ObjectId` | **Required** | Ref: `User` (`Nurse` or `Doctor`) | Clinical accountability. |
| `recordedAt` | `Date` | **Required** | `Date.now` | Measurement timestamp. |

### 2.7 `encounters` (`Encounter`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `encounterNo` | `String` | **Required** | Unique, server-generated (`ENC-2026-0001`) | Immutable clinical reference. |
| `patientId` | `ObjectId` | **Required** | Ref: `Patient` | **Tier 2 Clinical PHI**. |
| `doctorId` | `ObjectId` | **Required** | Ref: `User` (`Doctor`) | Authoring physician. |
| `appointmentId` | `ObjectId` | Optional | Ref: `Appointment` | Links outpatient encounter to visit. |
| `admissionId` | `ObjectId` | Optional | Ref: `Admission` | Links inpatient round/discharge encounter to stay. |
| `encounterType` | `String` | **Required** | Enum: `outpatient`, `inpatient_round`, `discharge_summary` | Distinguishes care setting. |
| `chiefComplaint` | `String` | **Required** | Max 1000 chars | Clinical intake symptom summary. |
| `clinicalNotes` | `String` | **Required** | Max 10000 chars | Detailed SOAP / clinical observations. |
| `diagnosis` | `String` | Optional | Max 1000 chars (Required on `Finalized`) | Clinical assessment/diagnosis. |
| `careInstructions` | `String` | Optional | Max 2000 chars | Nursing & patient follow-up instructions. |
| `status` | `String` | **Required** | Enum: `Draft`, `Finalized` | Default: `Draft`. Hidden from `Patient` until `Finalized`. |
| `finalizedAt` | `Date` | Optional | Set when `status === 'Finalized'` | Locks core clinical fields against silent mutation. |
| `finalizedBy` | `ObjectId` | Optional | Ref: `User` | Must match authoring Doctor. |
| `addendums` | `Array<Object>` | Optional | Embedded: `{ note, addedBy (ObjectId -> User), addedAt (Date) }` | Append-only post-finalization corrections preserving original record integrity. |

### 2.8 `prescriptions` (`Prescription`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `prescriptionNo` | `String` | **Required** | Unique, server-generated (`RX-2026-0001`) | Reference ID. |
| `encounterId` | `ObjectId` | **Required** | Ref: `Encounter` | Clinical context parent. |
| `patientId` | `ObjectId` | **Required** | Ref: `Patient` | **Tier 2 Clinical PHI**. |
| `doctorId` | `ObjectId` | **Required** | Ref: `User` (`Doctor`) | Prescribing clinician. |
| `medications` | `Array<Object>` | **Required** | Min 1 item: `{ medicationId? (Ref: Medication), name, dosage, frequency, duration, route, instructions, quantityPrescribed?, quantityDispensed? }` | Embedded line items optionally linked to Pharmacy `Medication` inventory. |
| `notes` | `String` | Optional | Max 1000 chars | General prescription guidance. |
| `status` | `String` | **Required** | Enum: `Draft`, `Finalized`, `Cancelled` | Default: `Draft`. Immutable once `Finalized`. |
| `dispenseStatus` | `String` | **Required** | Enum: `Pending`, `Partially_Dispensed`, `Dispensed` | Default: `Pending`; updated by `Nurse` / `Doctor` during pharmacy fulfillment. |
| `dispensedBy` | `ObjectId` | Optional | Ref: `User` (`Nurse` or `Doctor`) | Dispensing actor audit attribution. |
| `dispensedAt` | `Date` | Optional | Date | Timestamp of last dispensing action. |
| `finalizedAt` | `Date` | Optional | Date | Visible to `Patient` & `Nurse` once finalized. |

### 2.9 `laborders` (`LabOrder`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `orderNo` | `String` | **Required** | Unique, server-generated (`LAB-2026-0001`) | Lab order tracking number. |
| `patientId` | `ObjectId` | **Required** | Ref: `Patient` | **Tier 2 Clinical PHI**. |
| `encounterId` | `ObjectId` | Optional | Ref: `Encounter` | Ordering encounter. |
| `admissionId` | `ObjectId` | Optional | Ref: `Admission` | Ordering inpatient stay. |
| `orderedBy` | `ObjectId` | **Required** | Ref: `User` (`Doctor`) | Ordering physician. |
| `serviceId` | `ObjectId` | **Required** | Ref: `ServiceCatalog` | Links test to catalog code & billable fee. |
| `testName` | `String` | **Required** | Snapshot from catalog at order time | Preserves historical test name if catalog changes. |
| `priority` | `String` | **Required** | Enum: `Routine`, `Urgent`, `STAT` | Default: `Routine`. |
| `clinicalIndication` | `String` | Optional | Max 500 chars | Reason for ordering test. |
| `status` | `String` | **Required** | Enum: `Ordered`, `Sample_Collected`, `In_Progress`, `Published`, `Cancelled` | Default: `Ordered`. |
| `sampleCollectedBy` | `ObjectId` | Optional | Ref: `User` (`Nurse`) | Sample custody tracking. |
| `sampleCollectedAt` | `Date` | Optional | Date | Timestamp. |
| `results` | `Array<Object>` | Optional | Embedded: `{ parameter, value, unit, referenceRange, flag ('Normal'|'High'|'Low'|'Critical') }` | Structured test measurements. |
| `interpretation` | `String` | Optional | Max 2000 chars | Diagnostic remarks. |
| `attachmentFileIds` | `Array<ObjectId>` | Optional | Ref: `StoredFile` | Active in v1 for PDF/image lab report attachments. |
| `publishedBy` | `ObjectId` | Optional | Ref: `User` (`Doctor` or authorized `Nurse`) | Clinical actor who published report (must be audit-logged). |
| `publishedAt` | `Date` | Optional | Date | Visible to `Patient` only after `Published`. |

### 2.10 `wards` (`Ward`) & 2.11 `beds` (`Bed`)

**`wards` (`Ward`):**
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `code` | `String` | **Required** | Uppercase, unique | e.g., `WARD-GEN-1`, `ICU-A`. |
| `name` | `String` | **Required** | Trimmed, unique | e.g., `General Ward A`. |
| `wardType` | `String` | **Required** | Enum: `General`, `Semi_Private`, `Private`, `ICU`, `Emergency` | Categorizes care level. |
| `departmentId` | `ObjectId` | Optional | Ref: `Department` | Optional primary department. |
| `floor` | `String` | Optional | Trimmed | Physical location. |
| `dailyRateServiceId` | `ObjectId` | **Required** | Ref: `ServiceCatalog` | Authoritative daily bed charge. |
| `isActive` | `Boolean` | **Required** | `true` | Soft-archive flag. |

**`beds` (`Bed`):**
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `wardId` | `ObjectId` | **Required** | Ref: `Ward` | Parent ward. |
| `bedNumber` | `String` | **Required** | Trimmed, unique per `wardId` | e.g., `B-101`. |
| `status` | `String` | **Required** | Enum: `Available`, `Occupied`, `Cleaning`, `Maintenance` | Atomic `findOneAndUpdate` prevents double-booking. |
| `currentAdmissionId` | `ObjectId` | Optional | Ref: `Admission`, default `null` | Cleared upon discharge or transfer. |
| `isActive` | `Boolean` | **Required** | `true` | Soft-archive flag. |

### 2.12 `admissions` (`Admission`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `admissionNo` | `String` | **Required** | Unique, server-generated (`ADM-2026-0001`) | Inpatient tracking ID. |
| `patientId` | `ObjectId` | **Required** | Ref: `Patient` | Admitted patient. |
| `admittingDoctorId` | `ObjectId` | **Required** | Ref: `User` (`Doctor`) | Responsible physician. |
| `sourceAppointmentId` | `ObjectId` | Optional | Ref: `Appointment` | Originating outpatient visit if any. |
| `requestedWardType` | `String` | **Required** | Enum matching `Ward.wardType` | Doctor's ward requirement. |
| `admittingDiagnosis` | `String` | **Required** | Max 1000 chars | **Tier 2 Clinical PHI** — masked from `Accountant`/`Receptionist`. |
| `currentWardId` | `ObjectId` | Optional | Ref: `Ward` | Populated upon bed assignment. |
| `currentBedId` | `ObjectId` | Optional | Ref: `Bed` | Populated upon bed assignment. |
| `bedHistory` | `Array<Object>` | Optional | Embedded: `{ wardId, bedId, assignedAt, releasedAt, assignedBy, reason }` | Full ward/bed transfer audit trail. |
| `status` | `String` | **Required** | Enum: `Admission_Ordered`, `Admission_Cancelled`, `Admitted_Bed_Assigned`, `Under_Care`, `Discharge_Initiated`, `Billing_Clearance_Pending`, `Discharged` | Enforced state machine (`04-user-journeys-use-cases.md`). |
| `admittedAt` | `Date` | Optional | Date | Timestamp bed occupied. |
| `dischargeSummary` | `String` | Optional | Max 5000 chars | **Tier 2 Clinical PHI**; required for `Discharge_Initiated`. |
| `nursingClearedBy` | `ObjectId` | Optional | Ref: `User` (`Nurse`) | Discharge checklist sign-off. |
| `nursingClearedAt` | `Date` | Optional | Date | Timestamp. |
| `billingClearedBy` | `ObjectId` | Optional | Ref: `User` (`Accountant`) | Financial discharge clearance. |
| `billingClearedAt` | `Date` | Optional | Date | Timestamp. |
| `dischargedAt` | `Date` | Optional | Date | Final discharge timestamp. |

### 2.13 `servicecatalogs` (`ServiceCatalog`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `code` | `String` | **Required** | Uppercase, unique | e.g., `CONS-CARD`, `LAB-CBC`, `BED-ICU`. |
| `name` | `String` | **Required** | Trimmed, max 120 chars | Billable line-item description (non-PHI). |
| `category` | `String` | **Required** | Enum: `consultation`, `laboratory`, `bed_charge`, `procedure`, `nursing`, `other` | Financial grouping. |
| `unitPrice` | `Object` | **Required** | Embedded `{ amountMinor: Number (Integer >= 0), currencyCode: String (3-letter ISO) }` | Authoritative server-side minor-unit price (dummy dev values; zero floats). |
| `taxRatePercent` | `Number` | **Required** | `0`, range `0–100` | Default tax configuration (overrides `HospitalSettings.defaultTaxRatePercent` when set). |
| `isActive` | `Boolean` | **Required** | `true` | Deactivated items remain readable on historical invoices. |

### 2.14 `invoices` (`Invoice`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `invoiceNo` | `String` | **Required** | Unique, server-generated (`INV-2026-0001`) | Immutable billing number. |
| `patientId` | `ObjectId` | **Required** | Ref: `Patient` | Payer/patient reference. |
| `appointmentId` | `ObjectId` | Optional | Ref: `Appointment` | Optional outpatient link. |
| `admissionId` | `ObjectId` | Optional | Ref: `Admission` | Optional inpatient link. |
| `currencyCode` | `String` | **Required** | Uppercase 3-letter ISO code (snapshot from `HospitalSettings`) | Locks invoice currency across line items & partial payments. |
| `minorUnitDigits` | `Number` | **Required** | Integer enum `[0, 2, 3]` (snapshot from `HospitalSettings`) | Preserves exact minor-unit formatting precision historically. |
| `lineItems` | `Array<Object>` | **Required** | Min 1: `{ serviceId (Ref: ServiceCatalog), code, description, quantity (>=1), unitPrice: { amountMinor: Integer (>=0), currencyCode }, taxAmountMinor: Integer (>=0), lineTotalMinor: Integer (>=0) }` | **Strictly non-PHI descriptions**; integer minor units prevent float drift. |
| `subtotalMinor` | `Number` | **Required** | Integer `>= 0` (`Number.isInteger`) | Server-computed integer sum of `lineTotalMinor` before tax/discount. |
| `discountAmountMinor` | `Number` | **Required** | Integer `0`, `>= 0`, `<= subtotalMinor` | Adjustable only by `Accountant`. |
| `taxTotalMinor` | `Number` | **Required** | Integer `0`, `>= 0` | Server-computed integer minor-unit tax total. |
| `totalAmountMinor` | `Number` | **Required** | Integer `>= 0` | `subtotalMinor - discountAmountMinor + taxTotalMinor`. |
| `amountPaidMinor` | `Number` | **Required** | Integer `0`, `>= 0` | Exact integer sum from settled `PaymentTransaction` entries. |
| `balanceDueMinor` | `Number` | **Required** | Integer `>= 0` | Exact integer subtraction: `totalAmountMinor - amountPaidMinor`. |
| `status` | `String` | **Required** | Enum: `Draft`, `Issued_Unpaid`, `Partially_Paid`, `Paid`, `Void`, `Refunded` | Managed by Billing Lifecycle. |
| `issuedBy` | `ObjectId` | **Required** | Ref: `User` | `Receptionist` or `Accountant`. |
| `issuedAt` | `Date` | Optional | Date | Set upon transitioning out of `Draft`. |
| `voidOrRefundReason` | `String` | Optional | Required if `Void` or `Refunded` | Financial audit requirement. |
| `voidedOrRefundedBy` | `ObjectId` | Optional | Ref: `User` (`Accountant`) | Must be `accountant`. |

### 2.15 `paymenttransactions` (`PaymentTransaction`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `transactionNo` | `String` | **Required** | Unique (`TXN-2026-0001`) | Append-only ledger key. |
| `invoiceId` | `ObjectId` | **Required** | Ref: `Invoice` | Parent invoice. |
| `patientId` | `ObjectId` | **Required** | Ref: `Patient` | Denormalized for fast patient billing queries. |
| `type` | `String` | **Required** | Enum: `Payment`, `Refund`, `Adjustment` | Ledger direction. |
| `method` | `String` | **Required** | Enum: `Cash`, `Card_Sim`, `Insurance_Sim`, `System_Adjustment` | Simulated v1 payment methods. |
| `amountMinor` | `Number` | **Required** | Integer `> 0` (`Number.isInteger`) | Positive integer minor units; `type` determines ledger sign. |
| `currencyCode` | `String` | **Required** | Uppercase 3-letter ISO code matching `Invoice.currencyCode` | Prevents cross-currency ledger mismatch. |
| `recordedBy` | `ObjectId` | **Required** | Ref: `User` | `Receptionist` (Payment) or `Accountant` (All). |
| `notes` | `String` | Optional | Max 300 chars | Reference or adjustment note. |
| `createdAt` | `Date` | **Required** | Immutable `Date.now` | Append-only; updates/deletes blocked. |

### 2.16 `storedfiles` (`StoredFile`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `storageKey` | `String` | **Required** | Unique UUID key | Never derived from raw client filename. |
| `originalName` | `String` | **Required** | Sanitized basename, max 200 chars | Display name only. |
| `mimeType` | `String` | **Required** | Enum: `application/pdf`, `image/jpeg`, `image/png` | Verified by magic-byte inspection. |
| `sizeBytes` | `Number` | **Required** | `1` to `5242880` (5 MB) | Bounded upload cap. |
| `driver` | `String` | **Required** | Enum: `local`, `s3` | Matches Storage Adapter config. |
| `linkedResourceType` | `String` | **Required** | Enum: `LabOrder`, `PatientAvatar`, `UserAvatar` | Ownership resolution target. |
| `linkedResourceId` | `ObjectId` | **Required** | Parent entity ID | Access-gated download check. |
| `patientId` | `ObjectId` | Optional | Ref: `Patient` | Set when file belongs to patient record. |
| `uploadedBy` | `ObjectId` | **Required** | Ref: `User` | Uploader audit. |

### 2.17 `auditlogs` (`AuditLog`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `actorId` | `ObjectId` | Optional | Ref: `User` | Null for failed login with unknown email. |
| `actorRole` | `String` | Optional | Enum of 6 roles + `anonymous` | Snapshot of role at event time. |
| `action` | `String` | **Required** | e.g., `AUTH_LOGIN_SUCCESS`, `AUTH_RBAC_DENIED`, `USER_ROLE_CHANGED`, `ENCOUNTER_FINALIZED`, `INVOICE_VOIDED`, `AI_REQUEST` | Standardized event taxonomy. |
| `domain` | `String` | **Required** | Enum: `auth`, `rbac`, `admin`, `clinical`, `admission`, `billing`, `ai`, `file` | Enables role-scoped audit views (e.g., `Accountant` reads `billing` only). |
| `resourceType` | `String` | Optional | Collection/model name | Target entity type. |
| `resourceId` | `ObjectId` | Optional | Target document ID | Traceability without storing clinical payloads. |
| `outcome` | `String` | **Required** | Enum: `SUCCESS`, `DENIED`, `FAILURE` | Security monitoring. |
| `metadata` | `Object` | Optional | Safe key-value summary (e.g., `{ previousRole, newRole, aiFeature, latencyMs }`) | **Must never contain passwords, JWTs, API keys, or raw clinical PHI/AI prompts.** |
| `ipAddress` | `String` | Optional | Max 45 chars | Request IP metadata. |
| `createdAt` | `Date` | **Required** | Immutable `Date.now` | Append-only; never updated or deleted. |

### 2.18 `medications` (`Medication`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `sku` | `String` | **Required** | Uppercase, trimmed, unique (e.g., `MED-AMLO-5MG`) | Unique pharmacy stock keeping unit. |
| `name` | `String` | **Required** | Trimmed, 2–120 chars | Medication brand/display name. |
| `genericName` | `String` | Optional | Trimmed, max 120 chars | Generic pharmacological name. |
| `form` | `String` | **Required** | Enum: `Tablet`, `Capsule`, `Syrup`, `Injection`, `Ointment`, `Drops`, `Other` | Dosage form. |
| `strength` | `String` | **Required** | Trimmed (e.g., `5 mg`, `500 mg`) | Unit strength. |
| `stockQuantity` | `Number` | **Required** | Integer `>= 0`, default `0` | Decremented atomically via `{ _id, stockQuantity: { $gte: qty } }` on dispense. |
| `reorderLevel` | `Number` | **Required** | Integer `>= 0`, default `10` | Triggers low-stock alert badge. |
| `unitPrice` | `Object` | **Required** | Embedded `{ amountMinor: Number (Integer >= 0), currencyCode: String (3-letter ISO) }` | Authoritative minor-unit price for pharmacy billing integration. |
| `isActive` | `Boolean` | **Required** | `true` | Soft-archive flag. |
| `updatedBy` | `ObjectId` | Optional | Ref: `User` | Last stock/catalog updater. |

### 2.19 `hospitalsettings` (`HospitalSettings`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `key` | `String` | **Required** | Unique singleton key (`'default'`) | Ensures a single active config document. |
| `currencyCode` | `String` | **Required** | Uppercase 3-letter ISO code, default `'USD'` | Configurable billing currency. |
| `currencySymbol` | `String` | **Required** | Max 5 chars, default `'$'` | Display symbol across UI/invoices. |
| `minorUnitDigits` | `Number` | **Required** | Integer enum `[0, 2, 3]`, default `2` | Currency minor-unit decimals (e.g., `2` for `USD`/`EUR`/`BDT`, `0` for `JPY`, `3` for `KWD`). |
| `defaultTaxRatePercent` | `Number` | **Required** | `0`, range `0–100` | Default invoice tax unless overridden by `ServiceCatalog` item. |
| `requireBedCleaning` | `Boolean` | **Required** | `true` | When `true`, discharged beds enter `Cleaning` before `Available`. |
| `allowPartialPaymentDischarge` | `Boolean` | **Required** | `false` | When `true`, `Accountant` may clear inpatient discharge with `Partially_Paid` status. |
| `updatedBy` | `ObjectId` | Optional | Ref: `User` (`Super Admin` or `Accountant`) | Config change audit attribution. |

### 2.20 `counters` (`Counter`)
| Field | Data Type | Req / Opt | Default / Constraints | Privacy & Integrity Notes |
| :--- | :--- | :--- | :--- | :--- |
| `key` | `String` | **Required** | Unique (e.g., `MRN-2026`, `INV-2026`) | Sequence bucket identifier. |
| `seq` | `Number` | **Required** | Integer `>= 0`, default `0` | Incremented atomically via `$inc: { seq: 1 }`. |

---

## 4. ObjectId Relationships

| Parent Collection | Child / Linked Collection | Relationship | Foreign Key Field(s) | Referential Rule |
| :--- | :--- | :---: | :--- | :--- |
| `users` | `doctorprofiles` | `1 : 0..1` | `DoctorProfile.userId` | Only `role: 'doctor'` users have a `DoctorProfile`. |
| `users` | `patients` | `1 : 0..1` | `Patient.userId` | Optional portal login link; `Patient` exists even without portal login. |
| `departments` | `doctorprofiles` | `1 : N` | `DoctorProfile.departmentId` | Department deactivation blocked if active doctors remain assigned (or requires reassignment). |
| `patients` | `appointments`, `vitals`, `encounters`, `prescriptions`, `laborders`, `admissions`, `invoices` | `1 : N` | `*.patientId` | Hard deletion of `Patient` prohibited once any clinical or billing record exists. |
| `appointments` | `vitals`, `encounters`, `invoices` | `1 : 0..N` | `*.appointmentId` | Links outpatient visit artifacts cleanly. |
| `encounters` | `prescriptions`, `laborders` | `1 : N` | `*.encounterId` | Clinical orders trace directly to authoring encounter. |
| `wards` | `beds` | `1 : N` | `Bed.wardId` | Beds always belong to a configured ward. |
| `admissions` | `beds` | `1 : 0..1` | `Bed.currentAdmissionId`, `Admission.currentBedId` | Synchronized atomically during admit, transfer, and discharge. |
| `admissions` | `vitals`, `encounters`, `laborders`, `invoices` | `1 : N` | `*.admissionId` | Aggregates multi-day inpatient care and billing. |
| `servicecatalogs` | `laborders`, `wards`, `invoices` | `1 : N` | `serviceId` / `dailyRateServiceId` | Snapshots price/name onto historical records so future fee updates do not mutate past invoices. |
| `invoices` | `paymenttransactions` | `1 : N` | `PaymentTransaction.invoiceId` | Append-only financial ledger children. |

---

## 5. Embedded vs Referenced Data Decisions

| Data Pair | Choice | Architectural & Privacy Rationale |
| :--- | :--- | :--- |
| **`Patient` → `address`, `emergencyContact`, `allergies[]`, `chronicConditions[]`** | **Embedded** | Bounded small arrays/objects always read alongside patient EMR header; eliminates extra `$lookup` joins while allergies remain projection-masked from non-clinical roles. |
| **`Patient` → `appointments`, `vitals`, `encounters`, `prescriptions`, `laborders`, `invoices`** | **Referenced (`ObjectId`)** | Unbounded lifetime growth per patient would breach MongoDB's 16 MB BSON limit and mix Tier 2 PHI with Tier 3 financial/scheduling data. Separate collections allow independent pagination and strict RBAC isolation (`Accountant` never touches `encounters`). |
| **`Encounter` → `addendums[]`** | **Embedded** | Low cardinality (typically 0–5 corrections per encounter); atomic append on finalized encounter preserves a self-contained legal/clinical record. |
| **`Prescription` → `medications[]`** | **Embedded** | A prescription typically contains 1–10 medication items created and finalized together as an atomic clinical document. |
| **`LabOrder` → `results[]`** | **Embedded** | Structured parameters (e.g., CBC panel rows) belong strictly to one order and are published/read together as one report. |
| **`Ward` → `beds`** | **Referenced (`ObjectId`)** | Concurrency & atomic locking: assigning or transferring a bed uses an atomic conditional update on `beds` (`{ _id, status: 'Available' }`) without contending on the parent `Ward` document. |
| **`Admission` → `bedHistory[]`** | **Embedded** | Bounded small history (typically 1–5 bed moves per stay) providing fast single-document stay timeline reconstruction. |
| **`Invoice` → `lineItems[]`** | **Embedded** | Fixed snapshot of billed items at invoice issuance; guarantees historical invoice immutability even if `ServiceCatalog` prices change later. |
| **`Invoice` → `PaymentTransaction`** | **Referenced (`ObjectId`)** | Append-only financial ledger queries (`GET /api/finance/summary` by date range, payment method, and `recordedBy` cashier) scale cleanly via indexed aggregations without rewriting the parent `Invoice`. |

---

## 6. Unique Constraints

| Collection | Index Definition | Type | Purpose |
| :--- | :--- | :--- | :--- |
| `users` | `{ email: 1 }` | Unique | Prevents duplicate login identities. |
| `departments` | `{ code: 1 }`, `{ name: 1 }` | Unique | Prevents duplicate department identifiers. |
| `doctorprofiles` | `{ userId: 1 }`, `{ licenseNumber: 1 }` | Unique | Enforces 1:1 doctor user mapping & unique medical license. |
| `patients` | `{ mrn: 1 }` | Unique | Guarantees unique hospital Medical Record Number. |
| `patients` | `{ userId: 1 }` | Unique + Sparse (`partialFilterExpression: { userId: { $type: 'objectId' } }`) | Allows multiple non-portal patients (`userId: null`) while enforcing 1:1 linkage when a portal account exists. |
| `appointments` | `{ appointmentNo: 1 }` | Unique | Unique booking number. |
| `appointments` | `{ doctorId: 1, scheduledStart: 1 }` | Partial Unique (`status` in `['Scheduled', 'Checked_In', 'In_Triage', 'Ready_For_Doctor', 'In_Consultation']`) | Database-level safety net preventing double-booked active doctor slots even under concurrent requests. |
| `encounters` | `{ encounterNo: 1 }` | Unique | Unique encounter identifier. |
| `prescriptions` | `{ prescriptionNo: 1 }` | Unique | Unique prescription identifier. |
| `laborders` | `{ orderNo: 1 }` | Unique | Unique lab order identifier. |
| `wards` | `{ code: 1 }`, `{ name: 1 }` | Unique | Unique ward code and display name. |
| `beds` | `{ wardId: 1, bedNumber: 1 }` | Compound Unique | Prevents duplicate bed numbers within the same ward. |
| `admissions` | `{ admissionNo: 1 }` | Unique | Unique inpatient admission identifier. |
| `servicecatalogs` | `{ code: 1 }` | Unique | Unique service/billing code. |
| `invoices` | `{ invoiceNo: 1 }` | Unique | Unique sequential/formatted invoice number. |
| `paymenttransactions` | `{ transactionNo: 1 }` | Unique | Unique ledger transaction reference. |
| `storedfiles` | `{ storageKey: 1 }` | Unique | Prevents storage key collisions. |
| `medications` | `{ sku: 1 }` | Unique | Unique pharmacy SKU identifier. |
| `hospitalsettings` | `{ key: 1 }` | Unique | Guarantees singleton facility settings document. |
| `counters` | `{ key: 1 }` | Unique | Guarantees unique atomic sequence buckets. |

---

## 7. Validation Rules

### 7.1 Field & Format Rules
- **Canonical Enums:** All status, role, gender, blood group, priority, and payment method fields must validate strictly against Mongoose `enum` lists.
- **Physiological Bounds (`Vitals`):** Numeric bounds enforced on `systolicBp` (40–300), `diastolicBp` (20–200, plus cross-field `diastolicBp < systolicBp`), `heartRate` (20–250), `temperatureC` (30–45), `spo2` (50–100).
- **Temporal Integrity (`Appointment` & `Admission`):** `scheduledEnd > scheduledStart`; `dateOfBirth <= now`; `dischargedAt >= admittedAt`.
- **Financial Integrity (`Invoice` & `PaymentTransaction` — Integer Minor Units Only):**
  - All monetary fields validate `Number.isInteger(value)` (`>= 0` for prices/subtotals/taxes/discounts/balances; `> 0` for `PaymentTransaction.amountMinor`). Floating-point storage of money is rejected at both Zod DTO and Mongoose schema layers.
  - Line-item math: `lineTotalMinor === unitPrice.amountMinor * quantity`; `taxAmountMinor === Math.round((taxableMinor * effectiveTaxRatePercent) / 100)` using integer rounding.
  - Invoice math: `quantity >= 1`, `discountAmountMinor <= subtotalMinor`, `totalAmountMinor === subtotalMinor - discountAmountMinor + taxTotalMinor`, `amountPaidMinor <= totalAmountMinor`, `balanceDueMinor === totalAmountMinor - amountPaidMinor`.
  - `PaymentTransaction.currencyCode === Invoice.currencyCode` and `PaymentTransaction.amountMinor <= Invoice.balanceDueMinor` (for `Payment`).
  - `voidOrRefundReason` required whenever `Invoice.status` transitions to `Void` or `Refunded`.

### 7.2 Immutability & Lifecycle Integrity Rules
- **Finalized Encounters & Prescriptions:** Once `status === 'Finalized'`, schema/service guards reject direct modifications to `chiefComplaint`, `clinicalNotes`, `diagnosis`, or `medications[]`. Only `addendums[]` push operations are permitted for encounters by an authorized Doctor.
- **Published Lab Reports:** Once `status === 'Published'`, `results[]` and `interpretation` cannot be silently overwritten.
- **Settled/Voided Invoices:** Once `status` is `Paid`, `Void`, or `Refunded`, `lineItems[]` and `discountAmountMinor` are locked.
- **Append-Only Collections:** `PaymentTransaction` and `AuditLog` reject `updateOne`, `findOneAndUpdate`, and `deleteOne` at both service and Mongoose hook levels.

---

## 8. Indexing Strategy

Beyond the unique constraints in Section 6, the following compound indexes support high-frequency queries (`PR-003`) while avoiding over-indexing write-heavy collections:

| Collection | Index Keys | Query Pattern Supported |
| :--- | :--- | :--- |
| `users` | `{ role: 1, isActive: 1 }` | Admin staff filtering & dashboard role counts. |
| `patients` | `{ lastName: 1, firstName: 1 }`, `{ phone: 1 }` | Receptionist/Doctor patient directory search & duplicate check. |
| `appointments` | `{ doctorId: 1, scheduledStart: 1, status: 1 }` | Doctor daily schedule & slot availability checks. |
| `appointments` | `{ patientId: 1, scheduledStart: -1 }` | Patient portal upcoming/past appointment history. |
| `appointments` | `{ status: 1, scheduledStart: 1 }` | Receptionist check-in board & Nurse triage queue (`Checked_In`). |
| `vitals` | `{ patientId: 1, recordedAt: -1 }` | Latest patient vitals & trend timeline. |
| `vitals` | `{ appointmentId: 1 }`, `{ admissionId: 1 }` | Visit/stay vitals lookup. |
| `encounters` | `{ patientId: 1, createdAt: -1 }` | Consolidated EMR history & Gemini clinical summarization fetch. |
| `encounters` | `{ doctorId: 1, status: 1, createdAt: -1 }` | Doctor's draft vs. finalized encounters list. |
| `prescriptions` | `{ patientId: 1, status: 1, createdAt: -1 }` | Patient portal finalized prescriptions view. |
| `laborders` | `{ patientId: 1, status: 1, createdAt: -1 }` | Patient published labs (`status: 'Published'`) & Doctor review. |
| `laborders` | `{ status: 1, priority: 1, createdAt: 1 }` | Active lab queue sorted by `STAT` / `Urgent` / `Routine`. |
| `beds` | `{ wardId: 1, status: 1 }` | Live bed availability board per ward. |
| `admissions` | `{ patientId: 1, status: 1 }`, `{ status: 1, updatedAt: -1 }` | Active inpatient census & discharge clearance queue. |
| `invoices` | `{ patientId: 1, createdAt: -1 }` | Patient billing history & Receptionist checkout lookup. |
| `invoices` | `{ status: 1, issuedAt: -1 }` | Accountant unpaid/partially-paid queue. |
| `medications` | `{ name: 1, isActive: 1 }`, `{ stockQuantity: 1, reorderLevel: 1 }` | Medication search & low-stock reorder queries. |
| `prescriptions` | `{ dispenseStatus: 1, status: 1, finalizedAt: 1 }` | Pharmacy dispense queue queries. |
| `paymenttransactions` | `{ invoiceId: 1, createdAt: 1 }`, `{ createdAt: -1, type: 1 }` | Invoice payment timeline & Accountant daily/monthly financial summaries. |
| `auditlogs` | `{ domain: 1, createdAt: -1 }`, `{ actorId: 1, createdAt: -1 }` | Super Admin security investigation & Accountant billing audit log filtering. |

---

## 9. Data Retention Rules

| Data Category | Collections | Retention & Lifecycle Policy |
| :--- | :--- | :--- |
| **Clinical EMR & Diagnostics** | `patients`, `vitals`, `encounters`, `prescriptions`, `laborders`, `admissions` | **Permanent / Soft-Archive Only:** Clinical records are never physically deleted (`delete` operations blocked). `Patient.isActive: false` preserves historical EMR integrity. |
| **Financial & Billing Ledger** | `invoices`, `paymenttransactions`, `servicecatalogs` | **Permanent / Void-Only:** Invoices are never deleted; cancellations use `status: 'Void'` with reason. `PaymentTransaction` is strictly append-only. |
| **Identity & Facility Config** | `users`, `departments`, `doctorprofiles`, `wards`, `beds` | **Soft-Deactivation (`isActive: false`):** Deactivated staff/departments/wards remain in MongoDB so historical `createdBy`, `doctorId`, and `wardId` references never break. |
| **Security & AI Audit Logs** | `auditlogs` | **Append-Only Retention:** Retained for security & compliance traceability (e.g., minimum 1–7 years in production; never pruned in dev without explicit archive policy). Contains zero raw PHI or secrets. |
| **Scheduling & Drafts** | `appointments`, unfinalized `Draft` records | Cancelled/No-Show appointments retained for operational metrics and patient history. Optional future cleanup policy may archive abandoned `Draft` invoices after stakeholder sign-off. |
| **Development Seed Data** | All collections (dev env) | Populated strictly with synthetic dummy records (`SC-006`); dev reset scripts drop/re-seed only when `NODE_ENV === 'development'`. |

---

## 10. Sample JSON Documents (Synthetic Development Data)

### 10.1 `users` (Doctor & Patient Examples — `passwordHash` omitted from API projections)
```json
{
  "_id": "675300000000000000000102",
  "fullName": "Dr. Ayesha Rahman",
  "email": "ayesha.rahman@medicare.local",
  "passwordHash": "$2b$12$exampleBcryptHashNotARealSecret00000000000000000000",
  "role": "doctor",
  "phone": "+1-555-0102",
  "isActive": true,
  "tokenVersion": 0,
  "lastLoginAt": "2026-12-06T07:30:00.000Z",
  "createdBy": "675300000000000000000101",
  "createdAt": "2026-12-01T08:00:00.000Z",
  "updatedAt": "2026-12-06T07:30:00.000Z"
}
```

### 10.2 `patients`
```json
{
  "_id": "675300000000000000000201",
  "mrn": "MRN-2026-0001",
  "userId": "675300000000000000000106",
  "firstName": "Tariq",
  "lastName": "Hasan",
  "dateOfBirth": "1988-04-12T00:00:00.000Z",
  "gender": "male",
  "bloodGroup": "O+",
  "phone": "+1-555-0199",
  "email": "tariq.hasan@example.local",
  "address": {
    "line1": "42 Oakridge Avenue",
    "city": "Metro City",
    "state": "MC",
    "postalCode": "10001"
  },
  "emergencyContact": {
    "name": "Nadia Hasan",
    "relationship": "Spouse",
    "phone": "+1-555-0198"
  },
  "allergies": [
    {
      "substance": "Penicillin",
      "reaction": "Skin rash",
      "severity": "moderate",
      "recordedAt": "2026-12-06T08:15:00.000Z"
    }
  ],
  "chronicConditions": ["Mild Hypertension"],
  "registeredBy": "675300000000000000000103",
  "isActive": true,
  "createdAt": "2026-12-06T08:00:00.000Z",
  "updatedAt": "2026-12-06T08:15:00.000Z"
}
```

### 10.3 `appointments`
```json
{
  "_id": "675300000000000000000301",
  "appointmentNo": "APT-2026-0001",
  "patientId": "675300000000000000000201",
  "doctorId": "675300000000000000000102",
  "departmentId": "675300000000000000000011",
  "scheduledStart": "2026-12-06T09:00:00.000Z",
  "scheduledEnd": "2026-12-06T09:20:00.000Z",
  "visitType": "new_consultation",
  "reason": "Elevated blood pressure follow-up and fatigue",
  "status": "Ready_For_Doctor",
  "statusUpdatedAt": "2026-12-06T08:55:00.000Z",
  "statusUpdatedBy": "675300000000000000000104",
  "createdBy": "675300000000000000000103",
  "createdAt": "2026-12-05T14:00:00.000Z",
  "updatedAt": "2026-12-06T08:55:00.000Z"
}
```

### 10.4 `vitals`
```json
{
  "_id": "675300000000000000000401",
  "patientId": "675300000000000000000201",
  "appointmentId": "675300000000000000000301",
  "admissionId": null,
  "systolicBp": 142,
  "diastolicBp": 90,
  "heartRate": 78,
  "temperatureC": 36.8,
  "respiratoryRate": 16,
  "spo2": 98,
  "weightKg": 76.5,
  "heightCm": 175,
  "notes": "Patient rested 5 minutes prior to BP check.",
  "recordedBy": "675300000000000000000104",
  "recordedAt": "2026-12-06T08:54:00.000Z",
  "createdAt": "2026-12-06T08:54:00.000Z",
  "updatedAt": "2026-12-06T08:54:00.000Z"
}
```

### 10.5 `encounters`
```json
{
  "_id": "675300000000000000000501",
  "encounterNo": "ENC-2026-0001",
  "patientId": "675300000000000000000201",
  "doctorId": "675300000000000000000102",
  "appointmentId": "675300000000000000000301",
  "admissionId": null,
  "encounterType": "outpatient",
  "chiefComplaint": "Mild morning headaches and fatigue for 1 week.",
  "clinicalNotes": "Alert and oriented. BP elevated at 142/90. Ordered lipid profile and CBC.",
  "diagnosis": "Stage 1 Hypertension (under evaluation)",
  "careInstructions": "Low-sodium diet, daily home BP log, return with lab results in 1 week.",
  "status": "Finalized",
  "finalizedAt": "2026-12-06T09:18:00.000Z",
  "finalizedBy": "675300000000000000000102",
  "addendums": [],
  "createdAt": "2026-12-06T09:02:00.000Z",
  "updatedAt": "2026-12-06T09:18:00.000Z"
}
```

### 10.6 `prescriptions`
```json
{
  "_id": "675300000000000000000601",
  "prescriptionNo": "RX-2026-0001",
  "encounterId": "675300000000000000000501",
  "patientId": "675300000000000000000201",
  "doctorId": "675300000000000000000102",
  "medications": [
    {
      "name": "Amlodipine",
      "dosage": "5 mg",
      "frequency": "Once daily",
      "duration": "14 days",
      "route": "Oral",
      "instructions": "Take in the morning after breakfast."
    }
  ],
  "notes": "Monitor for ankle swelling or dizziness.",
  "status": "Finalized",
  "finalizedAt": "2026-12-06T09:18:00.000Z",
  "createdAt": "2026-12-06T09:15:00.000Z",
  "updatedAt": "2026-12-06T09:18:00.000Z"
}
```

### 10.7 `laborders`
```json
{
  "_id": "675300000000000000000701",
  "orderNo": "LAB-2026-0001",
  "patientId": "675300000000000000000201",
  "encounterId": "675300000000000000000501",
  "admissionId": null,
  "orderedBy": "675300000000000000000102",
  "serviceId": "675300000000000000000902",
  "testName": "Complete Blood Count (CBC)",
  "priority": "Routine",
  "clinicalIndication": "Evaluate fatigue",
  "status": "Published",
  "sampleCollectedBy": "675300000000000000000104",
  "sampleCollectedAt": "2026-12-06T09:30:00.000Z",
  "results": [
    {
      "parameter": "Hemoglobin",
      "value": "14.2",
      "unit": "g/dL",
      "referenceRange": "13.5 - 17.5",
      "flag": "Normal"
    }
  ],
  "interpretation": "All CBC parameters within reference range.",
  "attachmentFileIds": [],
  "publishedBy": "675300000000000000000102",
  "publishedAt": "2026-12-06T11:00:00.000Z",
  "createdAt": "2026-12-06T09:16:00.000Z",
  "updatedAt": "2026-12-06T11:00:00.000Z"
}
```

### 10.8 `invoices` & `paymenttransactions` (Integer Minor Units)
```json
{
  "_id": "675300000000000000001101",
  "invoiceNo": "INV-2026-0001",
  "patientId": "675300000000000000000201",
  "appointmentId": "675300000000000000000301",
  "admissionId": null,
  "currencyCode": "USD",
  "minorUnitDigits": 2,
  "lineItems": [
    {
      "serviceId": "675300000000000000000901",
      "code": "CONS-CARD",
      "description": "Cardiology Outpatient Consultation",
      "quantity": 1,
      "unitPrice": { "amountMinor": 8000, "currencyCode": "USD" },
      "taxAmountMinor": 0,
      "lineTotalMinor": 8000
    },
    {
      "serviceId": "675300000000000000000902",
      "code": "LAB-CBC",
      "description": "Complete Blood Count (CBC)",
      "quantity": 1,
      "unitPrice": { "amountMinor": 2500, "currencyCode": "USD" },
      "taxAmountMinor": 0,
      "lineTotalMinor": 2500
    }
  ],
  "subtotalMinor": 10500,
  "discountAmountMinor": 0,
  "taxTotalMinor": 0,
  "totalAmountMinor": 10500,
  "amountPaidMinor": 10500,
  "balanceDueMinor": 0,
  "status": "Paid",
  "issuedBy": "675300000000000000000103",
  "issuedAt": "2026-12-06T09:25:00.000Z",
  "createdAt": "2026-12-06T09:25:00.000Z",
  "updatedAt": "2026-12-06T09:28:00.000Z"
}
```

```json
{
  "_id": "675300000000000000001201",
  "transactionNo": "TXN-2026-0001",
  "invoiceId": "675300000000000000001101",
  "patientId": "675300000000000000000201",
  "type": "Payment",
  "method": "Card_Sim",
  "amountMinor": 10500,
  "currencyCode": "USD",
  "recordedBy": "675300000000000000000103",
  "notes": "Simulated front-desk checkout payment ($105.00)",
  "createdAt": "2026-12-06T09:28:00.000Z"
}
```

### 10.9 `auditlogs` (Non-PHI Security & AI Audit Example)
```json
{
  "_id": "675300000000000000001401",
  "actorId": "675300000000000000000102",
  "actorRole": "doctor",
  "action": "AI_CLINICAL_SUMMARY",
  "domain": "ai",
  "resourceType": "Patient",
  "resourceId": "675300000000000000000201",
  "outcome": "SUCCESS",
  "metadata": {
    "feature": "notes-summary",
    "latencyMs": 1420,
    "piiStripped": true
  },
  "ipAddress": "127.0.0.1",
  "createdAt": "2026-12-06T09:01:00.000Z"
}
```

### 10.10 `medications` (Pharmacy Inventory Example)
```json
{
  "_id": "675300000000000000001501",
  "sku": "MED-AMLO-5MG",
  "name": "Amlodipine",
  "genericName": "Amlodipine Besylate",
  "form": "Tablet",
  "strength": "5 mg",
  "stockQuantity": 250,
  "reorderLevel": 40,
  "unitPrice": { "amountMinor": 75, "currencyCode": "USD" },
  "isActive": true,
  "updatedBy": "675300000000000000000101",
  "createdAt": "2026-12-01T08:00:00.000Z",
  "updatedAt": "2026-12-06T09:00:00.000Z"
}
```

### 10.11 `hospitalsettings` (Configurable Rules Example)
```json
{
  "_id": "675300000000000000001601",
  "key": "default",
  "currencyCode": "USD",
  "currencySymbol": "$",
  "minorUnitDigits": 2,
  "defaultTaxRatePercent": 5,
  "requireBedCleaning": true,
  "allowPartialPaymentDischarge": false,
  "updatedBy": "675300000000000000000101",
  "createdAt": "2026-12-01T08:00:00.000Z",
  "updatedAt": "2026-12-06T08:00:00.000Z"
}
```

---

## 11. Mermaid Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    User ||--o| DoctorProfile : "has_profile"
    User ||--o| Patient : "portal_account"
    Department ||--o{ DoctorProfile : "employs"
    Department ||--o{ Appointment : "schedules_in"
    Department ||--o{ Ward : "contains"

    Patient ||--o{ Appointment : "books"
    User ||--o{ Appointment : "attends_as_doctor"
    Patient ||--o{ Vitals : "has_vitals"
    Appointment ||--o{ Vitals : "captures_triage"
    Appointment ||--o| Encounter : "produces"

    Patient ||--o{ Encounter : "has_emr"
    User ||--o{ Encounter : "authors_as_doctor"
    Encounter ||--o{ Prescription : "issues"
    Encounter ||--o{ LabOrder : "requests"

    Patient ||--o{ Admission : "admitted_for"
    Ward ||--o{ Bed : "contains_beds"
    Bed ||--o| Admission : "occupied_by"
    Admission ||--o{ Vitals : "ward_vitals"
    Admission ||--o{ Encounter : "inpatient_rounds"
    Admission ||--o{ LabOrder : "inpatient_labs"

    ServiceCatalog ||--o{ LabOrder : "defines_test"
    ServiceCatalog ||--o{ Ward : "daily_bed_rate"
    Patient ||--o{ Invoice : "billed_to"
    Appointment ||--o{ Invoice : "billed_for"
    Admission ||--o{ Invoice : "stay_billed_for"
    Invoice ||--o{ PaymentTransaction : "settled_by"

    LabOrder ||--o{ StoredFile : "attaches"
    Medication ||--o{ Prescription : "referenced_by"
    User ||--o{ HospitalSettings : "configures"
    User ||--o{ AuditLog : "triggers"
```

---

## Assumptions

1. **Monetary Representation (Integer Minor Units):** Monetary values are **never** stored as floating-point decimal numbers. Every monetary value uses integer minor units (`amountMinor` or `*Minor`) paired with `currencyCode`, governed by `HospitalSettings.minorUnitDigits` (`0`, `2`, or `3`), and formatted in the UI by dividing `amountMinor / (10 ** minorUnitDigits)`.
2. **Nurse Lab Publishing Default:** `User.permissions.canPublishLabResults` defaults to `false` and may only be granted or revoked by `super_admin`.
3. **File Attachments Active in v1:** `storedfiles` and `LabOrder.attachmentFileIds` are active for v1 PDF/image lab report uploads.
4. **Atomic Sequence Numbers:** Human-readable IDs (`MRN-YYYY-NNNN`, `INV-YYYY-NNNN`, etc.) use the atomic `counters` collection.
5. **Configurable Inpatient & Billing Rules:** `HospitalSettings` stores `currencyCode`, `currencySymbol`, `minorUnitDigits`, `defaultTaxRatePercent`, `requireBedCleaning`, and `allowPartialPaymentDischarge` rather than hardcoding them.

---

## Remaining Unresolved Questions

None — all database design decisions are finalized and ready for implementation upon user approval.
