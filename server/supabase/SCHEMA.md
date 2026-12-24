# REVA Database Schema Documentation (Stage 2)

> **Status:** Schema preparation only. These migrations have **not** been executed against a live Supabase project, and no real patient data or fake authentication users are included.

## 1. Migration Files

| Order | File | Purpose |
| --- | --- | --- |
| 1 | `server/supabase/migrations/20261224000100_init_reva_schema.sql` | Extensions, enums, all 15 tables, constraints, partial unique indexes, indexes, `updated_at` triggers, and cross-table ownership triggers |
| 2 | `server/supabase/migrations/20261224000200_enable_rls_and_policies.sql` | Authorization helper functions, privilege revocations, column-level immutability triggers, `ENABLE ROW LEVEL SECURITY` on all 15 tables, and RLS policies |

TypeScript definitions derived from these migrations live at `server/src/types/database.types.ts`. Once connected to a real Supabase project, regenerate them with `supabase gen types typescript`.

---

## 2. Entity Relationship Overview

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
  recovery_plans ||--o{ daily_checkins : "recovery_plan_id (optional)"

  patients ||--o{ medication_plans : "patient_id"
  recovery_plans ||--o{ medication_plans : "recovery_plan_id"
  clinicians ||--o{ medication_plans : "prescribing_clinician_id"
  medication_plans ||--o{ medication_logs : "medication_plan_id"
  patients ||--o{ medication_logs : "patient_id"

  patients ||--o{ appointments : "patient_id"
  clinicians ||--o{ appointments : "clinician_id"

  patients ||--o{ clinical_reviews : "patient_id"
  clinicians ||--o{ clinical_reviews : "clinician_id"
  daily_checkins ||--o{ clinical_reviews : "daily_checkin_id (optional)"

  patients ||--o{ patient_clinician_messages : "patient_id"
  clinicians ||--o{ patient_clinician_messages : "clinician_id"
  profiles ||--o{ patient_clinician_messages : "sender_profile_id"
```

### Core Relationship Rules
- **Identity separation:** `profiles.id` references Supabase `auth.users(id)` (`ON DELETE CASCADE`). Passwords are never stored in `public.profiles`.
- **Role sub-profiles:** Each role maps 1-to-1 to `patients`, `clinicians`, or `caregivers` via a `UNIQUE` `profile_id` foreign key.
- **No duplicate active care-team links:** Partial unique index `uq_care_team_assignments_active_pair` enforces uniqueness on `(patient_id, clinician_id) WHERE status = 'active'`.
- **Revocable caregiver consent:** Partial unique index `uq_caregiver_consents_active_pair` prevents duplicate `pending`/`active` consents for the same `(patient_id, caregiver_id)` pair; revoking sets `status = 'revoked'` and requires `revoked_at >= granted_at`.
- **Cross-table ownership enforcement (triggers):**
  - `daily_checkins.recovery_plan_id` must belong to the same `patient_id`.
  - `medication_plans.recovery_plan_id` must belong to the same `patient_id`.
  - `medication_logs.medication_plan_id` must belong to the same `patient_id`.
  - `clinical_reviews.daily_checkin_id` must belong to the same `patient_id`.
  - `patient_clinician_messages.sender_profile_id` must match either the patient's or clinician's `profile_id`.

---

## 3. Table Summary

| # | Table | Key Columns & Notable Constraints |
| --- | --- | --- |
| 1 | `profiles` | `id` (PK → `auth.users`), `full_name`, `role` (`patient`/`clinician`/`caregiver`), safe `http(s)` `avatar_url`, timestamps |
| 2 | `patients` | `id`, `profile_id` (unique), minimal optional fields (`date_of_birth <= CURRENT_DATE`, `preferred_language`, unique nullable `mrn_code`) |
| 3 | `clinicians` | `id`, `profile_id` (unique), `designation`, `created_at` |
| 4 | `caregivers` | `id`, `profile_id` (unique), `created_at` |
| 5 | `care_team_assignments` | `patient_id`, `clinician_id`, `status`, `assigned_at`, `ended_at` (required iff `status = 'ended'`); unique active pair |
| 6 | `caregiver_consents` | `patient_id`, `caregiver_id`, `permissions` (`jsonb` object), `status`, `granted_at`, `revoked_at` (required iff `status = 'revoked'`) |
| 7 | `recovery_plans` | `patient_id`, `assigned_clinician_id`, `title`, `description`, `start_date`, `end_date >= start_date`, `status` |
| 8 | `recovery_plan_items` | `recovery_plan_id`, `title`, `instructions`, `category`, `scheduled_frequency`, `is_completed`, `completed_at` consistency check |
| 9 | `daily_checkins` | `patient_id`, optional `recovery_plan_id`, `pain_score` (`0..10`), `mobility_status`, `wound_observations` (`text[]`, max 10), `overall_feeling`, `patient_note`, `review_status` |
| 10 | `medication_plans` | `patient_id`, `recovery_plan_id`, `medication_name`, `dosage_instructions`, `frequency`, `start_date`/`end_date`, `prescribing_clinician_id`, `status` |
| 11 | `medication_logs` | `patient_id`, `medication_plan_id`, `adherence_status`, `recorded_at`, optional `note` |
| 12 | `appointments` | `patient_id`, `clinician_id`, `scheduled_at`, `appointment_type`, `status`, optional `notes` |
| 13 | `clinical_reviews` | `patient_id`, `clinician_id`, optional `daily_checkin_id`, `review_notes`, `review_status`, `reviewed_at` (required when `reviewed`) |
| 14 | `patient_clinician_messages` | `patient_id`, `clinician_id`, `sender_profile_id`, `message_content`, `sent_at`, `read_at >= sent_at` |
| 15 | `audit_logs` | nullable `actor_profile_id`, `action`, `resource_type`, nullable `resource_id`, `occurred_at`, `metadata` (`jsonb` object, minimal info only) |

---

## 4. Row Level Security (RLS) Policy Explanations

RLS is enabled on **all 15 tables**. All table access is revoked from `anon`, and `DELETE`/`TRUNCATE` are revoked from `authenticated` on core clinical and messaging tables (records are ended/discontinued/revoked via status transitions rather than hard deletion).

### Helper Functions
All lookup helpers run with `SECURITY DEFINER` and a locked `SET search_path = public, auth, pg_temp` to avoid recursive policy evaluation while scoping strictly to `auth.uid()`:
- `current_user_role()` — returns the caller's role from `profiles`.
- `current_patient_id()` / `current_clinician_id()` / `current_caregiver_id()` — resolve the caller's sub-profile UUID.
- `is_clinician_assigned_to_patient(patient_id)` — verifies an `active` assignment with `ended_at IS NULL`.
- `is_patient_assigned_to_clinician(clinician_id)` — symmetric check for patients.
- `caregiver_has_active_consent(patient_id)` / `caregiver_has_permission(patient_id, permission_key)` — verify `status = 'active'`, `revoked_at IS NULL`, and the boolean flag inside `permissions`.

### Access Matrix

| Table | Patient | Assigned Clinician | Consented Caregiver | Ordinary Write Restrictions |
| --- | --- | --- | --- | --- |
| `profiles` | Read/update self (no role change); read assigned clinician & consented caregivers | Read self & actively assigned patients | Read self & consenting patients | `INSERT` restricted to `role = 'patient'`; trigger `trg_profiles_prevent_role_change` blocks any role or `id` update |
| `patients` | Read/insert/update self | Read assigned patients | Read with active consent | Cannot read unassigned/unconsented patients |
| `clinicians` | Read assigned clinicians | Read/update self | Denied | Provisioning (`INSERT`) restricted to privileged server role |
| `caregivers` | Read caregivers listed in own consents | Denied | Read self | Provisioning (`INSERT`) restricted to privileged server role |
| `care_team_assignments` | Read own | Read own | Denied | Created/updated/ended exclusively server-side (`service_role`) |
| `caregiver_consents` | Read/insert/update (incl. revoke) | Read for assigned patients | Read own | Caregivers cannot grant or reactivate consent |
| `recovery_plans` | Read own | Read/insert/update for assigned patients | Read if `view_recovery_plan = true` | Patients and caregivers cannot create/edit plans |
| `recovery_plan_items` | Read own; update completion fields only | Read/insert/update for assigned patients | Read if `view_recovery_plan` or `view_milestones` | Trigger `trg_recovery_plan_items_protect_instructions` blocks patient edits to instructions/title/category/frequency |
| `daily_checkins` | Read/insert own (`not_required`/`pending_review`) | Read & update `review_status` only for assigned patients | Read if `view_checkins = true` | Triggers block patients from changing `review_status` and clinicians from editing patient-authored symptoms/notes |
| `medication_plans` | Read own | Read/insert/update for assigned patients | Read if `view_medications = true` | Prescriptions are strictly clinician-authored; no deletes |
| `medication_logs` | Read/insert own | Read for assigned patients | Read if `view_medications = true` | No update/delete by caregivers or clinicians |
| `appointments` | Read own | Read/insert/update for assigned patients | Read if `view_appointments = true` | Caregivers and patients cannot alter clinician schedule rows directly |
| `clinical_reviews` | Read own | Read/insert/update own author rows for assigned patients | Denied by default | Internal review notes are withheld from caregivers |
| `patient_clinician_messages` | Read/insert in active assigned threads; recipient sets `read_at` | Read/insert in active assigned threads; recipient sets `read_at` | Denied | Trigger `trg_messages_protect_immutability` prevents editing sent text/sender/timestamps |
| `audit_logs` | Denied | Denied | Denied | Append-only trigger + revoked `INSERT`/`UPDATE`/`DELETE`/`TRUNCATE` for `anon`/`authenticated` |

---

## 5. Server-Side Authorization Requirements (Critical When Using Service Role)

In Supabase, any database client using **`SUPABASE_SERVICE_ROLE_KEY`** (or a direct `DATABASE_URL` superuser connection) **bypasses Row Level Security completely**.

- **Never expose `SUPABASE_SERVICE_ROLE_KEY` or `DATABASE_URL` to frontend code.** Keep them strictly in server-side environment variables.
- Prefer creating **per-request user-scoped Supabase clients** (forwarding the verified caller JWT) for standard reads/writes so Postgres RLS acts as a second enforcement layer.
- For privileged backend operations that must use `service_role` (provisioning clinicians/caregivers, managing `care_team_assignments`, writing `audit_logs`), every Express route MUST:
  1. Verify the caller's Supabase Auth JWT signature and expiration.
  2. Resolve the caller's role and profile ID from the database (never trust a role sent in the request body or headers).
  3. Explicitly enforce resource ownership / active `care_team_assignments` / active `caregiver_consents` (including the specific `permissions` key) in application code before executing queries.
  4. Validate and allowlist updatable columns with Zod (never pass raw `req.body` into `.insert()` or `.update()`).
  5. Write minimal, non-PHI metadata to `audit_logs` for sensitive reads, role provisioning, consent changes, prescriptions, and clinical reviews.
  6. Never log full request bodies, tokens, credentials, or patient notes in application logs.

---

## 6. Unresolved Security & Schema Decisions

Before connecting to a live Supabase project and building API endpoints, the team should finalize:

1. **Patient profile provisioning flow:** Decide whether `profiles` and `patients` rows are created by a Supabase Auth `on auth.users` database trigger or by a dedicated backend onboarding route.
2. **Clinician verification & onboarding:** Define the credential verification process and admin role workflow for creating `clinicians` rows and `profiles.role = 'clinician'`.
3. **Caregiver invitation flow:** Decide how a patient invites a caregiver (email link, expiring one-time code, or clinic-assisted pairing) so patients cannot probe existing caregiver UUIDs or emails.
4. **Caregiver consent updates:** Decide whether caregivers should be able to acknowledge a `pending` consent (`pending → active`), and whether expired consents (`expires_at`) should be supported automatically.
5. **Appointment cancellation/rescheduling by patients:** Decide whether patients should request reschedules via an API endpoint or update `appointments.status` directly.
6. **Clinical review visibility:** Confirm whether patients should view full `clinical_reviews.review_notes` or only a patient-facing summary column separate from internal clinician notes.
7. **Structured wound observations:** Decide whether `wound_observations text[]` should be constrained to an enum/lookup table (matching frontend options) or remain free-text tags.
8. **Data retention, deletion & compliance:** Define retention periods, soft-deletion/archival policies, right-to-erasure handling (for Nigerian NDPA and any other applicable healthcare privacy rules), and encryption/audit-log review access rules.
9. **Multi-facility / tenant scoping:** If REVA will serve multiple hospitals or clinics, add an `organizations` / `facilities` table and scope `clinicians`, `patients`, and `care_team_assignments` by `organization_id`.
