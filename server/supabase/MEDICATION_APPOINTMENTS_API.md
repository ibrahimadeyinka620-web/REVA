# REVA Stage 4.2 — Medication Adherence & Appointment API

This document describes the Stage 4.2 API endpoints, authorization safeguards, schema alignment, and intentional workflow boundaries.

## Endpoints

### Medication Plans (`public.medication_plans`)
| Method | Path | Permitted Actors | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/patients/:patientId/medication-plans` | Owning patient, actively assigned clinician, caregiver with active consent and `view_medications: true` | Returns minimal projected plan columns ordered newest-first. |
| `POST` | `/api/v1/patients/:patientId/medication-plans` | Actively assigned clinician only | Derives `prescribing_clinician_id` from authenticated clinician profile; rejects client-supplied `patient_id` or `prescribing_clinician_id` (`403`). Validates `recovery_plan_id` belongs to `:patientId`. Never generates medication recommendations. |
| `GET` | `/api/v1/medication-plans/:medicationPlanId` | Owning patient, actively assigned clinician, caregiver with active consent and `view_medications: true` | Returns uniform `404` when missing or unauthorized. |

### Medication Adherence Logs (`public.medication_logs`)
| Method | Path | Permitted Actors | Notes |
| --- | --- | --- | --- |
| `POST` | `/api/v1/patients/:patientId/medication-logs` | Owning patient only | Uses actual `adherence_status` enum (`taken`, `skipped`, `delayed`, `not_recorded`). Rejects spoofed `patient_id` (`403`) and any prescription-modifying fields (`403 PRESCRIPTION_IMMUTABLE`). Validates `medication_plan_id` ownership. |
| `GET` | `/api/v1/patients/:patientId/medication-logs` | Owning patient, actively assigned clinician, caregiver with active consent and `view_medications: true` | Paginated (`page`, `limit` up to `50`), newest-first by `recorded_at`. Omits private free-text `note` for caregivers. |

### Appointments (`public.appointments`)
| Method | Path | Permitted Actors | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/v1/patients/:patientId/appointments` | Owning patient, actively assigned clinician, caregiver with active consent and `view_appointments: true` | Ordered chronologically by `scheduled_at`. Omits private clinician `notes` for caregivers. |
| `GET` | `/api/v1/appointments/:appointmentId` | Owning patient, actively assigned clinician, caregiver with active consent and `view_appointments: true` | Returns uniform `404` when missing or unauthorized. |
| `POST` | `/api/v1/patients/:patientId/appointments` | Actively assigned clinician only | Validates ISO 8601 datetime with timezone offset, requires a future timestamp (`400 INVALID_APPOINTMENT_DATE`), blocks client-supplied `clinician_id`/`patient_id` (`403`), and prevents duplicate active (`scheduled`/`confirmed`) appointments at the same timestamp (`409 DUPLICATE_APPOINTMENT`). |
| `PATCH` | `/api/v1/appointments/:appointmentId/status` | Actively assigned clinician only | Updates status (`scheduled`, `confirmed`, `completed`, `cancelled`, `no_show`) and optional `notes`. Rejects patients and caregivers with `403 APPOINTMENT_UPDATE_FORBIDDEN`. |

## Policy & Safety Boundaries
- **Adherence logs are non-diagnostic**: missed or delayed doses are recorded as patient-reported adherence events only; the API never interprets them as a diagnosis or instructs patients to double doses or alter prescriptions.
- **Patient cancellation/rescheduling is unsupported**: the Stage 2 RLS policy `appointments_update_assigned_clinician` grants `UPDATE` exclusively to actively assigned clinicians. No patient cancellation or rescheduling endpoint has been invented; patients must request changes through their care team.
- **User-scoped clients only**: all queries execute via the caller's JWT-bound Supabase client; `SUPABASE_SERVICE_ROLE_KEY` is never used.
- **Mocked test boundary**: unit tests run against in-memory mocked Supabase clients and do not prove live PostgreSQL RLS enforcement or live database trigger execution.
