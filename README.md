# REVA

**Your recovery, supported.**

*Healthcare Technology · Digital Health · Post-Discharge Recovery Companion*

REVA is a digital post-discharge recovery companion designed to help patients stay connected to their clinician-assigned recovery plan, authorized caregivers, and appropriate healthcare support after leaving the hospital.

> **Important Notice:** REVA is currently in active development. The frontend operates as a standalone interactive prototype using fictional demo data, and the Express.js backend API, Supabase Auth integration foundation, and PostgreSQL schema migrations are prepared and tested locally with mocked Supabase clients. **Live Supabase provisioning, live database validation, and frontend-to-backend integration have not yet been completed.** REVA is not production-ready.

---

## Project Introduction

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

## Our Solution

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

## Key Features

- **Structured Recovery Plans:** Organizes clinician-assigned instructions into categorized items (`mobility`, `wound_care`, `medication`, `follow_up`, `nutrition`, `monitoring`, `general`). Patients can mark items complete, while clinical instruction fields remain immutable to patients at both the API and database trigger layers.
- **Guided Daily Check-Ins:** Standardizes daily self-reporting across a `0–10` integer pain scale, mobility status, wound observations, overall feeling, and optional notes. Check-ins can be linked to an owned recovery plan and are sorted newest-first with pagination.
- **Transparent Review Flagging:** A deterministic, rule-based backend utility (`server/src/utils/reviewFlags.ts`) evaluates check-ins for administrative triage prioritization based on a configurable elevated pain threshold (`CHECKIN_ELEVATED_PAIN_THRESHOLD`, default `7/10`), normalized wound observation keywords (excluding explicit benign/negated phrases such as `"clean and dry"` or `"no redness"`), and `"struggling"` overall feeling. Computed flags remain strictly separate from clinician-confirmed review status and never diagnose conditions or recommend treatments.
- **Medication Adherence Without Prescribing:** Patients record whether scheduled doses were `taken`, `skipped`, `delayed`, or `not_recorded`. The API blocks any patient attempt to modify medication names, doses, or instructions and provides no dosing advice.
- **Consent-Driven Caregiver Access:** Caregiver access requires an active, non-revoked consent record plus granular permission flags (`view_recovery_plan`, `view_milestones`, `view_medications`, `view_appointments`, `view_checkins`).
- **Role-Based Access Control:** Separate workflows and server-side checks distinguish patients, clinicians, and caregivers using database-verified identities rather than client-supplied roles or IDs.

REVA does **not** diagnose diseases, prescribe medications, or generate automated medical recommendations.

---

## How REVA Works

1. A patient is onboarded to REVA following hospital discharge (public self-registration supports patients only; clinician and caregiver onboarding requires authorized workflows).
2. The patient views their clinician-assigned recovery plan, milestones, medications, and scheduled follow-ups.
3. The patient records daily recovery check-ins and medication adherence updates.
4. Deterministic triage flags highlight check-ins that may warrant closer clinician attention, and authorized reports become accessible to the patient's actively assigned clinician.
5. Clinicians review reports, update recovery plans, and manage appointments for assigned patients.
6. Authorized caregivers stay informed through read-only, consent-scoped access granted by the patient.

## System Architecture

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

## Technical Implementation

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

## API Documentation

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

##  Medical Safety Disclaimer

**REVA is a recovery-support and coordination tool. It does not diagnose medical conditions, prescribe medications, replace professional medical judgment, or serve as an emergency medical service. Patients should follow their clinician's instructions and seek appropriate emergency assistance when necessary.**

If you or someone else is experiencing a medical emergency, contact your local emergency services or go to the nearest emergency department immediately. All patient profiles, medication entries, instructions, appointments, and check-ins included in this repository's demo interface and test fixtures are strictly fictional.

---

## Contributing

Contributions are welcome once repository workflows are configured. When contributing to REVA:

- **Preserve clinical and medical safety boundaries:** Never introduce diagnostic claims, dosing advice, hardcoded emergency numbers for unverified regions, or real patient data.
- **Maintain strict authorization and data hygiene:** Route routine queries through user-scoped Supabase clients, validate inputs with strict Zod schemas, never commit `.env` files or expose `SUPABASE_SERVICE_ROLE_KEY`, and never log passwords, tokens, or private clinical notes.
- **Keep migrations and types aligned:** Any schema change requires a forward SQL migration, matching RLS policies/triggers, and updated TypeScript types.
- **Test and document changes:** Run `npm run lint`, `npm run build`, `npm --prefix server run lint`, `npm --prefix server run build`, and `npm --prefix server test` (and `npx tsx --test src/utils/recoveryLogic.test.ts` when changing frontend logic), and clearly distinguish mocked tests from live database validation.

---

## Vision

We believe that recovery deserves attention beyond the hospital walls. REVA aims to make the journey between discharge and recovery more organized, connected, and supported.

**REVA — Your recovery, supported.**
