# REVA

**Your recovery, supported.**

*Healthcare Technology · Digital Health · Post-Discharge Recovery Companion*

REVA is a digital post-discharge recovery companion designed to help patients stay connected to their clinician-assigned recovery plan, authorized caregivers, and appropriate healthcare support after leaving the hospital.

> **Important Notice:** REVA is currently in active development. The frontend operates as a standalone interactive prototype using fictional demo data, and the Express.js backend API, Supabase Auth integration foundation, and PostgreSQL schema migrations are prepared and tested locally with mocked Supabase clients. **Live Supabase provisioning, live database validation, and frontend-to-backend integration have not yet been completed.** REVA is not production-ready.

---

## Table of Contents

1. [Project Introduction](#1-project-introduction)
2. [The Problem](#2-the-problem)
3. [Our Solution](#3-our-solution)
4. [Key Features](#4-key-features)
5. [How REVA Works](#5-how-reva-works)
6. [System Architecture](#6-system-architecture)
7. [Technical Implementation](#7-technical-implementation)
8. [API Documentation](#8-api-documentation)
9. [Database Design](#9-database-design)
10. [Security and Privacy](#10-security-and-privacy)
11. [Project Structure](#11-project-structure)
12. [Installation and Local Development](#12-installation-and-local-development)
13. [Testing](#13-testing)
14. [Current Development Status](#14-current-development-status)
15. [Roadmap](#15-roadmap)
16. [Medical Safety Disclaimer](#16-medical-safety-disclaimer)
17. [Contributing](#17-contributing)
18. [Vision](#18-vision)

---

## 1. Project Introduction

Hospital discharge does not mean recovery is complete. After returning home, patients must follow recovery instructions, monitor their symptoms and comfort, keep track of prescribed medications, attend follow-up appointments, and know when and how to seek appropriate clinical attention.

REVA organizes these post-discharge activities into one structured, accessible digital workspace built around three distinct roles: **Patients**, **Clinicians**, and **Caregivers**. Its design emphasizes clarity, calm mobile-first workflows for patients, desktop-friendly oversight for clinicians, and strict consent-based boundaries for family caregivers.

---

## 2. The Problem

Transitions from hospital to home introduce practical coordination gaps for both patients and care teams:

- **Disconnection after discharge:** Patients leave structured inpatient care with limited day-to-day continuity before their next clinic visit.
- **Fragmented recovery instructions:** Written discharge sheets, activity restrictions, milestones, and follow-up dates are easy to lose or misinterpret.
- **Limited visibility between appointments:** Clinicians have little structured context on how a patient is progressing between scheduled visits.
- **Unstructured medication tracking:** Recording whether prescribed doses were taken, delayed, or skipped is often manual or inconsistent.
- **Difficulty communicating recovery concerns:** Patients may be unsure what details to share with their care team or how to report changes clearly.
- **Unstructured caregiver involvement:** Family members often help manage recovery without a clear, consent-based view that respects patient autonomy and clinical boundaries.

---

## 3. Our Solution

REVA connects patients, clinicians, and caregivers through role-separated workspaces backed by a structured REST API and relational data model designed for row-level authorization.

### Patient Experience
- **Personal recovery dashboard** with progress summary, medication card, next appointment, and quick shortcuts.
- **Clinician-assigned recovery plans** with clear instructions, milestones, and completion toggles.
- **Structured daily check-ins** capturing pain score (`0–10`), mobility status, wound observations, overall feeling, and optional notes.
- **Medication adherence tracking** recording patient-reported dose status (`taken`, `skipped`, `delayed`, `not_recorded`) without altering prescriptions.
- **Follow-up appointment visibility** displaying scheduled visit dates and care team context.
- **Emergency guidance access** available outside messaging workflows, directing users experiencing emergencies to contact local emergency services or go to the nearest emergency department.

### Clinician Experience
- **Desktop patient overview dashboard** with assigned patient list, search, status filters, pending check-in counts, review queue, and future-filtered upcoming appointment metrics.
- **Recovery plan management** via backend API for creating plans and updating permitted plan items for actively assigned patients.
- **Daily check-in visibility** with deterministic administrative triage flags highlighting elevated pain, concerning wound observations, or struggling status.
- **Medication plan and appointment APIs** for assigned patients only.
- **Clinical review workflows** (interactive in the frontend demo; dedicated backend `clinical_reviews` API endpoints still in development).

### Caregiver Experience
- **Consent-based read-only access** to permitted recovery information, milestones, adherence status, and appointment dates.
- **Privacy and autonomy safeguards** preventing caregivers from modifying clinician instructions, prescriptions, or appointments, and omitting private free-text patient notes and clinician notes from caregiver API responses.

### Implementation Boundary Overview

| Capability | Frontend Demo (`src/`) | Backend API (`server/`) | Live Database / Integration |
| --- | --- | --- | --- |
| Role selection & auth | Fictional role switcher (no password) | Auth routes & JWT middleware implemented | Live Supabase Auth not connected |
| Recovery plans & milestones | Interactive local state | REST API implemented (mock-tested) | Migrations prepared, not executed |
| Daily check-ins & review flags | Synced in-session across demo views | REST API + deterministic flagger implemented | Migrations prepared, not executed |
| Medication plans & adherence | Interactive demo checklist | REST API implemented (mock-tested) | Migrations prepared, not executed |
| Appointments | Demo cards & upcoming filter | REST API implemented (mock-tested) | Migrations prepared, not executed |
| Caregiver read-only access | Read-only demo dashboard | Consent & permission middleware implemented | Migrations prepared, not executed |
| Clinical reviews API | Demo "Mark reviewed" state update | Schema & RLS prepared | API routes not yet implemented |
| Patient–clinician messaging | Care team contact info modal | Schema & RLS prepared | API routes not yet implemented |

---

## 4. Key Features

- **Structured Recovery Plans:** Organizes clinician-assigned instructions into categorized items (`mobility`, `wound_care`, `medication`, `follow_up`, `nutrition`, `monitoring`, `general`). Patients can mark items complete, while clinical instruction fields remain immutable to patients at both the API and database trigger layers.
- **Guided Daily Check-Ins:** Standardizes daily self-reporting across a `0–10` integer pain scale, mobility status, wound observations, overall feeling, and optional notes. Check-ins can be linked to an owned recovery plan and are sorted newest-first with pagination.
- **Transparent Review Flagging:** A deterministic, rule-based backend utility (`server/src/utils/reviewFlags.ts`) evaluates check-ins for administrative triage prioritization based on a configurable elevated pain threshold (`CHECKIN_ELEVATED_PAIN_THRESHOLD`, default `7/10`), normalized wound observation keywords (excluding explicit benign/negated phrases such as `"clean and dry"` or `"no redness"`), and `"struggling"` overall feeling. Computed flags remain strictly separate from clinician-confirmed review status and never diagnose conditions or recommend treatments.
- **Medication Adherence Without Prescribing:** Patients record whether scheduled doses were `taken`, `skipped`, `delayed`, or `not_recorded`. The API blocks any patient attempt to modify medication names, doses, or instructions and provides no dosing advice.
- **Consent-Driven Caregiver Access:** Caregiver access requires an active, non-revoked consent record plus granular permission flags (`view_recovery_plan`, `view_milestones`, `view_medications`, `view_appointments`, `view_checkins`).
- **Role-Based Access Control:** Separate workflows and server-side checks distinguish patients, clinicians, and caregivers using database-verified identities rather than client-supplied roles or IDs.

REVA does **not** diagnose diseases, prescribe medications, or generate automated medical recommendations.

---

## 5. How REVA Works

1. A patient is onboarded to REVA following hospital discharge (public self-registration supports patients only; clinician and caregiver onboarding requires authorized workflows).
2. The patient views their clinician-assigned recovery plan, milestones, medications, and scheduled follow-ups.
3. The patient records daily recovery check-ins and medication adherence updates.
4. Deterministic triage flags highlight check-ins that may warrant closer clinician attention, and authorized reports become accessible to the patient's actively assigned clinician.
5. Clinicians review reports, update recovery plans, and manage appointments for assigned patients.
6. Authorized caregivers stay informed through read-only, consent-scoped access granted by the patient.

```mermaid
flowchart LR
  A[Patient Discharged<br/>from Hospital] --> B[Accesses Assigned<br/>Recovery Plan]
  B --> C[Submits Daily Check-In<br/>& Adherence Logs]
  C --> D{Deterministic<br/>Triage Flag Check}
  D -->|Standard| E[Available to<br/>Assigned Clinician]
  D -->|Flagged for Review| F[Highlighted in<br/>Clinician Review Queue]
  F --> E
  E --> G[Clinician Reviews &<br/>Manages Plan / Appointments]
  B --> H[Caregiver Views Permitted<br/>Info via Active Consent]
  C --> H
```

---

## 6. System Architecture

REVA uses a decoupled frontend and backend architecture within a single repository:

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide icons (`src/`)
- **Backend API:** Node.js, Express 4, TypeScript (`NodeNext` ESM), Helmet, CORS allowlist (`server/`)
- **Validation:** Zod 4 for both environment configuration and strict request/parameter validation
- **Database (Schema Prepared):** Supabase PostgreSQL with SQL migrations and Row Level Security (RLS) policies (`server/supabase/migrations/`)
- **Authentication (Foundation Implemented):** Supabase Auth (`@supabase/supabase-js`) with stateless JWT verification
- **Testing:** Vitest 5 for backend tests (`server/tests/`); Node's built-in test runner (`node:test` via `tsx`) for frontend utility tests (`src/utils/recoveryLogic.test.ts`)

```mermaid
flowchart TD
  U[Patient / Clinician / Caregiver] --> FE[React + TypeScript Frontend<br/>Vite · Tailwind CSS]
  FE -. "Planned integration<br/>(currently uses fictional demo data)" .-> API[Express.js REST API<br/>Helmet · CORS · Zod · Error Handling]
  API --> AUTH[Authentication & Authorization Layer<br/>Bearer JWT · Role · Ownership ·<br/>Active Assignment · Caregiver Consent]
  AUTH --> DB[(Supabase PostgreSQL + RLS<br/>15 Tables · Constraints · Triggers<br/>Migrations Prepared, Not Connected Live)]
```

### Separation of Responsibilities

| Layer | Responsibility |
| --- | --- |
| **React Frontend (`src/`)** | Responsive patient/caregiver mobile-first UI, desktop clinician dashboard, local form validation, emergency guidance modal. Currently uses in-memory fictional demo data and does **not** connect to the backend yet. |
| **Express.js API (`server/src/`)** | Stateless REST endpoints, request ID tracking, security headers (`helmet`), explicit CORS origin allowlist, `100kb` payload limits, centralized error formatting, and Zod validation. |
| **Auth & Authorization (`middleware/`, `services/`)** | Bearer token extraction, Supabase Auth verification, database-backed profile/role resolution, ownership/assignment/consent checks, and mass-assignment prevention. |
| **Supabase PostgreSQL + RLS (`server/supabase/`)** | Relational schema, foreign-key integrity, check constraints, cross-table ownership triggers, column immutability triggers, and RLS policies. **Not yet provisioned or executed against a live Supabase project.** |

---

## 7. Technical Implementation

### Backend Application Structure
- `server/src/app.ts` builds the Express application with `createApp(options?)`, disabling `x-powered-by`, enabling Helmet and explicit CORS allowlisting (wildcards rejected), attaching safe `X-Request-Id` headers, parsing JSON/URL-encoded bodies up to `100kb`, mounting `/api/v1` routes, and wiring `notFoundMiddleware` and `errorMiddleware`.
- `server/src/server.ts` loads validated configuration from `server/src/config/env.ts` and starts the HTTP server independently of Vite.
- `server/src/utils/ApiError.ts` and `server/src/utils/ApiResponse.ts` standardize JSON response envelopes (`{ success, message, data, meta? }` and `{ success: false, error: { code, message, details?, requestId? } }`).

### Supabase Client Isolation (`server/src/config/supabase.ts`)
Three stateless client factories disable browser-style session persistence (`autoRefreshToken: false`, `persistSession: false`, `detectSessionInUrl: false`):
- `createPublicSupabaseClient()` — anon key, used only for `signUp` and `signInWithPassword`.
- `createUserSupabaseClient(accessToken)` — anon key bound to the caller's Bearer JWT so routine reads and writes run under caller identity and PostgreSQL RLS.
- `createAdminSupabaseClient()` — service-role key, isolated strictly for initial patient profile provisioning when email confirmation withholds a session JWT, compensating rollback on failed registration, and future admin-only workflows.

### Authentication & Provisioning (`server/src/services/auth.service.ts`)
- Self-registration (`POST /api/v1/auth/register`) permits **patients only**. Any non-`patient` `role` claim (case-insensitive) is rejected with `403 SELF_REGISTRATION_ROLE_FORBIDDEN` before calling Supabase Auth.
- Handles email confirmation enabled (`session === null`, `requiresEmailConfirmation: true`) and performs compensating rollback (`profiles` delete + `auth.admin.deleteUser`) if profile or patient sub-profile creation fails.
- Login and logout never log passwords, access tokens, or refresh tokens.

### Authorization Middleware & Access Services
- `requireAuthenticated` (`server/src/middleware/auth.middleware.ts`) extracts `Authorization: Bearer <token>`, verifies it via `auth.getUser(token)`, rejects missing/malformed/invalid/expired tokens (`401`), loads `profiles` and role sub-profile IDs from PostgreSQL, and fails closed with `403 PROFILE_NOT_FOUND` if no profile exists.
- `requireRole(...roles)`, `requirePatientOwnership()`, `requireActiveClinicianAssignment()`, and `requireActiveCaregiverConsent()` (`server/src/middleware/authorize.middleware.ts`) enforce role and relationship checks from database records.
- Shared helpers in `server/src/services/access.service.ts` (`hasPatientOwnership`, `hasActiveClinicianAssignment`, `hasActiveCaregiverPermission`, `canReadPatientResource`) reuse identical checks across clinical controllers and single-resource lookups.

### Input Validation & Review Flagging
- Strict Zod schemas (`.strict()`) under `server/src/schemas/` reject unknown fields, validate UUID route parameters, calendar dates, ISO 8601 timestamps with timezone offsets, pain scores (`0–10` integers), array length bounds, and pagination (`page >= 1`, `limit 1–50`).
- Deterministic triage flagging lives in `server/src/utils/reviewFlags.ts`, separate from clinician-confirmed review status (`in_review`, `reviewed`).

---

## 8. API Documentation

Base prefix (default): `/api/v1`

> All 21 endpoints listed below exist in `server/src/routes/`. Live database operations require configuring a Supabase project in `server/.env`.

### Health

| Method | Path | Auth | Access | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/health` | None | Public | Returns service status, name (`REVA API`), version, and ISO server timestamp. |

**Example response (`200 OK`):**
```json
{
  "success": true,
  "message": "REVA API is running",
  "data": {
    "status": "ok",
    "service": "REVA API",
    "version": "1.0.0",
    "timestamp": "2026-12-24T08:00:00.000Z"
  }
}
```

### Authentication

| Method | Path | Auth | Access | Purpose |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/auth/register` | None | Public (patient only) | Registers a patient account (`role` must be omitted or `"patient"`). Handles email confirmation flows. |
| `POST` | `/api/v1/auth/login` | None | Public | Authenticates via Supabase Auth and returns safe user profile and session summary. |
| `POST` | `/api/v1/auth/logout` | Bearer JWT | Authenticated | Revokes the caller's session with local scope. |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Authenticated | Returns the authenticated user's profile and DB-verified role/sub-profile ID. |

**Example registration request (`POST /api/v1/auth/register`):**
```json
{
  "email": "patient@example.com",
  "password": "ExamplePassword123",
  "fullName": "Example Patient",
  "preferredLanguage": "en",
  "dateOfBirth": "1992-03-14"
}
```

### Recovery Plans

| Method | Path | Auth | Access | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/patients/:patientId/recovery-plans` | Bearer JWT | Owning patient, actively assigned clinician, or consented caregiver (`view_recovery_plan`) | Lists plans (newest-first) with nested `items`. |
| `GET` | `/api/v1/recovery-plans/:planId` | Bearer JWT | Same as above (uniform `404` if missing/unauthorized) | Returns one recovery plan and its items. |
| `POST` | `/api/v1/recovery-plans` | Bearer JWT | Actively assigned clinician only | Creates a recovery plan and optional initial items (`assigned_clinician_id` derived server-side). |
| `PATCH` | `/api/v1/recovery-plans/:planId/items/:itemId/completion` | Bearer JWT | Owning patient (`is_completed` only) or actively assigned clinician | Updates completion (server sets/clears `completed_at`). Clinicians may also update instruction fields. Caregivers receive `403`. |

**Example create request (`POST /api/v1/recovery-plans`):**
```json
{
  "patient_id": "<PATIENT_UUID>",
  "title": "Post-Discharge Recovery Plan",
  "description": "Structured clinician-assigned plan instructions.",
  "start_date": "2026-12-24",
  "end_date": "2027-01-07",
  "status": "active",
  "items": [
    {
      "title": "Guided mobility exercise",
      "instructions": "Follow assigned frequency as instructed by your clinician.",
      "category": "mobility",
      "scheduled_frequency": "Twice daily"
    }
  ]
}
```

### Daily Check-Ins

| Method | Path | Auth | Access | Purpose |
| --- | --- | --- | --- | --- |
| `POST` | `/api/v1/patients/:patientId/check-ins` | Bearer JWT | Owning patient only | Submits a check-in (`pain_score` `0–10`, `mobility_status`, `wound_observations`, `overall_feeling`, optional `patient_note` and owned `recovery_plan_id`). Rejects client `patient_id` and `review_status`. |
| `GET` | `/api/v1/patients/:patientId/check-ins` | Bearer JWT | Owning patient, actively assigned clinician, or consented caregiver (`view_checkins`) | Paginated (`page`, `limit <= 50`), newest-first by `submitted_at`. Caregivers omit `patient_note`. |
| `GET` | `/api/v1/check-ins/:checkInId` | Bearer JWT | Same as above (uniform `404` if missing/unauthorized) | Returns one check-in with its computed `reviewFlag`. |

**Example check-in submission (`POST /api/v1/patients/:patientId/check-ins`):**
```json
{
  "pain_score": 4,
  "mobility_status": "using_aid",
  "wound_observations": ["clean and dry"],
  "overall_feeling": "same",
  "patient_note": "Optional patient update.",
  "recovery_plan_id": "<RECOVERY_PLAN_UUID>"
}
```

### Medication Plans & Adherence Logs

| Method | Path | Auth | Access | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/patients/:patientId/medication-plans` | Bearer JWT | Owning patient, actively assigned clinician, or consented caregiver (`view_medications`) | Lists medication plans ordered newest-first. |
| `POST` | `/api/v1/patients/:patientId/medication-plans` | Bearer JWT | Actively assigned clinician only | Creates a medication plan linked to an owned `recovery_plan_id`. Rejects spoofed IDs. |
| `GET` | `/api/v1/medication-plans/:medicationPlanId` | Bearer JWT | Same as read above (uniform `404` if missing/unauthorized) | Returns one medication plan. |
| `POST` | `/api/v1/patients/:patientId/medication-logs` | Bearer JWT | Owning patient only | Records adherence (`taken`, `skipped`, `delayed`, `not_recorded`) for an owned `medication_plan_id`. Rejects prescription-modifying fields. |
| `GET` | `/api/v1/patients/:patientId/medication-logs` | Bearer JWT | Owning patient, actively assigned clinician, or consented caregiver (`view_medications`) | Paginated (`page`, `limit <= 50`), newest-first by `recorded_at`. Caregivers omit `note`. |

### Appointments

| Method | Path | Auth | Access | Purpose |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/patients/:patientId/appointments` | Bearer JWT | Owning patient, actively assigned clinician, or consented caregiver (`view_appointments`) | Lists appointments chronologically by `scheduled_at`. Caregivers omit clinician `notes`. |
| `GET` | `/api/v1/appointments/:appointmentId` | Bearer JWT | Same as above (uniform `404` if missing/unauthorized) | Returns one appointment. |
| `POST` | `/api/v1/patients/:patientId/appointments` | Bearer JWT | Actively assigned clinician only | Schedules a future appointment (ISO 8601 with timezone). Prevents duplicate active slots (`409 DUPLICATE_APPOINTMENT`). |
| `PATCH` | `/api/v1/appointments/:appointmentId/status` | Bearer JWT | Actively assigned clinician only | Updates status (`scheduled`, `confirmed`, `completed`, `cancelled`, `no_show`) and optional `notes`. Patient cancellation/rescheduling is currently unsupported under existing RLS policy. |

### Planned / Not Yet Implemented API Modules (Coming Soon)
- Clinical reviews (`clinical_reviews` table prepared; endpoints not yet built)
- Patient–clinician messaging (`patient_clinician_messages` table prepared; endpoints not yet built)
- Caregiver invitations & consent management (`caregiver_consents` endpoints not yet built)
- Administrative clinician onboarding & care-team assignment management
- Auth token refresh (`POST /api/v1/auth/refresh`), password reset, and rate limiting
- Audit log writing middleware/service (`audit_logs` table prepared)

Additional endpoint notes live in `server/supabase/AUTH.md`, `server/supabase/CLINICAL_API.md`, and `server/supabase/MEDICATION_APPOINTMENTS_API.md`.

---

## 9. Database Design

Two ordered SQL migrations live under `server/supabase/migrations/`:

1. `20261224000100_init_reva_schema.sql` — `pgcrypto` extension, 13 PostgreSQL enums, 15 tables, check constraints, partial unique indexes, query indexes, `updated_at` triggers, and 5 cross-table ownership triggers.
2. `20261224000200_enable_rls_and_policies.sql` — 10 authorization helper functions (including 8 `SECURITY DEFINER` helpers with locked `search_path`), privilege revocations from `anon` and `authenticated`, column-level immutability triggers, `ENABLE ROW LEVEL SECURITY` on all 15 tables, and role-scoped policies.

> **Database Status:** These migrations are prepared for Supabase PostgreSQL and have **not yet been executed against a live Supabase project**.

### Entity Relationship Diagram

```mermaid
erDiagram
  "auth.users" ||--|| profiles : "id"
  profiles ||--o| patients : "profile_id"
  profiles ||--o| clinicians : "profile_id"
  profiles ||--o| caregivers : "profile_id"
  profiles ||--o{ audit_logs : "actor_profile_id"

  patients ||--o{ care_team_assignments : "patient_id"
  clinicians ||--o{ care_team_assignments : "clinician_id"

  patients ||--o{ caregiver_consents : "patient_id"
  caregivers ||--o{ caregiver_consents : "caregiver_id"

  patients ||--o{ recovery_plans : "patient_id"
  clinicians ||--o{ recovery_plans : "assigned_clinician_id"
  recovery_plans ||--o{ recovery_plan_items : "recovery_plan_id"

  patients ||--o{ daily_checkins : "patient_id"
  recovery_plans ||--o{ daily_checkins : "recovery_plan_id"

  patients ||--o{ medication_plans : "patient_id"
  recovery_plans ||--o{ medication_plans : "recovery_plan_id"
  clinicians ||--o{ medication_plans : "prescribing_clinician_id"
  medication_plans ||--o{ medication_logs : "medication_plan_id"
  patients ||--o{ medication_logs : "patient_id"

  patients ||--o{ appointments : "patient_id"
  clinicians ||--o{ appointments : "clinician_id"

  patients ||--o{ clinical_reviews : "patient_id"
  clinicians ||--o{ clinical_reviews : "clinician_id"
  daily_checkins ||--o{ clinical_reviews : "daily_checkin_id"

  patients ||--o{ patient_clinician_messages : "patient_id"
  clinicians ||--o{ patient_clinician_messages : "clinician_id"
  profiles ||--o{ patient_clinician_messages : "sender_profile_id"
```

### Prepared Tables (15)

| Table | Role in REVA |
| --- | --- |
| `profiles` | Identity record linked 1:1 to `auth.users` (`full_name`, `role`, safe `http(s)` `avatar_url`). No passwords stored. |
| `patients` | Minimal patient record (`date_of_birth`, `preferred_language`, optional unique `mrn_code`). |
| `clinicians` | Clinician profile and `designation`. Provisioning restricted to privileged server role. |
| `caregivers` | Caregiver profile record. Provisioning restricted to privileged server role. |
| `care_team_assignments` | Active/paused/ended patient–clinician link with partial unique index preventing duplicate active pairs. |
| `caregiver_consents` | Patient-granted, revocable caregiver access with `jsonb` `permissions` object and partial unique active/pending pair index. |
| `recovery_plans` | Clinician-authored recovery plan linked to patient and assigned clinician. |
| `recovery_plan_items` | Categorized instructions and milestones with `(is_completed, completed_at)` consistency check. |
| `daily_checkins` | Patient check-in (`pain_score` `0–10`, `mobility_status`, `wound_observations` array up to 10 items, `overall_feeling`, `patient_note`, `review_status`). |
| `medication_plans` | Clinician-authored medication schedule linked to a patient's recovery plan. |
| `medication_logs` | Patient-reported adherence logs (`taken`, `skipped`, `delayed`, `not_recorded`). |
| `appointments` | Scheduled follow-ups (`in_person`, `video`, `phone`) and lifecycle status. |
| `clinical_reviews` | Clinician review notes and status (withheld from caregivers). |
| `patient_clinician_messages` | Direct thread records between actively assigned patients and clinicians (withheld from caregivers). |
| `audit_logs` | Append-only audit table with minimal metadata (`anon` and `authenticated` denied access). |

Key integrity safeguards include UUID primary keys across all tables, foreign keys with deliberate `RESTRICT`/`CASCADE`/`SET NULL` semantics, cross-table ownership triggers (e.g., ensuring a check-in's `recovery_plan_id` and a medication log's `medication_plan_id` belong to the same `patient_id`), and indexes aligned to patient/clinician lookup and review-queue queries. TypeScript definitions generated manually from the migrations live in `server/src/types/database.types.ts` and should be regenerated with the Supabase CLI once connected.

---

## 10. Security and Privacy

REVA applies defense-in-depth across the API and prepared PostgreSQL schema:

- **Verified Bearer token authentication:** Every protected route validates the JWT through Supabase Auth (`auth.getUser`) and rejects missing, malformed, invalid, or expired tokens. Locally decoded tokens and client-supplied user IDs or roles are never trusted.
- **Role-based authorization & privilege separation:** Self-registration strictly creates `patient` accounts; non-patient role claims fail with `403`. Clinician and caregiver accounts are reserved for privileged workflows.
- **Relationship-backed access checks:** Routine queries verify patient ownership, active non-ended `care_team_assignments`, or active non-revoked `caregiver_consents` with matching permission flags before returning records.
- **Non-disclosure of unauthorized records:** Single-resource lookups (`GET /recovery-plans/:planId`, `GET /check-ins/:checkInId`, `GET /medication-plans/:medicationPlanId`, `GET /appointments/:appointmentId`) and unauthorized item/appointment updates return uniform `404` responses to avoid leaking record existence.
- **Data minimization:** Caregiver responses omit free-text `patient_note` (check-ins), `note` (medication logs), and clinician `notes` (appointments).
- **Protection of clinician-authored instructions & prescriptions:** Strict Zod schemas reject client attempts to modify recovery instructions during completion updates (`403 CLINICAL_INSTRUCTIONS_IMMUTABLE`), alter prescriptions during adherence logging (`403 PRESCRIPTION_IMMUTABLE`), set `review_status` (`403 REVIEW_STATUS_FORBIDDEN`), or spoof IDs. Database triggers mirror these constraints.
- **Server-side secret isolation:** `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` exist strictly in server-side environment variables and are never referenced in frontend `src/` code or `VITE_*` variables.
- **Append-only audit logs:** `audit_logs` has an append-only mutation-blocking trigger and revokes direct access from `anon` and `authenticated` roles.
- **Security headers & request hardening:** Helmet headers, explicit CORS origin allowlists (no wildcards), `100kb` body limits, safe `X-Request-Id` propagation, and non-logging of credentials/tokens.

> **Pending validation:** Live PostgreSQL RLS enforcement, live Supabase Auth JWT verification, rate limiting, and formal healthcare privacy/compliance reviews (such as applicable data-protection laws including the Nigeria Data Protection Act where deployed) have **not** been completed yet.

---

## 11. Project Structure

```text
.
├── .env.example                          # Host environment template
├── index.html                            # Vite HTML entry point
├── metadata.json                         # App metadata
├── package.json                          # Frontend scripts & dependencies
├── tsconfig.json                         # Frontend TypeScript configuration
├── vite.config.ts                        # Vite configuration
├── public/
│   └── favicon.ico
├── src/                                  # React frontend (demo mode, standalone)
│   ├── App.tsx                           # Role & screen state orchestration
│   ├── index.css                         # Tailwind CSS entry & theme tokens
│   ├── main.tsx                          # React root mount
│   ├── assets/images/                    # Local demo imagery
│   ├── components/
│   │   ├── common/                       # Avatar, BrandLogo, CareTeamModal,
│   │   │                                 # DemoNotice, EmergencyModal, ModalShell, StateFeedback
│   │   ├── layout/                       # AppShell (mobile-first), ClinicianShell (desktop sidebar)
│   │   └── screens/                      # WelcomeScreen, PatientDashboard, CaregiverDashboard,
│   │                                     # ClinicianDashboard, RecoveryPlanScreen, DailyCheckInScreen
│   ├── data/demoData.ts                  # Fictional demo profiles, instructions, medications & schedules
│   ├── types/reva.ts                     # Frontend domain types
│   └── utils/
│       ├── recoveryLogic.ts              # Pure demo logic (pain labels, stats, filters, sync)
│       └── recoveryLogic.test.ts         # Frontend utility unit tests (node:test)
└── server/                               # Independent Express.js + TypeScript REST API
    ├── .env.example                      # Backend environment placeholders
    ├── package.json                      # Backend scripts & dependencies
    ├── tsconfig.json                     # Backend TypeScript config (NodeNext ESM)
    ├── src/
    │   ├── app.ts                        # Express app factory (Helmet, CORS, routes, errors)
    │   ├── server.ts                     # HTTP server entry point
    │   ├── config/                       # env.ts (Zod validation), supabase.ts (3 client factories)
    │   ├── controllers/                  # appointment, auth, checkIn, health, medication, recoveryPlan
    │   ├── middleware/                   # auth, authorize, error, notFound
    │   ├── routes/                       # index + resource routers
    │   ├── schemas/                      # Strict Zod schemas per module
    │   ├── services/                     # access, appointment, auth, checkIn, medication, recoveryPlan
    │   ├── types/                        # database.types.ts, express.d.ts
    │   └── utils/                        # ApiError, ApiResponse, reviewFlags
    ├── supabase/
    │   ├── migrations/
    │   │   ├── 20261224000100_init_reva_schema.sql
    │   │   └── 20261224000200_enable_rls_and_policies.sql
    │   ├── SCHEMA.md                     # Schema & RLS reference
    │   ├── AUTH.md                       # Auth & provisioning reference
    │   ├── CLINICAL_API.md               # Recovery plan & check-in API reference
    │   └── MEDICATION_APPOINTMENTS_API.md # Medication & appointment API reference
    └── tests/
        ├── auth.test.ts                  # Auth & authorization middleware tests (mocked Supabase)
        ├── clinical.test.ts              # Recovery plan, check-in & review-flag tests (mocked)
        ├── health.test.ts                # Health, CORS, Helmet, env & helper tests
        ├── medication_appointments.test.ts # Medication & appointment API tests (mocked)
        └── schema.test.ts                # Static SQL migration & RLS structure tests
```

---

## 12. Installation and Local Development

### Prerequisites
- **Node.js** (LTS / v20+ recommended; tested locally on Node v22)
- **npm** (or Bun, compatible with the root lockfile)

### 1. Install Dependencies
```bash
# Install root/frontend dependencies
npm install

# Install backend dependencies (server/ is independent)
npm --prefix server install
```

### 2. Configure Backend Environment Variables
Copy the backend example file and update values when a Supabase project is ready:
```bash
cp server/.env.example server/.env
```

`server/.env.example` keys:

| Variable | Default / Placeholder | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `test`, or `production`. |
| `PORT` | `4000` | Backend HTTP port (separate from Vite on `3000`). |
| `API_PREFIX` | `/api/v1` | Base prefix for all REST endpoints. |
| `SERVICE_NAME` | `"REVA API"` | Returned by `GET /api/v1/health`. |
| `API_VERSION` | `1.0.0` | Returned by `GET /api/v1/health`. |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated explicit CORS origin allowlist (wildcards rejected). |
| `SUPABASE_URL` | *(empty placeholder)* | Supabase project URL (not yet configured). |
| `SUPABASE_ANON_KEY` | *(empty placeholder)* | Supabase anon/public key for public & user-scoped clients. |
| `SUPABASE_SERVICE_ROLE_KEY` | *(empty placeholder)* | **Server-only** privileged key. Never place in frontend code or `VITE_*` vars. |
| `SUPABASE_AUTH_EMAIL_REDIRECT_URL` | *(empty placeholder)* | Optional email confirmation redirect URL. |
| `DATABASE_URL` | *(empty placeholder)* | **Server-only** PostgreSQL connection string for future migrations/tooling. |
| `CHECKIN_ELEVATED_PAIN_THRESHOLD` | `7` | Integer `1–10` threshold for deterministic check-in review flagging. |

> The frontend prototype currently runs standalone with fictional demo data and requires no database credentials. Backend health checks and mocked unit tests run without Supabase credentials, while live auth and database-backed endpoints require a real Supabase project with migrations applied.

### 3. Run Frontend and Backend Independently
```bash
# Terminal 1 — Frontend (http://localhost:3000)
npm run dev

# Terminal 2 — Backend API (http://localhost:4000)
npm --prefix server run dev
```

### 4. Build, Type-Check, and Run Tests
```bash
# Frontend
npm run lint
npm run build
npm run preview
npx tsx --test src/utils/recoveryLogic.test.ts

# Backend
npm --prefix server run lint
npm --prefix server run build
npm --prefix server start
npm --prefix server test
```

---

## 13. Testing

All test suites below were verified locally in the current workspace:

| Layer | Runner | Files | Verified Count | What Is Covered |
| --- | --- | --- | --- | --- |
| **Backend foundation & static schema** | Vitest | `health.test.ts` (10), `schema.test.ts` (5) | **15 passed** | `/api/v1/health`, Helmet headers, CORS allowlist, 404/malformed JSON handling, env validation, `ApiError`/`ApiResponse`, and static SQL migration/RLS checks. |
| **Backend API integration (mocked Supabase)** | Vitest | `auth.test.ts` (22), `clinical.test.ts` (16), `medication_appointments.test.ts` (11) | **49 passed** | Token parsing/expiry/invalidity, patient-only registration & rollback, login/logout without credential logging, role/ownership/assignment/consent guards, recovery plan & immutability rules, daily check-in validation & triage flags, medication adherence safeguards, appointment scheduling/status guards, pagination, and uniform `404` non-disclosure. |
| **Frontend utility unit tests** | `node:test` (`tsx`) | `src/utils/recoveryLogic.test.ts` | **11 passed** | Pain-scale descriptions, check-in validation, mutually exclusive wound concerns, flagging rules, patient search/filter, future-only appointment metrics, check-in/review queue sync, and progress clamping. |
| **Build & type-check verification** | `tsc` / `vite build` | Root & `server/` | **Passed** | Both `npm run lint` / `npm run build` and `npm --prefix server run lint` / `npm --prefix server run build` exit cleanly with zero errors. |

> **Important testing limitation:** All backend auth and clinical API tests use **in-memory mocked Supabase clients** and non-clinical placeholder fixtures. They verify Express routing, Zod validation, service logic, and authorization branching only — they **do not prove live Supabase Auth security, live PostgreSQL constraints/triggers, or live Row Level Security (RLS) enforcement**.

---

## 14. Current Development Status

### Implemented and Tested Locally
- Responsive React + TypeScript frontend prototype with Welcome role selector, Patient Dashboard, Clinician Dashboard, Caregiver Dashboard (read-only), Recovery Plan Screen, Daily Check-In Screen, Care Team info modal, and Emergency Guidance modal (using fictional demo data).
- Standalone Express.js + TypeScript REST API foundation with Helmet, CORS allowlist, centralized error handling, `X-Request-Id` tracking, and Zod env validation.
- Authentication & authorization foundation (`register`, `login`, `logout`, `me`, bearer verification middleware, DB-backed access helpers, isolated Supabase clients).
- Recovery plan API (4 endpoints), daily check-in API (3 endpoints) with deterministic review-flagging utility, medication plan & adherence log API (5 endpoints), and appointments API (4 endpoints).
- Backend automated test suite (**64/64 passing** via Vitest) and frontend utility test suite (**11/11 passing** via `node:test`).

### Prepared but Awaiting Live Supabase Integration
- PostgreSQL schema migration (`20261224000100_init_reva_schema.sql`) covering 15 tables, constraints, indexes, and ownership triggers.
- RLS and privilege-guard migration (`20261224000200_enable_rls_and_policies.sql`) covering helper functions, column-immutability triggers, and policies on all 15 tables.
- Schema-derived TypeScript database types (`server/src/types/database.types.ts`), ready to be regenerated via Supabase CLI once connected.

### Still Under Development / Not Yet Implemented
- Connecting the React frontend to the Express API and replacing in-memory demo state.
- Backend endpoints for `clinical_reviews`, `patient_clinician_messages`, caregiver invitations/consent management, and admin clinician onboarding/assignments.
- Auth token refresh, password reset, rate limiting, and active `audit_logs` writes.
- Decision and policy migration if patient appointment cancellation/rescheduling is desired.

---

## 15. Roadmap

All items below are **planned** and not yet completed:

- [ ] Provision a live Supabase project, execute migrations, and regenerate `database.types.ts`.
- [ ] Run end-to-end integration and security tests against live Supabase Auth and PostgreSQL RLS policies.
- [ ] Implement clinician review workflows API (`clinical_reviews`).
- [ ] Implement secure patient–clinician messaging API (`patient_clinician_messages`) with active assignment checks.
- [ ] Add caregiver invitation, consent lifecycle management, and clinician onboarding workflows.
- [ ] Add rate limiting, token refresh/password reset flows, and structured `audit_logs` recording.
- [ ] Integrate the React frontend with the live Express.js REST API (replacing fictional demo state).
- [ ] Configure deployment infrastructure, HTTPS, environment secrets, and observability.
- [ ] Conduct formal security, privacy, and applicable healthcare regulatory review (including NDPA considerations where deployed).
- [ ] Complete usability testing and incorporate feedback from patients, clinicians, and caregivers.

---

## 16. Medical Safety Disclaimer

**REVA is a recovery-support and coordination tool. It does not diagnose medical conditions, prescribe medications, replace professional medical judgment, or serve as an emergency medical service. Patients should follow their clinician's instructions and seek appropriate emergency assistance when necessary.**

If you or someone else is experiencing a medical emergency, contact your local emergency services or go to the nearest emergency department immediately. All patient profiles, medication entries, instructions, appointments, and check-ins included in this repository's demo interface and test fixtures are strictly fictional.

---

## 17. Contributing

Contributions are welcome once repository workflows are configured. When contributing to REVA:

- **Preserve clinical and medical safety boundaries:** Never introduce diagnostic claims, dosing advice, hardcoded emergency numbers for unverified regions, or real patient data.
- **Maintain strict authorization and data hygiene:** Route routine queries through user-scoped Supabase clients, validate inputs with strict Zod schemas, never commit `.env` files or expose `SUPABASE_SERVICE_ROLE_KEY`, and never log passwords, tokens, or private clinical notes.
- **Keep migrations and types aligned:** Any schema change requires a forward SQL migration, matching RLS policies/triggers, and updated TypeScript types.
- **Test and document changes:** Run `npm run lint`, `npm run build`, `npm --prefix server run lint`, `npm --prefix server run build`, and `npm --prefix server test` (and `npx tsx --test src/utils/recoveryLogic.test.ts` when changing frontend logic), and clearly distinguish mocked tests from live database validation.

---

## 18. Vision

We believe that recovery deserves attention beyond the hospital walls. REVA aims to make the journey between discharge and recovery more organized, connected, and supported.

**REVA — Your recovery, supported.**
