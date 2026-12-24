-- =============================================================================
-- REVA — Stage 2 Row Level Security (RLS) & Privilege Guard Migration
-- File: 20261224000200_enable_rls_and_policies.sql
-- Target: Supabase PostgreSQL (schema preparation only; not yet executed live)
-- Security Design Notes:
--   - RLS is enabled on ALL 15 tables.
--   - Helper functions use SECURITY DEFINER with locked search_path to avoid
--     policy recursion while scoping strictly to auth.uid().
--   - Triggers guard column-level immutability that row-level policies alone
--     cannot enforce (e.g., profiles.role, recovery instructions, read_at).
--   - service_role bypasses RLS by design in Supabase; Express server routes
--     MUST enforce application-level authorization before querying.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- Authorization helper functions
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_jwt_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth, pg_temp
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.role', true), ''),
    auth.jwt() ->> 'role',
    ''
  );
$$;

CREATE OR REPLACE FUNCTION public.is_privileged_db_context()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, auth, pg_temp
AS $$
  SELECT public.request_jwt_role() = 'service_role'
    OR (
      public.request_jwt_role() = ''
      AND session_user IN ('postgres', 'supabase_admin')
    );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_patient_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT pt.id
  FROM public.patients pt
  WHERE pt.profile_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_clinician_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT cl.id
  FROM public.clinicians cl
  WHERE cl.profile_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_caregiver_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT cg.id
  FROM public.caregivers cg
  WHERE cg.profile_id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_clinician_assigned_to_patient(target_patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.care_team_assignments cta
    JOIN public.clinicians cl ON cl.id = cta.clinician_id
    WHERE cta.patient_id = target_patient_id
      AND cl.profile_id = auth.uid()
      AND cta.status = 'active'
      AND cta.ended_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.is_patient_assigned_to_clinician(target_clinician_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.care_team_assignments cta
    JOIN public.patients pt ON pt.id = cta.patient_id
    WHERE cta.clinician_id = target_clinician_id
      AND pt.profile_id = auth.uid()
      AND cta.status = 'active'
      AND cta.ended_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION public.caregiver_has_permission(
  target_patient_id uuid,
  permission_key text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.caregiver_consents cc
    JOIN public.caregivers cg ON cg.id = cc.caregiver_id
    WHERE cc.patient_id = target_patient_id
      AND cg.profile_id = auth.uid()
      AND cc.status = 'active'
      AND cc.revoked_at IS NULL
      AND COALESCE((cc.permissions ->> permission_key)::boolean, false) = true
  );
$$;

CREATE OR REPLACE FUNCTION public.caregiver_has_active_consent(target_patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.caregiver_consents cc
    JOIN public.caregivers cg ON cg.id = cc.caregiver_id
    WHERE cc.patient_id = target_patient_id
      AND cg.profile_id = auth.uid()
      AND cc.status = 'active'
      AND cc.revoked_at IS NULL
  );
$$;

-- Tighten function execution privileges
REVOKE ALL ON FUNCTION public.request_jwt_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_privileged_db_context() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_patient_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_clinician_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.current_caregiver_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_clinician_assigned_to_patient(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_patient_assigned_to_clinician(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.caregiver_has_permission(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.caregiver_has_active_consent(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.request_jwt_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_privileged_db_context() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_patient_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_clinician_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.current_caregiver_id() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_clinician_assigned_to_patient(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_patient_assigned_to_clinician(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.caregiver_has_permission(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.caregiver_has_active_consent(uuid) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Column-level protection & append-only triggers
-- -----------------------------------------------------------------------------

-- Prevent ordinary users from changing their own (or any) role or id.
CREATE OR REPLACE FUNCTION public.prevent_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_privileged_db_context() THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'profiles.id cannot be changed';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Changing profile role is not permitted for ordinary users';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_prevent_role_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_change();

-- Prevent patients from editing clinician-authored recovery instructions.
-- Patients may update only is_completed and completed_at.
CREATE OR REPLACE FUNCTION public.protect_recovery_plan_item_instructions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_privileged_db_context()
     AND public.current_user_role() = 'patient' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.recovery_plan_id IS DISTINCT FROM OLD.recovery_plan_id
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.instructions IS DISTINCT FROM OLD.instructions
       OR NEW.category IS DISTINCT FROM OLD.category
       OR NEW.scheduled_frequency IS DISTINCT FROM OLD.scheduled_frequency
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Patients cannot modify clinician-authored recovery plan instructions';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_recovery_plan_items_protect_instructions
  BEFORE UPDATE ON public.recovery_plan_items
  FOR EACH ROW EXECUTE FUNCTION public.protect_recovery_plan_item_instructions();

-- Prevent patients from altering review_status on submitted daily check-ins.
CREATE OR REPLACE FUNCTION public.protect_daily_checkin_review_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_privileged_db_context()
     AND public.current_user_role() = 'patient' THEN
    IF NEW.review_status IS DISTINCT FROM OLD.review_status THEN
      RAISE EXCEPTION 'Patients cannot change check-in review_status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_daily_checkins_protect_review_status
  BEFORE UPDATE ON public.daily_checkins
  FOR EACH ROW EXECUTE FUNCTION public.protect_daily_checkin_review_status();

-- Prevent clinicians from overwriting patient-authored fields when updating review_status.
CREATE OR REPLACE FUNCTION public.protect_daily_checkin_patient_fields_on_clinician_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_privileged_db_context()
     AND public.current_user_role() = 'clinician' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
       OR NEW.recovery_plan_id IS DISTINCT FROM OLD.recovery_plan_id
       OR NEW.pain_score IS DISTINCT FROM OLD.pain_score
       OR NEW.mobility_status IS DISTINCT FROM OLD.mobility_status
       OR NEW.wound_observations IS DISTINCT FROM OLD.wound_observations
       OR NEW.overall_feeling IS DISTINCT FROM OLD.overall_feeling
       OR NEW.patient_note IS DISTINCT FROM OLD.patient_note
       OR NEW.submitted_at IS DISTINCT FROM OLD.submitted_at THEN
      RAISE EXCEPTION 'Clinicians may update only review_status on patient check-ins';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_daily_checkins_protect_patient_fields
  BEFORE UPDATE ON public.daily_checkins
  FOR EACH ROW EXECUTE FUNCTION public.protect_daily_checkin_patient_fields_on_clinician_update();

-- Allow message recipients to mark read_at only; prevent editing sent message contents.
CREATE OR REPLACE FUNCTION public.protect_message_immutability()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, auth, pg_temp
AS $$
BEGIN
  IF NOT public.is_privileged_db_context() THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.patient_id IS DISTINCT FROM OLD.patient_id
       OR NEW.clinician_id IS DISTINCT FROM OLD.clinician_id
       OR NEW.sender_profile_id IS DISTINCT FROM OLD.sender_profile_id
       OR NEW.message_content IS DISTINCT FROM OLD.message_content
       OR NEW.sent_at IS DISTINCT FROM OLD.sent_at THEN
      RAISE EXCEPTION 'Sent message contents and participants cannot be modified';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_messages_protect_immutability
  BEFORE UPDATE ON public.patient_clinician_messages
  FOR EACH ROW EXECUTE FUNCTION public.protect_message_immutability();

-- Enforce append-only audit_logs even against mistaken updates/deletes.
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted';
END;
$$;

CREATE TRIGGER trg_audit_logs_append_only
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- -----------------------------------------------------------------------------
-- Lock down default table privileges for anon / authenticated roles
-- -----------------------------------------------------------------------------
REVOKE ALL ON TABLE
  public.profiles,
  public.patients,
  public.clinicians,
  public.caregivers,
  public.care_team_assignments,
  public.caregiver_consents,
  public.recovery_plans,
  public.recovery_plan_items,
  public.daily_checkins,
  public.medication_plans,
  public.medication_logs,
  public.appointments,
  public.clinical_reviews,
  public.patient_clinician_messages,
  public.audit_logs
FROM anon;

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public.audit_logs FROM authenticated;
REVOKE DELETE, TRUNCATE ON TABLE
  public.profiles,
  public.patients,
  public.clinicians,
  public.caregivers,
  public.care_team_assignments,
  public.recovery_plans,
  public.medication_plans,
  public.medication_logs,
  public.appointments,
  public.clinical_reviews,
  public.patient_clinician_messages
FROM authenticated;

-- -----------------------------------------------------------------------------
-- Enable Row Level Security on ALL 15 tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinicians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caregivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_team_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caregiver_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_plan_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_clinician_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. profiles policies
-- -----------------------------------------------------------------------------
CREATE POLICY profiles_select_self
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid());

CREATE POLICY profiles_select_assigned_counterparts
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.patients pt
      WHERE pt.profile_id = profiles.id
        AND (
          public.is_clinician_assigned_to_patient(pt.id)
          OR public.caregiver_has_active_consent(pt.id)
        )
    )
    OR EXISTS (
      SELECT 1 FROM public.clinicians cl
      WHERE cl.profile_id = profiles.id
        AND public.is_patient_assigned_to_clinician(cl.id)
    )
    OR EXISTS (
      SELECT 1 FROM public.caregivers cg
      JOIN public.caregiver_consents cc ON cc.caregiver_id = cg.id
      WHERE cg.profile_id = profiles.id
        AND cc.patient_id = public.current_patient_id()
    )
  );

-- Self-signup may only create a 'patient' profile; clinician/caregiver roles
-- must be provisioned server-side using privileged credentials.
CREATE POLICY profiles_insert_patient_self_only
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (id = auth.uid() AND role = 'patient');

CREATE POLICY profiles_update_self_no_role_change
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = public.current_user_role());

-- -----------------------------------------------------------------------------
-- 2. patients policies
-- -----------------------------------------------------------------------------
CREATE POLICY patients_select_self
  ON public.patients FOR SELECT
  TO authenticated
  USING (profile_id = auth.uid());

CREATE POLICY patients_select_assigned_clinician
  ON public.patients FOR SELECT
  TO authenticated
  USING (public.is_clinician_assigned_to_patient(id));

CREATE POLICY patients_select_consented_caregiver
  ON public.patients FOR SELECT
  TO authenticated
  USING (public.caregiver_has_active_consent(id));

CREATE POLICY patients_insert_self
  ON public.patients FOR INSERT
  TO authenticated
  WITH CHECK (
    profile_id = auth.uid()
    AND public.current_user_role() = 'patient'
  );

CREATE POLICY patients_update_self
  ON public.patients FOR UPDATE
  TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 3. clinicians policies (provisioning restricted to service_role)
-- -----------------------------------------------------------------------------
CREATE POLICY clinicians_select_self_or_assigned_patient
  ON public.clinicians FOR SELECT
  TO authenticated
  USING (
    profile_id = auth.uid()
    OR public.is_patient_assigned_to_clinician(id)
  );

CREATE POLICY clinicians_update_self
  ON public.clinicians FOR UPDATE
  TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 4. caregivers policies (provisioning restricted to service_role)
-- -----------------------------------------------------------------------------
CREATE POLICY caregivers_select_self_or_patient
  ON public.caregivers FOR SELECT
  TO authenticated
  USING (
    profile_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.caregiver_consents cc
      WHERE cc.caregiver_id = caregivers.id
        AND cc.patient_id = public.current_patient_id()
    )
  );

-- -----------------------------------------------------------------------------
-- 5. care_team_assignments policies (managed strictly server-side)
-- -----------------------------------------------------------------------------
CREATE POLICY cta_select_participant
  ON public.care_team_assignments FOR SELECT
  TO authenticated
  USING (
    patient_id = public.current_patient_id()
    OR clinician_id = public.current_clinician_id()
  );

-- -----------------------------------------------------------------------------
-- 6. caregiver_consents policies
-- -----------------------------------------------------------------------------
CREATE POLICY caregiver_consents_select_authorized
  ON public.caregiver_consents FOR SELECT
  TO authenticated
  USING (
    patient_id = public.current_patient_id()
    OR caregiver_id = public.current_caregiver_id()
    OR public.is_clinician_assigned_to_patient(patient_id)
  );

CREATE POLICY caregiver_consents_insert_patient
  ON public.caregiver_consents FOR INSERT
  TO authenticated
  WITH CHECK (
    patient_id = public.current_patient_id()
    AND status IN ('pending', 'active')
    AND revoked_at IS NULL
  );

-- Patients may update permissions or revoke consent at any time.
CREATE POLICY caregiver_consents_update_patient
  ON public.caregiver_consents FOR UPDATE
  TO authenticated
  USING (patient_id = public.current_patient_id())
  WITH CHECK (patient_id = public.current_patient_id());

-- -----------------------------------------------------------------------------
-- 7. recovery_plans policies
-- -----------------------------------------------------------------------------
CREATE POLICY recovery_plans_select_authorized
  ON public.recovery_plans FOR SELECT
  TO authenticated
  USING (
    patient_id = public.current_patient_id()
    OR public.is_clinician_assigned_to_patient(patient_id)
    OR public.caregiver_has_permission(patient_id, 'view_recovery_plan')
  );

CREATE POLICY recovery_plans_insert_assigned_clinician
  ON public.recovery_plans FOR INSERT
  TO authenticated
  WITH CHECK (
    assigned_clinician_id = public.current_clinician_id()
    AND public.is_clinician_assigned_to_patient(patient_id)
  );

CREATE POLICY recovery_plans_update_assigned_clinician
  ON public.recovery_plans FOR UPDATE
  TO authenticated
  USING (public.is_clinician_assigned_to_patient(patient_id))
  WITH CHECK (public.is_clinician_assigned_to_patient(patient_id));

-- -----------------------------------------------------------------------------
-- 8. recovery_plan_items policies
-- -----------------------------------------------------------------------------
CREATE POLICY rpi_select_authorized
  ON public.recovery_plan_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.recovery_plans rp
      WHERE rp.id = recovery_plan_items.recovery_plan_id
        AND (
          rp.patient_id = public.current_patient_id()
          OR public.is_clinician_assigned_to_patient(rp.patient_id)
          OR public.caregiver_has_permission(rp.patient_id, 'view_recovery_plan')
          OR public.caregiver_has_permission(rp.patient_id, 'view_milestones')
        )
    )
  );

CREATE POLICY rpi_insert_assigned_clinician
  ON public.recovery_plan_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.recovery_plans rp
      WHERE rp.id = recovery_plan_items.recovery_plan_id
        AND public.is_clinician_assigned_to_patient(rp.patient_id)
    )
  );

CREATE POLICY rpi_update_assigned_clinician
  ON public.recovery_plan_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.recovery_plans rp
      WHERE rp.id = recovery_plan_items.recovery_plan_id
        AND public.is_clinician_assigned_to_patient(rp.patient_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.recovery_plans rp
      WHERE rp.id = recovery_plan_items.recovery_plan_id
        AND public.is_clinician_assigned_to_patient(rp.patient_id)
    )
  );

-- Patients may toggle completion status only (trigger blocks edits to instructions).
CREATE POLICY rpi_update_patient_completion_only
  ON public.recovery_plan_items FOR UPDATE
  TO authenticated
  USING (
    public.current_user_role() = 'patient'
    AND EXISTS (
      SELECT 1 FROM public.recovery_plans rp
      WHERE rp.id = recovery_plan_items.recovery_plan_id
        AND rp.patient_id = public.current_patient_id()
    )
  )
  WITH CHECK (
    public.current_user_role() = 'patient'
    AND EXISTS (
      SELECT 1 FROM public.recovery_plans rp
      WHERE rp.id = recovery_plan_items.recovery_plan_id
        AND rp.patient_id = public.current_patient_id()
    )
  );

-- -----------------------------------------------------------------------------
-- 9. daily_checkins policies
-- -----------------------------------------------------------------------------
CREATE POLICY daily_checkins_select_authorized
  ON public.daily_checkins FOR SELECT
  TO authenticated
  USING (
    patient_id = public.current_patient_id()
    OR public.is_clinician_assigned_to_patient(patient_id)
    OR public.caregiver_has_permission(patient_id, 'view_checkins')
  );

CREATE POLICY daily_checkins_insert_patient
  ON public.daily_checkins FOR INSERT
  TO authenticated
  WITH CHECK (
    patient_id = public.current_patient_id()
    AND review_status IN ('not_required', 'pending_review')
  );

CREATE POLICY daily_checkins_update_assigned_clinician_review_status
  ON public.daily_checkins FOR UPDATE
  TO authenticated
  USING (public.is_clinician_assigned_to_patient(patient_id))
  WITH CHECK (public.is_clinician_assigned_to_patient(patient_id));

-- -----------------------------------------------------------------------------
-- 10. medication_plans policies (clinician write only)
-- -----------------------------------------------------------------------------
CREATE POLICY medication_plans_select_authorized
  ON public.medication_plans FOR SELECT
  TO authenticated
  USING (
    patient_id = public.current_patient_id()
    OR public.is_clinician_assigned_to_patient(patient_id)
    OR public.caregiver_has_permission(patient_id, 'view_medications')
  );

CREATE POLICY medication_plans_insert_assigned_clinician
  ON public.medication_plans FOR INSERT
  TO authenticated
  WITH CHECK (
    prescribing_clinician_id = public.current_clinician_id()
    AND public.is_clinician_assigned_to_patient(patient_id)
  );

CREATE POLICY medication_plans_update_assigned_clinician
  ON public.medication_plans FOR UPDATE
  TO authenticated
  USING (public.is_clinician_assigned_to_patient(patient_id))
  WITH CHECK (public.is_clinician_assigned_to_patient(patient_id));

-- -----------------------------------------------------------------------------
-- 11. medication_logs policies
-- -----------------------------------------------------------------------------
CREATE POLICY medication_logs_select_authorized
  ON public.medication_logs FOR SELECT
  TO authenticated
  USING (
    patient_id = public.current_patient_id()
    OR public.is_clinician_assigned_to_patient(patient_id)
    OR public.caregiver_has_permission(patient_id, 'view_medications')
  );

CREATE POLICY medication_logs_insert_patient
  ON public.medication_logs FOR INSERT
  TO authenticated
  WITH CHECK (patient_id = public.current_patient_id());

-- -----------------------------------------------------------------------------
-- 12. appointments policies
-- -----------------------------------------------------------------------------
CREATE POLICY appointments_select_authorized
  ON public.appointments FOR SELECT
  TO authenticated
  USING (
    patient_id = public.current_patient_id()
    OR public.is_clinician_assigned_to_patient(patient_id)
    OR public.caregiver_has_permission(patient_id, 'view_appointments')
  );

CREATE POLICY appointments_insert_assigned_clinician
  ON public.appointments FOR INSERT
  TO authenticated
  WITH CHECK (
    clinician_id = public.current_clinician_id()
    AND public.is_clinician_assigned_to_patient(patient_id)
  );

CREATE POLICY appointments_update_assigned_clinician
  ON public.appointments FOR UPDATE
  TO authenticated
  USING (public.is_clinician_assigned_to_patient(patient_id))
  WITH CHECK (public.is_clinician_assigned_to_patient(patient_id));

-- -----------------------------------------------------------------------------
-- 13. clinical_reviews policies (clinician notes not exposed to caregivers)
-- -----------------------------------------------------------------------------
CREATE POLICY clinical_reviews_select_patient_or_clinician
  ON public.clinical_reviews FOR SELECT
  TO authenticated
  USING (
    patient_id = public.current_patient_id()
    OR public.is_clinician_assigned_to_patient(patient_id)
  );

CREATE POLICY clinical_reviews_insert_assigned_clinician
  ON public.clinical_reviews FOR INSERT
  TO authenticated
  WITH CHECK (
    clinician_id = public.current_clinician_id()
    AND public.is_clinician_assigned_to_patient(patient_id)
  );

CREATE POLICY clinical_reviews_update_author_clinician
  ON public.clinical_reviews FOR UPDATE
  TO authenticated
  USING (
    clinician_id = public.current_clinician_id()
    AND public.is_clinician_assigned_to_patient(patient_id)
  )
  WITH CHECK (
    clinician_id = public.current_clinician_id()
    AND public.is_clinician_assigned_to_patient(patient_id)
  );

-- -----------------------------------------------------------------------------
-- 14. patient_clinician_messages policies
-- -----------------------------------------------------------------------------
CREATE POLICY messages_select_participants
  ON public.patient_clinician_messages FOR SELECT
  TO authenticated
  USING (
    (
      patient_id = public.current_patient_id()
      AND public.is_patient_assigned_to_clinician(clinician_id)
    )
    OR (
      clinician_id = public.current_clinician_id()
      AND public.is_clinician_assigned_to_patient(patient_id)
    )
  );

CREATE POLICY messages_insert_participants
  ON public.patient_clinician_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_profile_id = auth.uid()
    AND (
      (
        patient_id = public.current_patient_id()
        AND public.is_patient_assigned_to_clinician(clinician_id)
      )
      OR (
        clinician_id = public.current_clinician_id()
        AND public.is_clinician_assigned_to_patient(patient_id)
      )
    )
  );

-- Only the recipient may update read_at (trigger prevents editing other fields).
CREATE POLICY messages_update_mark_read_recipient
  ON public.patient_clinician_messages FOR UPDATE
  TO authenticated
  USING (
    sender_profile_id <> auth.uid()
    AND (
      (
        patient_id = public.current_patient_id()
        AND public.is_patient_assigned_to_clinician(clinician_id)
      )
      OR (
        clinician_id = public.current_clinician_id()
        AND public.is_clinician_assigned_to_patient(patient_id)
      )
    )
  )
  WITH CHECK (sender_profile_id <> auth.uid());

-- -----------------------------------------------------------------------------
-- 15. audit_logs policies
-- Intentionally NO SELECT / INSERT / UPDATE / DELETE policies for anon or
-- authenticated roles. Writes happen exclusively via service_role on the
-- backend; reads are restricted to privileged administrative tooling.
-- -----------------------------------------------------------------------------

COMMIT;
