import type { AppSupabaseClient } from '../config/supabase.js';
import type {
  ClinicianPlanItemUpdateInput,
  CreateRecoveryPlanInput,
  PatientPlanCompletionInput,
} from '../schemas/recoveryPlan.schemas.js';
import type {
  PlanItemCategory,
  RecoveryPlanStatus,
} from '../types/database.types.js';
import type { AuthenticatedUser } from '../types/express.d.js';
import { ApiError } from '../utils/ApiError.js';
import {
  canReadPatientResource,
  hasActiveClinicianAssignment,
  hasPatientOwnership,
} from './access.service.js';

export interface RecoveryPlanItemDto {
  id: string;
  recovery_plan_id: string;
  title: string;
  instructions: string;
  category: PlanItemCategory;
  scheduled_frequency: string;
  is_completed: boolean;
  completed_at: string | null;
  created_at: string;
}

export interface RecoveryPlanDto {
  id: string;
  patient_id: string;
  assigned_clinician_id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string | null;
  status: RecoveryPlanStatus;
  created_at: string;
  updated_at: string;
  items: RecoveryPlanItemDto[];
}

const PLAN_COLUMNS =
  'id, patient_id, assigned_clinician_id, title, description, start_date, end_date, status, created_at, updated_at';

const PLAN_ITEM_COLUMNS =
  'id, recovery_plan_id, title, instructions, category, scheduled_frequency, is_completed, completed_at, created_at';

type RawPlanRow = Omit<RecoveryPlanDto, 'items'>;

function mapNotFound(): ApiError {
  return ApiError.notFound('Recovery plan not found.', 'RECOVERY_PLAN_NOT_FOUND');
}

export async function listPatientRecoveryPlans(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
): Promise<RecoveryPlanDto[]> {
  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    patientId,
    'view_recovery_plan',
  );

  if (!authorized) {
    throw ApiError.forbidden(
      'You do not have permission to view recovery plans for this patient.',
      'RESOURCE_ACCESS_DENIED',
    );
  }

  const { data: plans, error: plansError } = await supabase
    .from('recovery_plans')
    .select(PLAN_COLUMNS)
    .eq('patient_id', patientId)
    .order('created_at', { ascending: false });

  if (plansError) {
    throw ApiError.internal('Unable to retrieve recovery plans.');
  }

  const planRows = (plans ?? []) as RawPlanRow[];
  if (planRows.length === 0) {
    return [];
  }

  const planIds = planRows.map((plan) => plan.id);
  const { data: items, error: itemsError } = await supabase
    .from('recovery_plan_items')
    .select(PLAN_ITEM_COLUMNS)
    .in('recovery_plan_id', planIds)
    .order('created_at', { ascending: true });

  if (itemsError) {
    throw ApiError.internal('Unable to retrieve recovery plan items.');
  }

  const itemsByPlan = new Map<string, RecoveryPlanItemDto[]>();
  for (const item of (items ?? []) as RecoveryPlanItemDto[]) {
    const bucket = itemsByPlan.get(item.recovery_plan_id);
    if (bucket) {
      bucket.push(item);
    } else {
      itemsByPlan.set(item.recovery_plan_id, [item]);
    }
  }

  return planRows.map((plan) => ({
    ...plan,
    items: itemsByPlan.get(plan.id) ?? [],
  }));
}

export async function getRecoveryPlanById(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  planId: string,
): Promise<RecoveryPlanDto> {
  const { data: plan, error: planError } = await supabase
    .from('recovery_plans')
    .select(PLAN_COLUMNS)
    .eq('id', planId)
    .maybeSingle();

  if (planError) {
    throw ApiError.internal('Unable to retrieve recovery plan.');
  }

  // Return uniform 404 when missing OR unauthorized so record existence is not leaked.
  if (!plan) {
    throw mapNotFound();
  }

  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    plan.patient_id,
    'view_recovery_plan',
  );

  if (!authorized) {
    throw mapNotFound();
  }

  const { data: items, error: itemsError } = await supabase
    .from('recovery_plan_items')
    .select(PLAN_ITEM_COLUMNS)
    .eq('recovery_plan_id', plan.id)
    .order('created_at', { ascending: true });

  if (itemsError) {
    throw ApiError.internal('Unable to retrieve recovery plan items.');
  }

  return {
    ...(plan as RawPlanRow),
    items: (items ?? []) as RecoveryPlanItemDto[],
  };
}

export async function createRecoveryPlan(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  input: CreateRecoveryPlanInput,
): Promise<RecoveryPlanDto> {
  if (authUser.role !== 'clinician' || !authUser.clinicianId) {
    throw ApiError.forbidden(
      'Only assigned clinicians may create recovery plans.',
      'INSUFFICIENT_ROLE',
    );
  }

  // Verify active clinician assignment BEFORE inserting; never trust client-supplied patient_id.
  const isAssigned = await hasActiveClinicianAssignment(
    supabase,
    authUser,
    input.patient_id,
  );

  if (!isAssigned) {
    throw ApiError.forbidden(
      'You are not actively assigned to this patient.',
      'CLINICIAN_NOT_ASSIGNED',
    );
  }

  const { data: createdPlan, error: planError } = await supabase
    .from('recovery_plans')
    .insert({
      patient_id: input.patient_id,
      assigned_clinician_id: authUser.clinicianId,
      title: input.title,
      description: input.description,
      start_date: input.start_date,
      end_date: input.end_date ?? null,
      status: input.status,
    })
    .select(PLAN_COLUMNS)
    .single();

  if (planError || !createdPlan) {
    throw ApiError.internal('Unable to create recovery plan.');
  }

  let createdItems: RecoveryPlanItemDto[] = [];

  if (input.items && input.items.length > 0) {
    const itemPayloads = input.items.map((item) => ({
      recovery_plan_id: createdPlan.id,
      title: item.title,
      instructions: item.instructions,
      category: item.category,
      scheduled_frequency: item.scheduled_frequency,
      is_completed: false,
      completed_at: null,
    }));

    const { data: insertedItems, error: itemsError } = await supabase
      .from('recovery_plan_items')
      .insert(itemPayloads)
      .select(PLAN_ITEM_COLUMNS);

    if (itemsError) {
      // Best-effort cleanup so a partial plan is not left behind if permitted.
      try {
        await supabase.from('recovery_plans').delete().eq('id', createdPlan.id);
      } catch {
        // Ignore cleanup failure; return safe error response.
      }
      throw ApiError.internal('Unable to create recovery plan items.');
    }

    createdItems = (insertedItems ?? []) as RecoveryPlanItemDto[];
  }

  return {
    ...(createdPlan as RawPlanRow),
    items: createdItems,
  };
}

export async function updateRecoveryPlanItemCompletion(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  planId: string,
  itemId: string,
  update: PatientPlanCompletionInput | ClinicianPlanItemUpdateInput,
): Promise<RecoveryPlanItemDto> {
  if (authUser.role === 'caregiver') {
    throw ApiError.forbidden(
      'Caregivers have read-only access to recovery plans and cannot update items.',
      'CAREGIVER_READ_ONLY',
    );
  }

  const { data: plan, error: planError } = await supabase
    .from('recovery_plans')
    .select('id, patient_id')
    .eq('id', planId)
    .maybeSingle();

  if (planError) {
    throw ApiError.internal('Unable to verify recovery plan access.');
  }

  if (!plan) {
    throw mapNotFound();
  }

  const authorized =
    authUser.role === 'patient'
      ? await hasPatientOwnership(supabase, authUser, plan.patient_id)
      : await hasActiveClinicianAssignment(supabase, authUser, plan.patient_id);

  if (!authorized) {
    throw mapNotFound();
  }

  // Explicitly construct allowlisted update payload to prevent mass assignment
  // and preserve DB immutability rules on clinical instructions.
  const payload: {
    is_completed?: boolean;
    completed_at?: string | null;
    title?: string;
    instructions?: string;
    category?: PlanItemCategory;
    scheduled_frequency?: string;
  } = {};

  if (update.is_completed !== undefined) {
    payload.is_completed = update.is_completed;
    payload.completed_at = update.is_completed ? new Date().toISOString() : null;
  }

  if (authUser.role === 'clinician') {
    const clinicianUpdate = update as ClinicianPlanItemUpdateInput;
    if (clinicianUpdate.title !== undefined) {
      payload.title = clinicianUpdate.title;
    }
    if (clinicianUpdate.instructions !== undefined) {
      payload.instructions = clinicianUpdate.instructions;
    }
    if (clinicianUpdate.category !== undefined) {
      payload.category = clinicianUpdate.category;
    }
    if (clinicianUpdate.scheduled_frequency !== undefined) {
      payload.scheduled_frequency = clinicianUpdate.scheduled_frequency;
    }
  }

  const { data: updatedItem, error: updateError } = await supabase
    .from('recovery_plan_items')
    .update(payload)
    .eq('id', itemId)
    .eq('recovery_plan_id', planId)
    .select(PLAN_ITEM_COLUMNS)
    .maybeSingle();

  if (updateError) {
    throw ApiError.internal('Unable to update recovery plan item.');
  }

  if (!updatedItem) {
    throw ApiError.notFound('Recovery plan item not found.', 'RECOVERY_PLAN_ITEM_NOT_FOUND');
  }

  return updatedItem as RecoveryPlanItemDto;
}
