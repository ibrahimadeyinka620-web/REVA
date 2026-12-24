# REVA Stage 4.3 — Clinical Reviews & Patient–Clinician Messaging API

This document describes the Stage 4.3 endpoints, the opt-in caregiver review permission migration, authorization rules, and messaging boundaries.

## Opt-In Caregiver Access to Clinical Reviews

Forward migration `server/supabase/migrations/20261224000300_allow_caregiver_view_clinical_reviews.sql` updates the `clinical_reviews` `SELECT` policy to allow caregivers to **read** reviews ONLY when:
1. The caregiver holds an active, non-revoked `caregiver_consents` row (`status = 'active'` AND `revoked_at IS NULL`), **and**
2. The patient explicitly enabled `permissions.view_clinical_reviews = true`.

Default `caregiver_consents.permissions` is intentionally **unchanged**, so no existing consent automatically exposes clinical reviews. Caregivers remain strictly **read-only** on reviews and strictly **excluded** from direct patient–clinician messaging.

## Endpoints

### Clinical Reviews (`public.clinical_reviews`) & Check-In Review Status
| Method | Path | Permitted Actors | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/patients/:patientId/clinical-reviews` | Owning patient, actively assigned clinician, or caregiver with active consent and `view_clinical_reviews: true` | Paginated (`page`, `limit <= 50`), newest-first by `created_at`. |
| `GET` | `/api/v1/clinical-reviews/:reviewId` | Same as above | Uniform `404` when missing or unauthorized. |
| `POST` | `/api/v1/patients/:patientId/clinical-reviews` | Actively assigned clinician only | Rejects spoofed `patient_id`/`clinician_id` (`403`). Validates optional `daily_checkin_id` belongs to `:patientId`. Sets `reviewed_at` when status is `reviewed` and syncs linked check-in `review_status`. |
| `PATCH` | `/api/v1/clinical-reviews/:reviewId` | Authoring actively assigned clinician only | Uniform `404` when missing, unassigned, or authored by another clinician. Syncs linked check-in `review_status` when updated. |
| `PATCH` | `/api/v1/check-ins/:checkInId/review-status` | Actively assigned clinician only | Updates strictly `daily_checkins.review_status` (`not_required`, `pending_review`, `in_review`, `reviewed`); never alters patient-authored fields. |

### Patient–Clinician Messaging (`public.patient_clinician_messages`)
| Method | Path | Permitted Actors | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/patients/:patientId/messages` | Owning patient or actively assigned clinician (scoped to own thread) | Caregivers receive `403 CAREGIVER_MESSAGING_FORBIDDEN`. Paginated (`page`, `limit <= 50`), newest-first by `sent_at`. Optional `clinician_id` filter for patients (verified against active assignments). |
| `POST` | `/api/v1/patients/:patientId/messages` | Owning patient (with assigned `clinician_id`) or actively assigned clinician | Forces `sender_profile_id` server-side. Rejects spoofed `patient_id`/`sender_profile_id` (`403`). Caregivers blocked (`403`). |
| `PATCH` | `/api/v1/messages/:messageId/read` | Recipient participant only (active assignment) | Senders cannot mark their own messages read (uniform `404`). Caregivers blocked (`403`). Idempotent once `read_at` is set. |

## Important Boundaries
- Messaging is **asynchronous stored REST messaging**, **not** real-time WebSocket/push delivery, **not** an automated chatbot, and **not** an emergency channel.
- All routine queries run through the caller's user-scoped Supabase client; `SUPABASE_SERVICE_ROLE_KEY` is never used.
- Mocked unit tests do not validate live PostgreSQL RLS policies, triggers, or migrations.
