import type { NextFunction, Request, Response } from 'express';
import {
  checkInIdParamSchema,
  patientIdParamSchema,
} from '../schemas/checkIn.schemas.js';
import {
  clinicalReviewPaginationSchema,
  createClinicalReviewSchema,
  reviewIdParamSchema,
  updateCheckInReviewStatusSchema,
  updateClinicalReviewSchema,
} from '../schemas/clinicalReview.schemas.js';
import {
  createClinicalReview,
  getClinicalReviewById,
  listPatientClinicalReviews,
  updateCheckInReviewStatus,
  updateClinicalReview,
} from '../services/clinicalReview.service.js';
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
    const pagination = clinicalReviewPaginationSchema.parse(req.query);
    const result = await listPatientClinicalReviews(
      supabase,
      authUser,
      patientId,
      pagination,
    );
    sendSuccess(
      res,
      200,
      { clinicalReviews: result.items },
      'Clinical reviews retrieved.',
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
    const { reviewId } = reviewIdParamSchema.parse(req.params);
    const review = await getClinicalReviewById(supabase, authUser, reviewId);
    sendSuccess(res, 200, { clinicalReview: review }, 'Clinical review retrieved.');
  } catch (error) {
    next(error);
  }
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
      if ('patient_id' in rawBody) {
        throw ApiError.forbidden(
          'patient_id cannot be supplied in the request body; it is derived from the route context.',
          'PATIENT_ID_SPOOFED',
        );
      }
      if ('clinician_id' in rawBody) {
        throw ApiError.forbidden(
          'clinician_id is derived from your authenticated clinician account and cannot be supplied.',
          'CLINICIAN_ID_SPOOFED',
        );
      }
    }

    const input = createClinicalReviewSchema.parse(req.body);
    const review = await createClinicalReview(supabase, authUser, patientId, input);
    sendSuccess(res, 201, { clinicalReview: review }, 'Clinical review created.');
  } catch (error) {
    next(error);
  }
}

export async function updateById(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { reviewId } = reviewIdParamSchema.parse(req.params);
    const input = updateClinicalReviewSchema.parse(req.body);
    const review = await updateClinicalReview(supabase, authUser, reviewId, input);
    sendSuccess(res, 200, { clinicalReview: review }, 'Clinical review updated.');
  } catch (error) {
    next(error);
  }
}

export async function updateCheckInStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { checkInId } = checkInIdParamSchema.parse(req.params);
    const input = updateCheckInReviewStatusSchema.parse(req.body);
    const checkIn = await updateCheckInReviewStatus(
      supabase,
      authUser,
      checkInId,
      input,
    );
    sendSuccess(res, 200, { checkIn }, 'Check-in review status updated.');
  } catch (error) {
    next(error);
  }
}
