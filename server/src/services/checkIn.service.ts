import type { AppSupabaseClient } from '../config/supabase.js';
import type {
  CheckInPaginationQuery,
  CreateCheckInInput,
} from '../schemas/checkIn.schemas.js';
import type {
  CheckinReviewStatus,
  MobilityStatus,
  OverallFeeling,
} from '../types/database.types.js';
import type { AuthenticatedUser } from '../types/express.d.js';
import { ApiError } from '../utils/ApiError.js';
import {
  deriveInitialCheckInReviewStatus,
  evaluateCheckInReviewFlag,
  type CheckInReviewFlag,
} from '../utils/reviewFlags.js';
import {
  canReadPatientResource,
  hasPatientOwnership,
} from './access.service.js';

export interface DailyCheckInDto {
  id: string;
  patient_id: string;
  recovery_plan_id: string | null;
  pain_score: number;
  mobility_status: MobilityStatus;
  wound_observations: string[];
  overall_feeling: OverallFeeling;
  patient_note?: string | null;
  submitted_at: string;
  review_status: CheckinReviewStatus;
  reviewFlag: CheckInReviewFlag;
}

export interface PaginatedCheckInsResult {
  items: DailyCheckInDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

interface RawCheckInRow {
  id: string;
  patient_id: string;
  recovery_plan_id: string | null;
  pain_score: number;
  mobility_status: MobilityStatus;
  wound_observations: string[];
  overall_feeling: OverallFeeling;
  patient_note?: string | null;
  submitted_at: string;
  review_status: CheckinReviewStatus;
}

const CHECKIN_COLUMNS_FULL =
  'id, patient_id, recovery_plan_id, pain_score, mobility_status, wound_observations, overall_feeling, patient_note, submitted_at, review_status';

// Caregivers receive structured recovery status without private free-text patient notes.
const CHECKIN_COLUMNS_CAREGIVER =
  'id, patient_id, recovery_plan_id, pain_score, mobility_status, wound_observations, overall_feeling, submitted_at, review_status';

function mapCheckInNotFound(): ApiError {
  return ApiError.notFound('Daily check-in not found.', 'CHECK_IN_NOT_FOUND');
}

function toCheckInDto(row: RawCheckInRow, includePatientNote: boolean): DailyCheckInDto {
  const reviewFlag = evaluateCheckInReviewFlag({
    painScore: row.pain_score,
    woundObservations: row.wound_observations ?? [],
    overallFeeling: row.overall_feeling,
  });

  return {
    id: row.id,
    patient_id: row.patient_id,
    recovery_plan_id: row.recovery_plan_id,
    pain_score: row.pain_score,
    mobility_status: row.mobility_status,
    wound_observations: row.wound_observations ?? [],
    overall_feeling: row.overall_feeling,
    ...(includePatientNote ? { patient_note: row.patient_note ?? null } : {}),
    submitted_at: row.submitted_at,
    review_status: row.review_status,
    reviewFlag,
  };
}

export async function submitDailyCheckIn(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  input: CreateCheckInInput,
): Promise<DailyCheckInDto> {
  if (authUser.role !== 'patient') {
    throw ApiError.forbidden(
      'Only the authenticated patient may submit a daily check-in.',
      'PATIENT_ACCESS_DENIED',
    );
  }

  const ownsPatient = await hasPatientOwnership(supabase, authUser, patientId);
  if (!ownsPatient) {
    throw ApiError.forbidden(
      'You cannot submit a check-in for another patient.',
      'PATIENT_ACCESS_DENIED',
    );
  }

  // Ensure any referenced recovery plan actually belongs to this patient.
  if (input.recovery_plan_id) {
    const { data: plan, error: planError } = await supabase
      .from('recovery_plans')
      .select('id, patient_id')
      .eq('id', input.recovery_plan_id)
      .eq('patient_id', patientId)
      .maybeSingle();

    if (planError) {
      throw ApiError.internal('Unable to validate recovery plan reference.');
    }

    if (!plan) {
      throw ApiError.badRequest(
        'Referenced recovery plan is invalid for this patient.',
        'INVALID_RECOVERY_PLAN',
      );
    }
  }

  // Compute deterministic administrative triage flag strictly server-side.
  const reviewFlag = evaluateCheckInReviewFlag({
    painScore: input.pain_score,
    woundObservations: input.wound_observations,
    overallFeeling: input.overall_feeling,
  });

  // Never allow client to set review_status or patient_id.
  const initialReviewStatus = deriveInitialCheckInReviewStatus(reviewFlag);

  const { data: inserted, error: insertError } = await supabase
    .from('daily_checkins')
    .insert({
      patient_id: patientId,
      recovery_plan_id: input.recovery_plan_id ?? null,
      pain_score: input.pain_score,
      mobility_status: input.mobility_status,
      wound_observations: input.wound_observations,
      overall_feeling: input.overall_feeling,
      patient_note: input.patient_note ?? null,
      review_status: initialReviewStatus,
    })
    .select(CHECKIN_COLUMNS_FULL)
    .single();

  if (insertError || !inserted) {
    throw ApiError.internal('Unable to submit daily check-in.');
  }

  return toCheckInDto(inserted as RawCheckInRow, true);
}

export async function listPatientCheckIns(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  pagination: CheckInPaginationQuery,
): Promise<PaginatedCheckInsResult> {
  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    patientId,
    'view_checkins',
  );

  if (!authorized) {
    throw ApiError.forbidden(
      'You do not have permission to view check-ins for this patient.',
      'RESOURCE_ACCESS_DENIED',
    );
  }

  const includePatientNote = authUser.role !== 'caregiver';
  const selectColumns = includePatientNote
    ? CHECKIN_COLUMNS_FULL
    : CHECKIN_COLUMNS_CAREGIVER;

  const offset = (pagination.page - 1) * pagination.limit;
  const end = offset + pagination.limit - 1;

  const { data: rows, error, count } = await supabase
    .from('daily_checkins')
    .select(selectColumns, { count: 'exact' })
    .eq('patient_id', patientId)
    .order('submitted_at', { ascending: false })
    .range(offset, end);

  if (error) {
    throw ApiError.internal('Unable to retrieve daily check-ins.');
  }

  const checkInRows = (rows ?? []) as unknown as RawCheckInRow[];
  const total = count ?? checkInRows.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pagination.limit);

  return {
    items: checkInRows.map((row) => toCheckInDto(row, includePatientNote)),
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

export async function getCheckInById(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  checkInId: string,
): Promise<DailyCheckInDto> {
  const includePatientNote = authUser.role !== 'caregiver';
  const selectColumns = includePatientNote
    ? CHECKIN_COLUMNS_FULL
    : CHECKIN_COLUMNS_CAREGIVER;

  const { data: row, error } = await supabase
    .from('daily_checkins')
    .select(selectColumns)
    .eq('id', checkInId)
    .maybeSingle();

  if (error) {
    throw ApiError.internal('Unable to retrieve daily check-in.');
  }

  // Uniform 404 prevents leaking existence of unauthorized records.
  if (!row) {
    throw mapCheckInNotFound();
  }

  const checkInRow = row as unknown as RawCheckInRow;
  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    checkInRow.patient_id,
    'view_checkins',
  );

  if (!authorized) {
    throw mapCheckInNotFound();
  }

  return toCheckInDto(checkInRow, includePatientNote);
}
