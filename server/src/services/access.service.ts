import type { AppSupabaseClient } from '../config/supabase.js';
import type { CaregiverPermissions } from '../types/database.types.js';
import type { AuthenticatedUser } from '../types/express.d.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Verifies that the authenticated patient owns the specified patient record.
 * Queries public.patients under the caller's user-scoped client (RLS enforced).
 */
export async function hasPatientOwnership(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
): Promise<boolean> {
  if (authUser.role !== 'patient') {
    return false;
  }

  const { data: patient, error } = await supabase
    .from('patients')
    .select('id, profile_id')
    .eq('id', patientId)
    .eq('profile_id', authUser.id)
    .maybeSingle();

  if (error) {
    throw ApiError.internal('Unable to verify patient ownership.');
  }

  return Boolean(patient);
}

/**
 * Verifies that the authenticated clinician holds an active, non-ended
 * care_team_assignments record for the specified patient.
 */
export async function hasActiveClinicianAssignment(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
): Promise<boolean> {
  if (authUser.role !== 'clinician' || !authUser.clinicianId) {
    return false;
  }

  const { data: assignment, error } = await supabase
    .from('care_team_assignments')
    .select('id, status, ended_at')
    .eq('patient_id', patientId)
    .eq('clinician_id', authUser.clinicianId)
    .eq('status', 'active')
    .is('ended_at', null)
    .maybeSingle();

  if (error) {
    throw ApiError.internal('Unable to verify clinician assignment.');
  }

  return Boolean(assignment);
}

/**
 * Verifies that the authenticated caregiver holds an active, non-revoked
 * caregiver_consents record with the required permission flag explicitly enabled.
 */
export async function hasActiveCaregiverPermission(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  requiredPermission: keyof CaregiverPermissions,
): Promise<{ hasConsent: boolean; hasPermission: boolean }> {
  if (authUser.role !== 'caregiver' || !authUser.caregiverId) {
    return { hasConsent: false, hasPermission: false };
  }

  const { data: consent, error } = await supabase
    .from('caregiver_consents')
    .select('id, permissions, status, revoked_at')
    .eq('patient_id', patientId)
    .eq('caregiver_id', authUser.caregiverId)
    .eq('status', 'active')
    .is('revoked_at', null)
    .maybeSingle();

  if (error) {
    throw ApiError.internal('Unable to verify caregiver consent.');
  }

  if (!consent) {
    return { hasConsent: false, hasPermission: false };
  }

  const permissions = (consent.permissions ?? {}) as CaregiverPermissions;
  return {
    hasConsent: true,
    hasPermission: permissions[requiredPermission] === true,
  };
}

/**
 * Checks whether the caller is authorized to read a patient's resource
 * according to their verified role and trusted database relationships.
 */
export async function canReadPatientResource(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  caregiverPermission: keyof CaregiverPermissions,
): Promise<boolean> {
  if (authUser.role === 'patient') {
    return hasPatientOwnership(supabase, authUser, patientId);
  }

  if (authUser.role === 'clinician') {
    return hasActiveClinicianAssignment(supabase, authUser, patientId);
  }

  if (authUser.role === 'caregiver') {
    const result = await hasActiveCaregiverPermission(
      supabase,
      authUser,
      patientId,
      caregiverPermission,
    );
    return result.hasConsent && result.hasPermission;
  }

  return false;
}
