import type { NextFunction, Request, Response } from 'express';
import { patientIdParamSchema } from '../schemas/checkIn.schemas.js';
import {
  clinicianPlanItemUpdateSchema,
  createRecoveryPlanSchema,
  PATIENT_IMMUTABLE_ITEM_FIELDS,
  patientPlanCompletionSchema,
  planIdParamSchema,
  planItemParamsSchema,
} from '../schemas/recoveryPlan.schemas.js';
import {
  createRecoveryPlan as createRecoveryPlanRecord,
  getRecoveryPlanById,
  listPatientRecoveryPlans,
  updateRecoveryPlanItemCompletion,
} from '../services/recoveryPlan.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

function assertRequestAuth(req: Request) {
  if (!req.authUser || !req.supabase) {
    throw ApiError.unauthorized('Authentication is required.', 'MISSING_AUTH_TOKEN');
  }
  return { authUser: req.authUser, supabase: req.supabase };
}

export async function listByPatient(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { patientId } = patientIdParamSchema.parse(req.params);
    const plans = await listPatientRecoveryPlans(supabase, authUser, patientId);
    sendSuccess(res, 200, { plans }, 'Recovery plans retrieved.');
  } catch (error) {
    next(error);
  }
}

export async function getById(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { planId } = planIdParamSchema.parse(req.params);
    const plan = await getRecoveryPlanById(supabase, authUser, planId);
    sendSuccess(res, 200, { plan }, 'Recovery plan retrieved.');
  } catch (error) {
    next(error);
  }
}

export async function create(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);

    // Block attempts to spoof assigned_clinician_id early.
    if (
      req.body &&
      typeof req.body === 'object' &&
      'assigned_clinician_id' in (req.body as Record<string, unknown>)
    ) {
      throw ApiError.forbidden(
        'assigned_clinician_id is derived from your authenticated clinician account and cannot be supplied.',
        'CLINICIAN_ID_SPOOFED',
      );
    }

    const input = createRecoveryPlanSchema.parse(req.body);
    const plan = await createRecoveryPlanRecord(supabase, authUser, input);
    sendSuccess(res, 201, { plan }, 'Recovery plan created.');
  } catch (error) {
    next(error);
  }
}

export async function updateItemCompletion(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { planId, itemId } = planItemParamsSchema.parse(req.params);

    if (authUser.role === 'caregiver') {
      throw ApiError.forbidden(
        'Caregivers have read-only access to recovery plans and cannot update items.',
        'CAREGIVER_READ_ONLY',
      );
    }

    if (authUser.role === 'patient') {
      const rawBody =
        req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const attemptedImmutableField = Object.keys(rawBody).find((key) =>
        PATIENT_IMMUTABLE_ITEM_FIELDS.has(key),
      );
      if (attemptedImmutableField) {
        throw ApiError.forbidden(
          'Patients cannot modify clinician-authored recovery plan instructions.',
          'CLINICAL_INSTRUCTIONS_IMMUTABLE',
        );
      }

      const input = patientPlanCompletionSchema.parse(req.body);
      const item = await updateRecoveryPlanItemCompletion(
        supabase,
        authUser,
        planId,
        itemId,
        input,
      );
      sendSuccess(res, 200, { item }, 'Recovery plan item completion updated.');
      return;
    }

    const input = clinicianPlanItemUpdateSchema.parse(req.body);
    const item = await updateRecoveryPlanItemCompletion(
      supabase,
      authUser,
      planId,
      itemId,
      input,
    );
    sendSuccess(res, 200, { item }, 'Recovery plan item updated.');
  } catch (error) {
    next(error);
  }
}
