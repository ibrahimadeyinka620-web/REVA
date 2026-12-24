import type { AppSupabaseClient } from '../config/supabase.js';
import type {
  CreateMedicationLogInput,
  CreateMedicationPlanInput,
  MedicationLogPaginationQuery,
} from '../schemas/medication.schemas.js';
import type {
  AdherenceStatus,
  MedicationPlanStatus,
} from '../types/database.types.js';
import type { AuthenticatedUser } from '../types/express.d.js';
import { ApiError } from '../utils/ApiError.js';
import {
  canReadPatientResource,
  hasActiveClinicianAssignment,
  hasPatientOwnership,
} from './access.service.js';

export interface MedicationPlanDto {
  id: string;
  patient_id: string;
  recovery_plan_id: string;
  medication_name: string;
  dosage_instructions: string;
  frequency: string;
  start_date: string;
  end_date: string | null;
  prescribing_clinician_id: string;
  status: MedicationPlanStatus;
  created_at: string;
  updated_at: string;
}

export interface MedicationLogDto {
  id: string;
  patient_id: string;
  medication_plan_id: string;
  adherence_status: AdherenceStatus;
  recorded_at: string;
  note?: string | null;
}

export interface PaginatedMedicationLogsResult {
  items: MedicationLogDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

const MEDICATION_PLAN_COLUMNS =
  'id, patient_id, recovery_plan_id, medication_name, dosage_instructions, frequency, start_date, end_date, prescribing_clinician_id, status, created_at, updated_at';

const MEDICATION_LOG_COLUMNS_FULL =
  'id, patient_id, medication_plan_id, adherence_status, recorded_at, note';

// Caregivers receive structured adherence status without free-text private patient notes.
const MEDICATION_LOG_COLUMNS_CAREGIVER =
  'id, patient_id, medication_plan_id, adherence_status, recorded_at';

function mapPlanNotFound(): ApiError {
  return ApiError.notFound('Medication plan not found.', 'MEDICATION_PLAN_NOT_FOUND');
}

export async function listPatientMedicationPlans(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
): Promise<MedicationPlanDto[]> {
  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    patientId,
    'view_medications',
  );

  if (!authorized) {
    throw ApiError.forbidden(
      'You do not have permission to view medication plans for this patient.',
      'RESOURCE_ACCESS_DENIED',
    );
  }

  const { data, error } = await supabase
    .from('medication_plans')
    .select(MEDICATION_PLAN_COLUMNS)
    .eq('patient_id', patientId)
    .order('created_at', { ascending: false });

  if (error) {
    throw ApiError.internal('Unable to retrieve medication plans.');
  }

  return (data ?? []) as MedicationPlanDto[];
}

export async function getMedicationPlanById(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  medicationPlanId: string,
): Promise<MedicationPlanDto> {
  const { data: plan, error } = await supabase
    .from('medication_plans')
    .select(MEDICATION_PLAN_COLUMNS)
    .eq('id', medicationPlanId)
    .maybeSingle();

  if (error) {
    throw ApiError.internal('Unable to retrieve medication plan.');
  }

  // Uniform 404 prevents probing whether unauthorized medication plans exist.
  if (!plan) {
    throw mapPlanNotFound();
  }

  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    plan.patient_id,
    'view_medications',
  );

  if (!authorized) {
    throw mapPlanNotFound();
  }

  return plan as MedicationPlanDto;
}

export async function createMedicationPlan(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  input: CreateMedicationPlanInput,
): Promise<MedicationPlanDto> {
  if (authUser.role !== 'clinician' || !authUser.clinicianId) {
    throw ApiError.forbidden(
      'Only actively assigned clinicians may create medication plans.',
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

  // Verify the linked recovery plan exists and belongs to the same patient.
  const { data: recoveryPlan, error: recoveryPlanError } = await supabase
    .from('recovery_plans')
    .select('id, patient_id')
    .eq('id', input.recovery_plan_id)
    .eq('patient_id', patientId)
    .maybeSingle();

  if (recoveryPlanError) {
    throw ApiError.internal('Unable to validate recovery plan reference.');
  }

  if (!recoveryPlan) {
    throw ApiError.badRequest(
      'Referenced recovery plan is invalid for this patient.',
      'INVALID_RECOVERY_PLAN',
    );
  }

  const { data: created, error: insertError } = await supabase
    .from('medication_plans')
    .insert({
      patient_id: patientId,
      recovery_plan_id: input.recovery_plan_id,
      medication_name: input.medication_name,
      dosage_instructions: input.dosage_instructions,
      frequency: input.frequency,
      start_date: input.start_date,
      end_date: input.end_date ?? null,
      prescribing_clinician_id: authUser.clinicianId,
      status: input.status,
    })
    .select(MEDICATION_PLAN_COLUMNS)
    .single();

  if (insertError || !created) {
    throw ApiError.internal('Unable to create medication plan.');
  }

  return created as MedicationPlanDto;
}

export async function recordMedicationLog(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  input: CreateMedicationLogInput,
): Promise<MedicationLogDto> {
  if (authUser.role !== 'patient') {
    throw ApiError.forbidden(
      'Only the authenticated patient may record medication adherence.',
      'PATIENT_ACCESS_DENIED',
    );
  }

  const ownsPatient = await hasPatientOwnership(supabase, authUser, patientId);
  if (!ownsPatient) {
    throw ApiError.forbidden(
      'You cannot record medication adherence for another patient.',
      'PATIENT_ACCESS_DENIED',
    );
  }

  // Validate that the referenced medication plan belongs to this patient.
  const { data: medicationPlan, error: planError } = await supabase
    .from('medication_plans')
    .select('id, patient_id')
    .eq('id', input.medication_plan_id)
    .eq('patient_id', patientId)
    .maybeSingle();

  if (planError) {
    throw ApiError.internal('Unable to validate medication plan reference.');
  }

  if (!medicationPlan) {
    throw ApiError.badRequest(
      'Referenced medication plan is invalid for this patient.',
      'INVALID_MEDICATION_PLAN',
    );
  }

  // Adherence log only — never alters prescribed dosage or medication plans,
  // and never interprets missed doses as a diagnosis or dosing instruction.
  const insertPayload: {
    patient_id: string;
    medication_plan_id: string;
    adherence_status: AdherenceStatus;
    recorded_at?: string;
    note: string | null;
  } = {
    patient_id: patientId,
    medication_plan_id: input.medication_plan_id,
    adherence_status: input.adherence_status,
    note: input.note ?? null,
  };

  if (input.recorded_at !== undefined) {
    insertPayload.recorded_at = input.recorded_at;
  }

  const { data: created, error: insertError } = await supabase
    .from('medication_logs')
    .insert(insertPayload)
    .select(MEDICATION_LOG_COLUMNS_FULL)
    .single();

  if (insertError || !created) {
    throw ApiError.internal('Unable to record medication adherence log.');
  }

  return created as MedicationLogDto;
}

export async function listPatientMedicationLogs(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  pagination: MedicationLogPaginationQuery,
): Promise<PaginatedMedicationLogsResult> {
  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    patientId,
    'view_medications',
  );

  if (!authorized) {
    throw ApiError.forbidden(
      'You do not have permission to view medication logs for this patient.',
      'RESOURCE_ACCESS_DENIED',
    );
  }

  const includeNote = authUser.role !== 'caregiver';
  const selectColumns = includeNote
    ? MEDICATION_LOG_COLUMNS_FULL
    : MEDICATION_LOG_COLUMNS_CAREGIVER;

  const offset = (pagination.page - 1) * pagination.limit;
  const end = offset + pagination.limit - 1;

  const { data: rows, error, count } = await supabase
    .from('medication_logs')
    .select(selectColumns, { count: 'exact' })
    .eq('patient_id', patientId)
    .order('recorded_at', { ascending: false })
    .range(offset, end);

  if (error) {
    throw ApiError.internal('Unable to retrieve medication adherence logs.');
  }

  const logRows = (rows ?? []) as unknown as MedicationLogDto[];
  const total = count ?? logRows.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pagination.limit);

  return {
    items: logRows,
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
