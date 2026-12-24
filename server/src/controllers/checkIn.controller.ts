import type { NextFunction, Request, Response } from 'express';
import {
  checkInIdParamSchema,
  checkInPaginationSchema,
  createCheckInSchema,
  patientIdParamSchema,
} from '../schemas/checkIn.schemas.js';
import {
  getCheckInById,
  listPatientCheckIns,
  submitDailyCheckIn,
} from '../services/checkIn.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

function assertRequestAuth(req: Request) {
  if (!req.authUser || !req.supabase) {
    throw ApiError.unauthorized('Authentication is required.', 'MISSING_AUTH_TOKEN');
  }
  return { authUser: req.authUser, supabase: req.supabase };
}

export async function createForPatient(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { patientId } = patientIdParamSchema.parse(req.params);

    if (req.body && typeof req.body === 'object') {
      const rawBody = req.body as Record<string, unknown>;

      if ('review_status' in rawBody) {
        throw ApiError.forbidden(
          'Clients cannot set clinician review_status on daily check-ins.',
          'REVIEW_STATUS_FORBIDDEN',
        );
      }

      if ('patient_id' in rawBody) {
        throw ApiError.forbidden(
          'patient_id cannot be supplied in the request body; it is derived strictly from the authenticated route context.',
          'PATIENT_ID_SPOOFED',
        );
      }
    }

    const input = createCheckInSchema.parse(req.body);
    const checkIn = await submitDailyCheckIn(supabase, authUser, patientId, input);
    sendSuccess(
      res,
      201,
      { checkIn, reviewFlag: checkIn.reviewFlag },
      'Daily check-in submitted.',
    );
  } catch (error) {
    next(error);
  }
}

export async function listByPatient(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { patientId } = patientIdParamSchema.parse(req.params);
    const pagination = checkInPaginationSchema.parse(req.query);
    const result = await listPatientCheckIns(supabase, authUser, patientId, pagination);
    sendSuccess(
      res,
      200,
      { checkIns: result.items },
      'Daily check-ins retrieved.',
      { pagination: result.pagination },
    );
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
    const { checkInId } = checkInIdParamSchema.parse(req.params);
    const checkIn = await getCheckInById(supabase, authUser, checkInId);
    sendSuccess(
      res,
      200,
      { checkIn, reviewFlag: checkIn.reviewFlag },
      'Daily check-in retrieved.',
    );
  } catch (error) {
    next(error);
  }
}
