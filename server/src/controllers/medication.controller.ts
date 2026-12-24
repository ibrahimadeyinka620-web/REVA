import type { NextFunction, Request, Response } from 'express';
import { patientIdParamSchema } from '../schemas/checkIn.schemas.js';
import {
  createMedicationLogSchema,
  createMedicationPlanSchema,
  medicationLogPaginationSchema,
  medicationPlanIdParamSchema,
  PRESCRIPTION_FIELDS,
} from '../schemas/medication.schemas.js';
import {
  createMedicationPlan,
  getMedicationPlanById,
  listPatientMedicationLogs,
  listPatientMedicationPlans,
  recordMedicationLog,
} from '../services/medication.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

function assertRequestAuth(req: Request) {
  if (!req.authUser || !req.supabase) {
    throw ApiError.unauthorized('Authentication is required.', 'MISSING_AUTH_TOKEN');
  }
  return { authUser: req.authUser, supabase: req.supabase };
}

export async function listPlansByPatient(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { patientId } = patientIdParamSchema.parse(req.params);
    const plans = await listPatientMedicationPlans(supabase, authUser, patientId);
    sendSuccess(res, 200, { medicationPlans: plans }, 'Medication plans retrieved.');
  } catch (error) {
    next(error);
  }
}

export async function getPlanById(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { medicationPlanId } = medicationPlanIdParamSchema.parse(req.params);
    const plan = await getMedicationPlanById(supabase, authUser, medicationPlanId);
    sendSuccess(res, 200, { medicationPlan: plan }, 'Medication plan retrieved.');
  } catch (error) {
    next(error);
  }
}

export async function createPlanForPatient(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { patientId } = patientIdParamSchema.parse(req.params);

    if (req.body && typeof req.body === 'object') {
      const rawBody = req.body as Record<string, unknown>;
      if ('patient_id' in rawBody) {
        throw ApiError.forbidden(
          'patient_id cannot be supplied in the request body; it is derived from the route context.',
          'PATIENT_ID_SPOOFED',
        );
      }
      if ('prescribing_clinician_id' in rawBody) {
        throw ApiError.forbidden(
          'prescribing_clinician_id is derived from your authenticated clinician account and cannot be supplied.',
          'CLINICIAN_ID_SPOOFED',
        );
      }
    }

    const input = createMedicationPlanSchema.parse(req.body);
    const plan = await createMedicationPlan(supabase, authUser, patientId, input);
    sendSuccess(res, 201, { medicationPlan: plan }, 'Medication plan created.');
  } catch (error) {
    next(error);
  }
}

export async function createLogForPatient(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { patientId } = patientIdParamSchema.parse(req.params);

    if (req.body && typeof req.body === 'object') {
      const rawBody = req.body as Record<string, unknown>;
      if ('patient_id' in rawBody) {
        throw ApiError.forbidden(
          'patient_id cannot be supplied in the request body; it is derived strictly from the authenticated route context.',
          'PATIENT_ID_SPOOFED',
        );
      }

      const attemptedPrescriptionField = Object.keys(rawBody).find((key) =>
        PRESCRIPTION_FIELDS.has(key),
      );
      if (attemptedPrescriptionField) {
        throw ApiError.forbidden(
          'Patients cannot modify prescribed medication names, doses, or instructions when logging adherence.',
          'PRESCRIPTION_IMMUTABLE',
        );
      }
    }

    const input = createMedicationLogSchema.parse(req.body);
    const log = await recordMedicationLog(supabase, authUser, patientId, input);
    sendSuccess(res, 201, { medicationLog: log }, 'Medication adherence recorded.');
  } catch (error) {
    next(error);
  }
}

export async function listLogsByPatient(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { patientId } = patientIdParamSchema.parse(req.params);
    const pagination = medicationLogPaginationSchema.parse(req.query);
    const result = await listPatientMedicationLogs(supabase, authUser, patientId, pagination);
    sendSuccess(
      res,
      200,
      { medicationLogs: result.items },
      'Medication adherence logs retrieved.',
      { pagination: result.pagination },
    );
  } catch (error) {
    next(error);
  }
}
