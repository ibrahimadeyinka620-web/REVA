-- =============================================================================
-- REVA — Stage 2 Initial Database Schema Migration
-- File: 20261224000100_init_reva_schema.sql
-- Target: Supabase PostgreSQL (schema preparation only; not yet executed live)
-- Notes:
--   - Uses UUID primary keys and strict foreign keys, check constraints, and
--     partial unique indexes.
--   - Does NOT store passwords in public.profiles (handled by Supabase Auth).
--   - Does NOT seed fake auth users or real patient information.
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('patient', 'clinician', 'caregiver');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.assignment_status AS ENUM ('active', 'paused', 'ended');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.consent_status AS ENUM ('pending', 'active', 'revoked', 'expired');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.recovery_plan_status AS ENUM ('draft', 'active', 'completed', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.plan_item_category AS ENUM (
    'mobility',
    'wound_care',
    'medication',
    'follow_up',
    'nutrition',
    'monitoring',
    'general'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.mobility_status AS ENUM (
    'independent',
    'using_aid',
    'limited_movement',
    'mostly_resting'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.overall_feeling AS ENUM (
    'better',
    'same',
    'tired_or_sore',
    'struggling'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.checkin_review_status AS ENUM (
    'not_required',
    'pending_review',
    'in_review',
    'reviewed'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.medication_plan_status AS ENUM (
    'active',
    'paused',
    'completed',
    'discontinued'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.adherence_status AS ENUM (
    'taken',
    'skipped',
    'delayed',
    'not_recorded'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.appointment_type AS ENUM ('in_person', 'video', 'phone');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.appointment_status AS ENUM (
    'scheduled',
    'confirmed',
    'completed',
    'cancelled',
    'no_show'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.clinical_review_status AS ENUM (
    'pending',
    'in_progress',
    'reviewed',
    'follow_up_required'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- Shared trigger helper: updated_at timestamp maintenance
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $$
BEGIN
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. profiles (references Supabase auth.users; never stores passwords)
-- -----------------------------------------------------------------------------
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  role public.user_role NOT NULL DEFAULT 'patient',
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_profiles_full_name_length
    CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 160),
  CONSTRAINT chk_profiles_avatar_url_safe
    CHECK (
      avatar_url IS NULL
      OR (char_length(avatar_url) <= 2048 AND avatar_url ~* '^https?://')
    )
);

CREATE INDEX idx_profiles_role ON public.profiles (role);

CREATE TRIGGER trg_profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. patients (minimal necessary demographics only)
-- -----------------------------------------------------------------------------
CREATE TABLE public.patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  date_of_birth date,
  preferred_language text,
  mrn_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_patients_dob_not_future
    CHECK (date_of_birth IS NULL OR date_of_birth <= CURRENT_DATE),
  CONSTRAINT chk_patients_preferred_language_len
    CHECK (
      preferred_language IS NULL
      OR char_length(btrim(preferred_language)) BETWEEN 2 AND 35
    ),
  CONSTRAINT chk_patients_mrn_code_len
    CHECK (
      mrn_code IS NULL
      OR char_length(btrim(mrn_code)) BETWEEN 3 AND 64
    )
);

CREATE UNIQUE INDEX uq_patients_mrn_code
  ON public.patients (mrn_code)
  WHERE mrn_code IS NOT NULL;

CREATE TRIGGER trg_patients_set_updated_at
  BEFORE UPDATE ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. clinicians
-- -----------------------------------------------------------------------------
CREATE TABLE public.clinicians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  designation text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_clinicians_designation_len
    CHECK (char_length(btrim(designation)) BETWEEN 2 AND 120)
);

-- -----------------------------------------------------------------------------
-- 4. caregivers
-- -----------------------------------------------------------------------------
CREATE TABLE public.caregivers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 5. care_team_assignments
-- -----------------------------------------------------------------------------
CREATE TABLE public.care_team_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  clinician_id uuid NOT NULL REFERENCES public.clinicians(id) ON DELETE RESTRICT,
  status public.assignment_status NOT NULL DEFAULT 'active',
  assigned_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz,
  CONSTRAINT chk_cta_status_ended_at
    CHECK (
      (status = 'ended' AND ended_at IS NOT NULL)
      OR (status <> 'ended' AND ended_at IS NULL)
    ),
  CONSTRAINT chk_cta_ended_after_assigned
    CHECK (ended_at IS NULL OR ended_at >= assigned_at)
);

-- Prevent duplicate active assignments for the same patient/clinician pair.
CREATE UNIQUE INDEX uq_care_team_assignments_active_pair
  ON public.care_team_assignments (patient_id, clinician_id)
  WHERE status = 'active';

CREATE INDEX idx_care_team_assignments_clinician_status
  ON public.care_team_assignments (clinician_id, status);

CREATE INDEX idx_care_team_assignments_patient_status
  ON public.care_team_assignments (patient_id, status);

-- -----------------------------------------------------------------------------
-- 6. caregiver_consents
-- -----------------------------------------------------------------------------
CREATE TABLE public.caregiver_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  caregiver_id uuid NOT NULL REFERENCES public.caregivers(id) ON DELETE CASCADE,
  permissions jsonb NOT NULL DEFAULT jsonb_build_object(
    'view_recovery_plan', true,
    'view_milestones', true,
    'view_medications', true,
    'view_appointments', true,
    'view_checkins', true
  ),
  status public.consent_status NOT NULL DEFAULT 'active',
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  CONSTRAINT chk_caregiver_consents_permissions_object
    CHECK (jsonb_typeof(permissions) = 'object'),
  CONSTRAINT chk_caregiver_consents_status_revoked_at
    CHECK (
      (status = 'revoked' AND revoked_at IS NOT NULL)
      OR (status <> 'revoked' AND revoked_at IS NULL)
    ),
  CONSTRAINT chk_caregiver_consents_revoked_after_granted
    CHECK (revoked_at IS NULL OR revoked_at >= granted_at)
);

-- Prevent duplicate pending/active consents for the same patient/caregiver pair.
CREATE UNIQUE INDEX uq_caregiver_consents_active_pair
  ON public.caregiver_consents (patient_id, caregiver_id)
  WHERE status IN ('pending', 'active');

CREATE INDEX idx_caregiver_consents_caregiver_status
  ON public.caregiver_consents (caregiver_id, status);

CREATE INDEX idx_caregiver_consents_patient_status
  ON public.caregiver_consents (patient_id, status);

-- -----------------------------------------------------------------------------
-- 7. recovery_plans
-- -----------------------------------------------------------------------------
CREATE TABLE public.recovery_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  assigned_clinician_id uuid NOT NULL REFERENCES public.clinicians(id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  start_date date NOT NULL,
  end_date date,
  status public.recovery_plan_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_recovery_plans_title_len
    CHECK (char_length(btrim(title)) BETWEEN 1 AND 180),
  CONSTRAINT chk_recovery_plans_description_len
    CHECK (char_length(description) <= 4000),
  CONSTRAINT chk_recovery_plans_date_range
    CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX idx_recovery_plans_patient_status
  ON public.recovery_plans (patient_id, status);

CREATE INDEX idx_recovery_plans_clinician
  ON public.recovery_plans (assigned_clinician_id);

CREATE TRIGGER trg_recovery_plans_set_updated_at
  BEFORE UPDATE ON public.recovery_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. recovery_plan_items
-- -----------------------------------------------------------------------------
CREATE TABLE public.recovery_plan_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recovery_plan_id uuid NOT NULL REFERENCES public.recovery_plans(id) ON DELETE CASCADE,
  title text NOT NULL,
  instructions text NOT NULL,
  category public.plan_item_category NOT NULL DEFAULT 'general',
  scheduled_frequency text NOT NULL,
  is_completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_rpi_title_len
    CHECK (char_length(btrim(title)) BETWEEN 1 AND 180),
  CONSTRAINT chk_rpi_instructions_len
    CHECK (char_length(btrim(instructions)) BETWEEN 1 AND 4000),
  CONSTRAINT chk_rpi_frequency_len
    CHECK (char_length(btrim(scheduled_frequency)) BETWEEN 1 AND 120),
  CONSTRAINT chk_rpi_completion_consistency
    CHECK (
      (is_completed = true AND completed_at IS NOT NULL)
      OR (is_completed = false AND completed_at IS NULL)
    )
);

CREATE INDEX idx_recovery_plan_items_plan_category
  ON public.recovery_plan_items (recovery_plan_id, category);

-- -----------------------------------------------------------------------------
-- 9. daily_checkins
-- -----------------------------------------------------------------------------
CREATE TABLE public.daily_checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  recovery_plan_id uuid REFERENCES public.recovery_plans(id) ON DELETE SET NULL,
  pain_score smallint NOT NULL,
  mobility_status public.mobility_status NOT NULL,
  wound_observations text[] NOT NULL DEFAULT ARRAY[]::text[],
  overall_feeling public.overall_feeling NOT NULL,
  patient_note text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  review_status public.checkin_review_status NOT NULL DEFAULT 'not_required',
  CONSTRAINT chk_daily_checkins_pain_score_range
    CHECK (pain_score >= 0 AND pain_score <= 10),
  CONSTRAINT chk_daily_checkins_wound_obs_count
    CHECK (cardinality(wound_observations) <= 10),
  CONSTRAINT chk_daily_checkins_note_len
    CHECK (patient_note IS NULL OR char_length(patient_note) <= 1000)
);

CREATE INDEX idx_daily_checkins_patient_submitted
  ON public.daily_checkins (patient_id, submitted_at DESC);

CREATE INDEX idx_daily_checkins_review_status
  ON public.daily_checkins (review_status, submitted_at DESC)
  WHERE review_status IN ('pending_review', 'in_review');

CREATE INDEX idx_daily_checkins_recovery_plan
  ON public.daily_checkins (recovery_plan_id)
  WHERE recovery_plan_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 10. medication_plans (clinician-authored; read-only to patients/caregivers)
-- -----------------------------------------------------------------------------
CREATE TABLE public.medication_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  recovery_plan_id uuid NOT NULL REFERENCES public.recovery_plans(id) ON DELETE CASCADE,
  medication_name text NOT NULL,
  dosage_instructions text NOT NULL,
  frequency text NOT NULL,
  start_date date NOT NULL,
  end_date date,
  prescribing_clinician_id uuid NOT NULL REFERENCES public.clinicians(id) ON DELETE RESTRICT,
  status public.medication_plan_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_med_plans_name_len
    CHECK (char_length(btrim(medication_name)) BETWEEN 1 AND 180),
  CONSTRAINT chk_med_plans_dosage_len
    CHECK (char_length(btrim(dosage_instructions)) BETWEEN 1 AND 500),
  CONSTRAINT chk_med_plans_frequency_len
    CHECK (char_length(btrim(frequency)) BETWEEN 1 AND 120),
  CONSTRAINT chk_med_plans_date_range
    CHECK (end_date IS NULL OR end_date >= start_date)
);

CREATE INDEX idx_medication_plans_patient_status
  ON public.medication_plans (patient_id, status);

CREATE INDEX idx_medication_plans_recovery_plan
  ON public.medication_plans (recovery_plan_id);

CREATE INDEX idx_medication_plans_prescriber
  ON public.medication_plans (prescribing_clinician_id);

CREATE TRIGGER trg_medication_plans_set_updated_at
  BEFORE UPDATE ON public.medication_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 11. medication_logs
-- -----------------------------------------------------------------------------
CREATE TABLE public.medication_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  medication_plan_id uuid NOT NULL REFERENCES public.medication_plans(id) ON DELETE RESTRICT,
  adherence_status public.adherence_status NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  note text,
  CONSTRAINT chk_medication_logs_note_len
    CHECK (note IS NULL OR char_length(note) <= 500)
);

CREATE INDEX idx_medication_logs_patient_recorded
  ON public.medication_logs (patient_id, recorded_at DESC);

CREATE INDEX idx_medication_logs_plan_recorded
  ON public.medication_logs (medication_plan_id, recorded_at DESC);

-- -----------------------------------------------------------------------------
-- 12. appointments
-- -----------------------------------------------------------------------------
CREATE TABLE public.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  clinician_id uuid NOT NULL REFERENCES public.clinicians(id) ON DELETE RESTRICT,
  scheduled_at timestamptz NOT NULL,
  appointment_type public.appointment_type NOT NULL,
  status public.appointment_status NOT NULL DEFAULT 'scheduled',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_appointments_notes_len
    CHECK (notes IS NULL OR char_length(notes) <= 1000)
);

CREATE INDEX idx_appointments_patient_scheduled
  ON public.appointments (patient_id, scheduled_at);

CREATE INDEX idx_appointments_clinician_scheduled
  ON public.appointments (clinician_id, scheduled_at);

CREATE INDEX idx_appointments_status_scheduled
  ON public.appointments (status, scheduled_at);

CREATE TRIGGER trg_appointments_set_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 13. clinical_reviews
-- -----------------------------------------------------------------------------
CREATE TABLE public.clinical_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  clinician_id uuid NOT NULL REFERENCES public.clinicians(id) ON DELETE RESTRICT,
  daily_checkin_id uuid REFERENCES public.daily_checkins(id) ON DELETE SET NULL,
  review_notes text NOT NULL,
  review_status public.clinical_review_status NOT NULL DEFAULT 'pending',
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_clinical_reviews_notes_len
    CHECK (char_length(btrim(review_notes)) BETWEEN 1 AND 4000),
  CONSTRAINT chk_clinical_reviews_reviewed_at
    CHECK (review_status <> 'reviewed' OR reviewed_at IS NOT NULL)
);

CREATE INDEX idx_clinical_reviews_patient_created
  ON public.clinical_reviews (patient_id, created_at DESC);

CREATE INDEX idx_clinical_reviews_clinician_status
  ON public.clinical_reviews (clinician_id, review_status);

CREATE INDEX idx_clinical_reviews_checkin
  ON public.clinical_reviews (daily_checkin_id)
  WHERE daily_checkin_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 14. patient_clinician_messages
-- -----------------------------------------------------------------------------
CREATE TABLE public.patient_clinician_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  clinician_id uuid NOT NULL REFERENCES public.clinicians(id) ON DELETE RESTRICT,
  sender_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  message_content text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  CONSTRAINT chk_messages_content_len
    CHECK (char_length(btrim(message_content)) BETWEEN 1 AND 2000),
  CONSTRAINT chk_messages_read_after_sent
    CHECK (read_at IS NULL OR read_at >= sent_at)
);

CREATE INDEX idx_messages_thread_sent
  ON public.patient_clinician_messages (patient_id, clinician_id, sent_at DESC);

CREATE INDEX idx_messages_sender
  ON public.patient_clinician_messages (sender_profile_id, sent_at DESC);

CREATE INDEX idx_messages_unread
  ON public.patient_clinician_messages (patient_id, clinician_id)
  WHERE read_at IS NULL;

-- -----------------------------------------------------------------------------
-- 15. audit_logs (append-only; minimal metadata)
-- -----------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_profile_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  resource_type text NOT NULL,
  resource_id uuid,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT chk_audit_logs_action_len
    CHECK (char_length(btrim(action)) BETWEEN 1 AND 100),
  CONSTRAINT chk_audit_logs_resource_type_len
    CHECK (char_length(btrim(resource_type)) BETWEEN 1 AND 100),
  CONSTRAINT chk_audit_logs_metadata_object
    CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX idx_audit_logs_actor_time
  ON public.audit_logs (actor_profile_id, occurred_at DESC);

CREATE INDEX idx_audit_logs_resource
  ON public.audit_logs (resource_type, resource_id, occurred_at DESC);

CREATE INDEX idx_audit_logs_occurred_at
  ON public.audit_logs (occurred_at DESC);

-- -----------------------------------------------------------------------------
-- Cross-table relational integrity triggers
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_daily_checkin_plan_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  plan_patient_id uuid;
BEGIN
  IF NEW.recovery_plan_id IS NOT NULL THEN
    SELECT rp.patient_id INTO plan_patient_id
    FROM public.recovery_plans rp
    WHERE rp.id = NEW.recovery_plan_id;

    IF plan_patient_id IS NULL OR plan_patient_id <> NEW.patient_id THEN
      RAISE EXCEPTION 'daily_checkins.recovery_plan_id must belong to the same patient_id';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_daily_checkins_validate_plan
  BEFORE INSERT OR UPDATE ON public.daily_checkins
  FOR EACH ROW EXECUTE FUNCTION public.validate_daily_checkin_plan_owner();

CREATE OR REPLACE FUNCTION public.validate_medication_plan_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  plan_patient_id uuid;
BEGIN
  SELECT rp.patient_id INTO plan_patient_id
  FROM public.recovery_plans rp
  WHERE rp.id = NEW.recovery_plan_id;

  IF plan_patient_id IS NULL OR plan_patient_id <> NEW.patient_id THEN
    RAISE EXCEPTION 'medication_plans.recovery_plan_id must belong to the same patient_id';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_medication_plans_validate_plan
  BEFORE INSERT OR UPDATE ON public.medication_plans
  FOR EACH ROW EXECUTE FUNCTION public.validate_medication_plan_owner();

CREATE OR REPLACE FUNCTION public.validate_medication_log_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  med_patient_id uuid;
BEGIN
  SELECT mp.patient_id INTO med_patient_id
  FROM public.medication_plans mp
  WHERE mp.id = NEW.medication_plan_id;

  IF med_patient_id IS NULL OR med_patient_id <> NEW.patient_id THEN
    RAISE EXCEPTION 'medication_logs.medication_plan_id must belong to the same patient_id';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_medication_logs_validate_plan
  BEFORE INSERT OR UPDATE ON public.medication_logs
  FOR EACH ROW EXECUTE FUNCTION public.validate_medication_log_owner();

CREATE OR REPLACE FUNCTION public.validate_clinical_review_checkin_owner()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  checkin_patient_id uuid;
BEGIN
  IF NEW.daily_checkin_id IS NOT NULL THEN
    SELECT dc.patient_id INTO checkin_patient_id
    FROM public.daily_checkins dc
    WHERE dc.id = NEW.daily_checkin_id;

    IF checkin_patient_id IS NULL OR checkin_patient_id <> NEW.patient_id THEN
      RAISE EXCEPTION 'clinical_reviews.daily_checkin_id must belong to the same patient_id';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_clinical_reviews_validate_checkin
  BEFORE INSERT OR UPDATE ON public.clinical_reviews
  FOR EACH ROW EXECUTE FUNCTION public.validate_clinical_review_checkin_owner();

CREATE OR REPLACE FUNCTION public.validate_message_sender_participant()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  patient_profile_id uuid;
  clinician_profile_id uuid;
BEGIN
  SELECT p.profile_id INTO patient_profile_id
  FROM public.patients p
  WHERE p.id = NEW.patient_id;

  SELECT c.profile_id INTO clinician_profile_id
  FROM public.clinicians c
  WHERE c.id = NEW.clinician_id;

  IF NEW.sender_profile_id IS DISTINCT FROM patient_profile_id
     AND NEW.sender_profile_id IS DISTINCT FROM clinician_profile_id THEN
    RAISE EXCEPTION 'patient_clinician_messages.sender_profile_id must be the patient or clinician participant';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_messages_validate_sender
  BEFORE INSERT OR UPDATE ON public.patient_clinician_messages
  FOR EACH ROW EXECUTE FUNCTION public.validate_message_sender_participant();

COMMIT;
