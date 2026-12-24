-- =============================================================================
-- REVA — Stage 4.3 Forward Migration: Opt-in Caregiver Access to Clinical Reviews
-- File: 20261224000300_allow_caregiver_view_clinical_reviews.sql
--
-- Purpose:
--   Allows a caregiver to READ public.clinical_reviews for a patient ONLY when:
--     1. The caregiver holds an active, non-revoked caregiver_consents row for
--        that patient (status = 'active' AND revoked_at IS NULL), AND
--     2. The patient has explicitly enabled permissions.view_clinical_reviews = true.
--
-- Safety notes:
--   - Does NOT modify existing caregiver_consents default permissions, so NO
--     existing consent grants access automatically (strict opt-in).
--   - Caregivers remain strictly READ-ONLY (no INSERT/UPDATE/DELETE policies).
--   - patient_clinician_messages remains restricted to assigned patient & clinician.
-- =============================================================================

BEGIN;

DROP POLICY IF EXISTS clinical_reviews_select_patient_or_clinician ON public.clinical_reviews;

CREATE POLICY clinical_reviews_select_authorized
  ON public.clinical_reviews FOR SELECT
  TO authenticated
  USING (
    patient_id = public.current_patient_id()
    OR public.is_clinician_assigned_to_patient(patient_id)
    OR public.caregiver_has_permission(patient_id, 'view_clinical_reviews')
  );

COMMIT;
