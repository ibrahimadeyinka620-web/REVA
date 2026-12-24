import type { AppSupabaseClient } from '../config/supabase.js';
import type {
  CreateAppointmentInput,
  UpdateAppointmentStatusInput,
} from '../schemas/appointment.schemas.js';
import type {
  AppointmentStatus,
  AppointmentType,
} from '../types/database.types.js';
import type { AuthenticatedUser } from '../types/express.d.js';
import { ApiError } from '../utils/ApiError.js';
import {
  canReadPatientResource,
  hasActiveClinicianAssignment,
} from './access.service.js';

export interface AppointmentDto {
  id: string;
  patient_id: string;
  clinician_id: string;
  scheduled_at: string;
  appointment_type: AppointmentType;
  status: AppointmentStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

const APPOINTMENT_COLUMNS_FULL =
  'id, patient_id, clinician_id, scheduled_at, appointment_type, status, notes, created_at, updated_at';

// Caregivers receive scheduling metadata without private clinician notes.
const APPOINTMENT_COLUMNS_CAREGIVER =
  'id, patient_id, clinician_id, scheduled_at, appointment_type, status, created_at, updated_at';

function mapAppointmentNotFound(): ApiError {
  return ApiError.notFound('Appointment not found.', 'APPOINTMENT_NOT_FOUND');
}

export async function listPatientAppointments(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
): Promise<AppointmentDto[]> {
  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    patientId,
    'view_appointments',
  );

  if (!authorized) {
    throw ApiError.forbidden(
      'You do not have permission to view appointments for this patient.',
      'RESOURCE_ACCESS_DENIED',
    );
  }

  const selectColumns =
    authUser.role === 'caregiver'
      ? APPOINTMENT_COLUMNS_CAREGIVER
      : APPOINTMENT_COLUMNS_FULL;

  const { data, error } = await supabase
    .from('appointments')
    .select(selectColumns)
    .eq('patient_id', patientId)
    .order('scheduled_at', { ascending: true });

  if (error) {
    throw ApiError.internal('Unable to retrieve appointments.');
  }

  return (data ?? []) as unknown as AppointmentDto[];
}

export async function getAppointmentById(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  appointmentId: string,
): Promise<AppointmentDto> {
  const selectColumns =
    authUser.role === 'caregiver'
      ? APPOINTMENT_COLUMNS_CAREGIVER
      : APPOINTMENT_COLUMNS_FULL;

  const { data: appointment, error } = await supabase
    .from('appointments')
    .select(selectColumns)
    .eq('id', appointmentId)
    .maybeSingle();

  if (error) {
    throw ApiError.internal('Unable to retrieve appointment.');
  }

  // Uniform 404 avoids leaking whether unauthorized appointments exist.
  if (!appointment) {
    throw mapAppointmentNotFound();
  }

  const appointmentRow = appointment as unknown as AppointmentDto;
  const authorized = await canReadPatientResource(
    supabase,
    authUser,
    appointmentRow.patient_id,
    'view_appointments',
  );

  if (!authorized) {
    throw mapAppointmentNotFound();
  }

  return appointmentRow;
}

export async function scheduleAppointment(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  input: CreateAppointmentInput,
): Promise<AppointmentDto> {
  if (authUser.role !== 'clinician' || !authUser.clinicianId) {
    throw ApiError.forbidden(
      'Only actively assigned clinicians may schedule appointments.',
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

  const scheduledMs = Date.parse(input.scheduled_at);
  if (Number.isNaN(scheduledMs) || scheduledMs <= Date.now()) {
    throw ApiError.badRequest(
      'Appointment scheduled_at must be a valid future date and time.',
      'INVALID_APPOINTMENT_DATE',
    );
  }

  const normalizedScheduledAt = new Date(scheduledMs).toISOString();

  // Prevent accidental duplicate active appointments for the same patient, clinician, and timestamp.
  const { data: existing, error: duplicateCheckError } = await supabase
    .from('appointments')
    .select('id, status')
    .eq('patient_id', patientId)
    .eq('clinician_id', authUser.clinicianId)
    .eq('scheduled_at', normalizedScheduledAt)
    .in('status', ['scheduled', 'confirmed'])
    .maybeSingle();

  if (duplicateCheckError) {
    throw ApiError.internal('Unable to check for duplicate appointments.');
  }

  if (existing) {
    throw ApiError.conflict(
      'An active appointment is already scheduled for this patient and time.',
      'DUPLICATE_APPOINTMENT',
    );
  }

  const { data: created, error: insertError } = await supabase
    .from('appointments')
    .insert({
      patient_id: patientId,
      clinician_id: authUser.clinicianId,
      scheduled_at: normalizedScheduledAt,
      appointment_type: input.appointment_type,
      status: input.status,
      notes: input.notes ?? null,
    })
    .select(APPOINTMENT_COLUMNS_FULL)
    .single();

  if (insertError || !created) {
    throw ApiError.internal('Unable to schedule appointment.');
  }

  return created as AppointmentDto;
}

/**
 * Updates clinician-managed appointment status.
 * Patient cancellation/rescheduling is intentionally unsupported under current
 * RLS policies (appointments_update_assigned_clinician allows assigned clinicians only).
 */
export async function updateAppointmentStatus(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  appointmentId: string,
  input: UpdateAppointmentStatusInput,
): Promise<AppointmentDto> {
  if (authUser.role !== 'clinician' || !authUser.clinicianId) {
    throw ApiError.forbidden(
      'Only assigned clinicians may update appointment status.',
      'APPOINTMENT_UPDATE_FORBIDDEN',
    );
  }

  const { data: existing, error: lookupError } = await supabase
    .from('appointments')
    .select('id, patient_id')
    .eq('id', appointmentId)
    .maybeSingle();

  if (lookupError) {
    throw ApiError.internal('Unable to retrieve appointment.');
  }

  if (!existing) {
    throw mapAppointmentNotFound();
  }

  const isAssigned = await hasActiveClinicianAssignment(
    supabase,
    authUser,
    existing.patient_id,
  );

  if (!isAssigned) {
    throw mapAppointmentNotFound();
  }

  const payload: { status: AppointmentStatus; notes?: string | null } = {
    status: input.status,
  };
  if (input.notes !== undefined) {
    payload.notes = input.notes;
  }

  const { data: updated, error: updateError } = await supabase
    .from('appointments')
    .update(payload)
    .eq('id', appointmentId)
    .select(APPOINTMENT_COLUMNS_FULL)
    .maybeSingle();

  if (updateError) {
    throw ApiError.internal('Unable to update appointment status.');
  }

  if (!updated) {
    throw mapAppointmentNotFound();
  }

  return updated as AppointmentDto;
}
