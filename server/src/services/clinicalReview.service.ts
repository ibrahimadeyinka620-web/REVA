import type { AppSupabaseClient } from '../config/supabase.js';
import type {
  ClinicalReviewPaginationQuery,
  CreateClinicalReviewInput,
  UpdateCheckInReviewStatusInput,
  UpdateClinicalReviewInput,
} from '../schemas/clinicalReview.schemas.js';
import type {
  CheckinReviewStatus,
  ClinicalReviewStatus,
} from '../types/database.types.js';
import type { AuthenticatedUser } from '../types/express.d.js';
import { ApiError } from '../utils/ApiError.js';
import {
  canReadPatientResource,
  hasActiveClinicianAssignment,
} from './access.service.js';

export interface ClinicalReviewDto {
  id: string;
  patient_id: string;
  clinician_id: string;
  daily_checkin_id: string | null;
  review_notes: string;
  review_status: ClinicalReviewStatus;
  reviewed_at: string | null;
  created_at: string;
}

export interface PaginatedClinicalReviewsResult {
  items: ClinicalReviewDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface CheckInReviewStatusResult {
  id: string;
  patient_id: string;
  review_status: CheckinReviewStatus;
}

const CLINICAL_REVIEW_COLUMNS =
  'id, patient_id, clinician_id, daily_checkin_id, review_notes, review_status, reviewed_at, created_at';

function mapReviewNotFound(): ApiError {
  return ApiError.notFound('Clinical review not found.', 'CLINICAL_REVIEW_NOT_FOUND');
}

function mapCheckInNotFound(): ApiError {
  return ApiError.notFound('Daily check-in not found.', 'CHECK_IN_NOT_FOUND');
}

function mapClinicalStatusToCheckInStatus(
  status: ClinicalReviewStatus,
): CheckinReviewStatus {
  switch (status) {
    case 'reviewed':
      return 'reviewed';
    case 'in_progress':
      return 'in_review';
    case 'pending':
    case 'follow_up_required':
      return 'pending_review';
  }
}

export async function listPatientClinicalReviews(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  pagination: ClinicalReviewPaginationQuery,
): Promise<PaginatedClinicalReviewsResult> {
  // Opt-in caregiver permission: view_clinical_reviews must be explicitly true.
  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    patientId,
    'view_clinical_reviews',
  );

  if (!authorized) {
    throw ApiError.forbidden(
      'You do not have permission to view clinical reviews for this patient.',
      'RESOURCE_ACCESS_DENIED',
    );
  }

  const offset = (pagination.page - 1) * pagination.limit;
  const end = offset + pagination.limit - 1;

  const { data, error, count } = await supabase
    .from('clinical_reviews')
    .select(CLINICAL_REVIEW_COLUMNS, { count: 'exact' })
    .eq('patient_id', patientId)
    .order('created_at', { ascending: false })
    .range(offset, end);

  if (error) {
    throw ApiError.internal('Unable to retrieve clinical reviews.');
  }

  const items = (data ?? []) as ClinicalReviewDto[];
  const total = count ?? items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pagination.limit);

  return {
    items,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages,
      hasNextPage: pagination.page < totalPages,
      hasPreviousPage: pagination.page > 1,
    },
  };
}

export async function getClinicalReviewById(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  reviewId: string,
): Promise<ClinicalReviewDto> {
  const { data: review, error } = await supabase
    .from('clinical_reviews')
    .select(CLINICAL_REVIEW_COLUMNS)
    .eq('id', reviewId)
    .maybeSingle();

  if (error) {
    throw ApiError.internal('Unable to retrieve clinical review.');
  }

  // Uniform 404 prevents leaking whether unauthorized clinical reviews exist.
  if (!review) {
    throw mapReviewNotFound();
  }

  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    review.patient_id,
    'view_clinical_reviews',
  );

  if (!authorized) {
    throw mapReviewNotFound();
  }

  return review as ClinicalReviewDto;
}

export async function createClinicalReview(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  input: CreateClinicalReviewInput,
): Promise<ClinicalReviewDto> {
  if (authUser.role !== 'clinician' || !authUser.clinicianId) {
    throw ApiError.forbidden(
      'Only actively assigned clinicians may create clinical reviews.',
      'INSUFFICIENT_ROLE',
    );
  }

  const isAssigned = await hasActiveClinicianAssignment(
    supabase,
    authUser,
    patientId,
  );

  if (!isAssigned) {
    throw ApiError.forbidden(
      'You are not actively assigned to this patient.',
      'CLINICIAN_NOT_ASSIGNED',
    );
  }

  // Verify any referenced daily check-in belongs to the same patient.
  if (input.daily_checkin_id) {
    const { data: checkIn, error: checkInError } = await supabase
      .from('daily_checkins')
      .select('id, patient_id')
      .eq('id', input.daily_checkin_id)
      .eq('patient_id', patientId)
      .maybeSingle();

    if (checkInError) {
      throw ApiError.internal('Unable to validate daily check-in reference.');
    }

    if (!checkIn) {
      throw ApiError.badRequest(
        'Referenced daily check-in is invalid for this patient.',
        'INVALID_CHECK_IN',
      );
    }
  }

  const reviewedAt =
    input.review_status === 'reviewed' ? new Date().toISOString() : null;

  const { data: created, error: insertError } = await supabase
    .from('clinical_reviews')
    .insert({
      patient_id: patientId,
      clinician_id: authUser.clinicianId,
      daily_checkin_id: input.daily_checkin_id ?? null,
      review_notes: input.review_notes,
      review_status: input.review_status,
      reviewed_at: reviewedAt,
    })
    .select(CLINICAL_REVIEW_COLUMNS)
    .single();

  if (insertError || !created) {
    throw ApiError.internal('Unable to create clinical review.');
  }

  // Sync linked check-in's review_status without modifying patient-authored fields.
  if (input.daily_checkin_id) {
    const syncedStatus = mapClinicalStatusToCheckInStatus(input.review_status);
    const { error: syncError } = await supabase
      .from('daily_checkins')
      .update({ review_status: syncedStatus })
      .eq('id', input.daily_checkin_id)
      .eq('patient_id', patientId);

    if (syncError) {
      throw ApiError.internal('Clinical review saved, but check-in status could not be updated.');
    }
  }

  return created as ClinicalReviewDto;
}

export async function updateClinicalReview(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  reviewId: string,
  input: UpdateClinicalReviewInput,
): Promise<ClinicalReviewDto> {
  if (authUser.role !== 'clinician' || !authUser.clinicianId) {
    throw ApiError.forbidden(
      'Only the authoring assigned clinician may update a clinical review.',
      'INSUFFICIENT_ROLE',
    );
  }

  const { data: existing, error: lookupError } = await supabase
    .from('clinical_reviews')
    .select(CLINICAL_REVIEW_COLUMNS)
    .eq('id', reviewId)
    .maybeSingle();

  if (lookupError) {
    throw ApiError.internal('Unable to retrieve clinical review.');
  }

  if (!existing || existing.clinician_id !== authUser.clinicianId) {
    throw mapReviewNotFound();
  }

  const isAssigned = await hasActiveClinicianAssignment(
    supabase,
    authUser,
    existing.patient_id,
  );

  if (!isAssigned) {
    throw mapReviewNotFound();
  }

  const payload: {
    review_notes?: string;
    review_status?: ClinicalReviewStatus;
    reviewed_at?: string | null;
  } = {};

  if (input.review_notes !== undefined) {
    payload.review_notes = input.review_notes;
  }

  if (input.review_status !== undefined) {
    payload.review_status = input.review_status;
    if (input.review_status === 'reviewed') {
      payload.reviewed_at = existing.reviewed_at ?? new Date().toISOString();
    } else {
      payload.reviewed_at = null;
    }
  }

  const { data: updated, error: updateError } = await supabase
    .from('clinical_reviews')
    .update(payload)
    .eq('id', reviewId)
    .eq('clinician_id', authUser.clinicianId)
    .select(CLINICAL_REVIEW_COLUMNS)
    .maybeSingle();

  if (updateError) {
    throw ApiError.internal('Unable to update clinical review.');
  }

  if (!updated) {
    throw mapReviewNotFound();
  }

  if (input.review_status !== undefined && existing.daily_checkin_id) {
    const syncedStatus = mapClinicalStatusToCheckInStatus(input.review_status);
    const { error: syncError } = await supabase
      .from('daily_checkins')
      .update({ review_status: syncedStatus })
      .eq('id', existing.daily_checkin_id)
      .eq('patient_id', existing.patient_id);

    if (syncError) {
      throw ApiError.internal('Clinical review updated, but check-in status could not be synced.');
    }
  }

  return updated as ClinicalReviewDto;
}

export async function updateCheckInReviewStatus(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  checkInId: string,
  input: UpdateCheckInReviewStatusInput,
): Promise<CheckInReviewStatusResult> {
  if (authUser.role !== 'clinician' || !authUser.clinicianId) {
    throw ApiError.forbidden(
      'Only actively assigned clinicians may update check-in review status.',
      'REVIEW_STATUS_UPDATE_FORBIDDEN',
    );
  }

  const { data: existing, error: lookupError } = await supabase
    .from('daily_checkins')
    .select('id, patient_id, review_status')
    .eq('id', checkInId)
    .maybeSingle();

  if (lookupError) {
    throw ApiError.internal('Unable to retrieve daily check-in.');
  }

  if (!existing) {
    throw mapCheckInNotFound();
  }

  const isAssigned = await hasActiveClinicianAssignment(
    supabase,
    authUser,
    existing.patient_id,
  );

  if (!isAssigned) {
    throw mapCheckInNotFound();
  }

  // Updates strictly review_status, leaving all patient-authored fields untouched.
  const { data: updated, error: updateError } = await supabase
    .from('daily_checkins')
    .update({ review_status: input.review_status })
    .eq('id', checkInId)
    .select('id, patient_id, review_status')
    .maybeSingle();

  if (updateError) {
    throw ApiError.internal('Unable to update check-in review status.');
  }

  if (!updated) {
    throw mapCheckInNotFound();
  }

  return updated as CheckInReviewStatusResult;
}
