# REVA Stage 4.1 — Recovery Plan & Daily Check-In API

This document describes the Stage 4.1 clinical API endpoints, authorization rules, data-minimization choices, and the deterministic review-flagging utility.

## Endpoints

### Recovery Plans
| Method | Path | Permitted Actors | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/patients/:patientId/recovery-plans` | Owning patient, actively assigned clinician, caregiver with active consent and `view_recovery_plan: true` | Returns plans ordered newest-first with nested `items`. |
| `GET` | `/api/v1/recovery-plans/:planId` | Owning patient, actively assigned clinician, caregiver with active consent and `view_recovery_plan: true` | Returns uniform `404` for missing or unauthorized IDs. |
| `POST` | `/api/v1/recovery-plans` | Actively assigned clinician only | Derives `assigned_clinician_id` from authenticated clinician profile. Blocks client-supplied `assigned_clinician_id` with `403`. |
| `PATCH` | `/api/v1/recovery-plans/:planId/items/:itemId/completion` | Owning patient (completion only) or actively assigned clinician | Caregivers receive `403 CAREGIVER_READ_ONLY`. Patients attempting to edit instruction fields receive `403 CLINICAL_INSTRUCTIONS_IMMUTABLE`. |

### Daily Check-Ins
| Method | Path | Permitted Actors | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/v1/patients/:patientId/check-ins` | Owning patient only | Rejects spoofed `patient_id` (`403 PATIENT_ID_SPOOFED`) and client-supplied `review_status` (`403 REVIEW_STATUS_FORBIDDEN`). Verifies optional `recovery_plan_id` belongs to `:patientId`. |
| `GET` | `/api/v1/patients/:patientId/check-ins` | Owning patient, actively assigned clinician, caregiver with active consent and `view_checkins: true` | Paginated (`page`, `limit` up to `50`), newest-first by `submitted_at`. Caregiver responses omit free-text `patient_note`. |
| `GET` | `/api/v1/check-ins/:checkInId` | Owning patient, actively assigned clinician, caregiver with active consent and `view_checkins: true` | Returns uniform `404` for missing or unauthorized IDs. |

## Schema Alignment
All queries strictly match the actual PostgreSQL tables created in Stage 2:
- `public.recovery_plans` (`patient_id`, `assigned_clinician_id`, `title`, `description`, `start_date`, `end_date`, `status`, `created_at`, `updated_at`)
- `public.recovery_plan_items` (`recovery_plan_id`, `title`, `instructions`, `category`, `scheduled_frequency`, `is_completed`, `completed_at`, `created_at`)
- `public.daily_checkins` (`patient_id`, `recovery_plan_id`, `pain_score`, `mobility_status`, `wound_observations`, `overall_feeling`, `patient_note`, `submitted_at`, `review_status`)

All routine operations execute through the caller's user-scoped Supabase client so PostgreSQL RLS policies and column-immutability triggers remain active when connected to a live project.

## Deterministic Review-Flagging Utility (`server/src/utils/reviewFlags.ts`)

Check-in triage flags are deterministic, rule-based, and returned separately from `daily_checkins.review_status`:

1. **Elevated pain**: `pain_score >= CHECKIN_ELEVATED_PAIN_THRESHOLD` (configured via environment variable; integer `1–10`, default `7`).
2. **Concerning wound observations**: transparent normalized keyword check over `wound_observations` (e.g., redness, pus, discharge, drainage, oozing, bleeding, swelling, warmth, opening, odor/odour, fever, infection). Whole benign values (`none`, `clean`, `dry`, `healing well`) and negated phrases (`no redness`, `no drainage`) are excluded.
3. **Overall feeling**: `overall_feeling === 'struggling'`.

At submission time, the server sets initial `review_status` to `pending_review` if flagged or `not_required` otherwise. Subsequent clinician confirmation states (`in_review`, `reviewed`) and `clinical_reviews` records remain strictly separate from this computed flag.

### Important Limitations
- The review flag is **administrative triage support only**. It does **not** diagnose conditions, recommend treatments, prescribe medications, or alter recovery instructions.
- Keyword matching cannot capture full clinical context, severity, or every phrasing variation. All check-ins remain accessible to assigned clinicians regardless of flag outcome.
- The default pain threshold (`7/10`) is an operational configuration placeholder and must be reviewed and approved by the clinical team before real patient use.
- No live Supabase connection or live PostgreSQL RLS validation has been performed yet; unit tests run against in-memory mocks.
