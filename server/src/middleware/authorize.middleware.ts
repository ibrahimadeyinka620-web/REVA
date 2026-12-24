import type { NextFunction, Request, Response } from 'express';
import { uuidSchema } from '../schemas/auth.schemas.js';
import type { CaregiverPermissions, UserRole } from '../types/database.types.js';
import { ApiError } from '../utils/ApiError.js';

type PatientIdExtractor = (req: Request) => string | undefined;

const defaultPatientIdExtractor: PatientIdExtractor = (req) => req.params.patientId;

function assertValidPatientId(req: Request, extractor: PatientIdExtractor): string {
  const rawPatientId = extractor(req);
  const parsed = uuidSchema.safeParse(rawPatientId);
  if (!parsed.success) {
    throw ApiError.badRequest('A valid patient UUID identifier is required.', 'INVALID_PATIENT_ID');
  }
  return parsed.data;
}

/**
 * Requires the authenticated user to hold one of the explicitly permitted roles.
 * Always reads role from the database-verified req.authUser (never req.body or headers).
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(ApiError.unauthorized('Authentication is required.', 'MISSING_AUTH_TOKEN'));
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      next(
        ApiError.forbidden(
          'You do not have permission to access this resource.',
          'INSUFFICIENT_ROLE',
        ),
      );
      return;
    }

    next();
  };
}

/**
 * Ensures the authenticated patient owns the target patient record.
 * Queries the trusted patients table under the caller's user-scoped client (RLS enforced).
 */
export function requirePatientOwnership(
  getPatientId: PatientIdExtractor = defaultPatientIdExtractor,
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser || !req.supabase) {
        throw ApiError.unauthorized('Authentication is required.', 'MISSING_AUTH_TOKEN');
      }

      if (req.authUser.role !== 'patient') {
        throw ApiError.forbidden(
          'Only the owning patient may access this resource.',
          'PATIENT_ACCESS_DENIED',
        );
      }

      const targetPatientId = assertValidPatientId(req, getPatientId);

      const { data: patient, error } = await req.supabase
        .from('patients')
        .select('id, profile_id')
        .eq('id', targetPatientId)
        .eq('profile_id', req.authUser.id)
        .maybeSingle();

      if (error) {
        throw ApiError.internal('Unable to verify patient ownership.');
      }

      if (!patient) {
        throw ApiError.forbidden(
          'You do not have access to this patient record.',
          'PATIENT_ACCESS_DENIED',
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Ensures the authenticated clinician holds an active care_team_assignments record
 * for the target patient (status = 'active' and ended_at IS NULL).
 */
export function requireActiveClinicianAssignment(
  getPatientId: PatientIdExtractor = defaultPatientIdExtractor,
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser || !req.supabase) {
        throw ApiError.unauthorized('Authentication is required.', 'MISSING_AUTH_TOKEN');
      }

      if (req.authUser.role !== 'clinician' || !req.authUser.clinicianId) {
        throw ApiError.forbidden(
          'Active clinician assignment is required to access this resource.',
          'CLINICIAN_NOT_ASSIGNED',
        );
      }

      const targetPatientId = assertValidPatientId(req, getPatientId);

      const { data: assignment, error } = await req.supabase
        .from('care_team_assignments')
        .select('id, status, ended_at')
        .eq('patient_id', targetPatientId)
        .eq('clinician_id', req.authUser.clinicianId)
        .eq('status', 'active')
        .is('ended_at', null)
        .maybeSingle();

      if (error) {
        throw ApiError.internal('Unable to verify clinician assignment.');
      }

      if (!assignment) {
        throw ApiError.forbidden(
          'You are not actively assigned to this patient.',
          'CLINICIAN_NOT_ASSIGNED',
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export interface CaregiverConsentOptions {
  getPatientId?: PatientIdExtractor;
  requiredPermission?: keyof CaregiverPermissions;
}

/**
 * Ensures the authenticated caregiver has an active, non-revoked consent record
 * granted by the target patient (and optionally holds a specific permission flag).
 */
export function requireActiveCaregiverConsent(options: CaregiverConsentOptions = {}) {
  const getPatientId = options.getPatientId ?? defaultPatientIdExtractor;
  const requiredPermission = options.requiredPermission;

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser || !req.supabase) {
        throw ApiError.unauthorized('Authentication is required.', 'MISSING_AUTH_TOKEN');
      }

      if (req.authUser.role !== 'caregiver' || !req.authUser.caregiverId) {
        throw ApiError.forbidden(
          'Active patient consent is required to access this resource.',
          'CAREGIVER_CONSENT_REQUIRED',
        );
      }

      const targetPatientId = assertValidPatientId(req, getPatientId);

      const { data: consent, error } = await req.supabase
        .from('caregiver_consents')
        .select('id, permissions, status, revoked_at')
        .eq('patient_id', targetPatientId)
        .eq('caregiver_id', req.authUser.caregiverId)
        .eq('status', 'active')
        .is('revoked_at', null)
        .maybeSingle();

      if (error) {
        throw ApiError.internal('Unable to verify caregiver consent.');
      }

      if (!consent) {
        throw ApiError.forbidden(
          'No active caregiver consent exists for this patient.',
          'CAREGIVER_CONSENT_REQUIRED',
        );
      }

      if (requiredPermission) {
        const permissions = (consent.permissions ?? {}) as CaregiverPermissions;
        if (permissions[requiredPermission] !== true) {
          throw ApiError.forbidden(
            'Your caregiver consent does not grant permission for this resource.',
            'CAREGIVER_PERMISSION_DENIED',
          );
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
