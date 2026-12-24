import type { AppSupabaseClient } from '../config/supabase.js';
import type {
  CreateMessageInput,
  MessageListQuery,
} from '../schemas/message.schemas.js';
import type { AuthenticatedUser } from '../types/express.d.js';
import { ApiError } from '../utils/ApiError.js';
import {
  hasActiveClinicianAssignment,
  hasPatientOwnership,
} from './access.service.js';

export interface PatientClinicianMessageDto {
  id: string;
  patient_id: string;
  clinician_id: string;
  sender_profile_id: string;
  message_content: string;
  sent_at: string;
  read_at: string | null;
}

export interface PaginatedMessagesResult {
  items: PatientClinicianMessageDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

const MESSAGE_COLUMNS =
  'id, patient_id, clinician_id, sender_profile_id, message_content, sent_at, read_at';

function mapMessageNotFound(): ApiError {
  return ApiError.notFound('Message not found.', 'MESSAGE_NOT_FOUND');
}

function rejectCaregiverMessaging(): never {
  throw ApiError.forbidden(
    'Caregivers do not have access to direct patient-clinician messaging.',
    'CAREGIVER_MESSAGING_FORBIDDEN',
  );
}

async function isPatientAssignedToClinician(
  supabase: AppSupabaseClient,
  patientId: string,
  clinicianId: string,
): Promise<boolean> {
  const { data: assignment, error } = await supabase
    .from('care_team_assignments')
    .select('id, status, ended_at')
    .eq('patient_id', patientId)
    .eq('clinician_id', clinicianId)
    .eq('status', 'active')
    .is('ended_at', null)
    .maybeSingle();

  if (error) {
    throw ApiError.internal('Unable to verify care team assignment.');
  }

  return Boolean(assignment);
}

/**
 * Asynchronous REST messaging between an owning patient and an actively assigned clinician.
 * NOT a real-time WebSocket stream, chatbot, or emergency communication service.
 */
export async function listPatientMessages(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  query: MessageListQuery,
): Promise<PaginatedMessagesResult> {
  if (authUser.role === 'caregiver') {
    rejectCaregiverMessaging();
  }

  let scopedClinicianId: string | undefined;

  if (authUser.role === 'patient') {
    const owns = await hasPatientOwnership(supabase, authUser, patientId);
    if (!owns) {
      throw ApiError.forbidden(
        'You do not have permission to view messages for this patient.',
        'RESOURCE_ACCESS_DENIED',
      );
    }

    if (query.clinician_id) {
      const assigned = await isPatientAssignedToClinician(
        supabase,
        patientId,
        query.clinician_id,
      );
      if (!assigned) {
        throw ApiError.forbidden(
          'You may only view messages with an actively assigned clinician.',
          'CLINICIAN_NOT_ASSIGNED',
        );
      }
      scopedClinicianId = query.clinician_id;
    }
  } else if (authUser.role === 'clinician' && authUser.clinicianId) {
    const assigned = await hasActiveClinicianAssignment(
      supabase,
      authUser,
      patientId,
    );
    if (!assigned) {
      throw ApiError.forbidden(
        'You are not actively assigned to this patient.',
        'CLINICIAN_NOT_ASSIGNED',
      );
    }
    // Clinicians may only read messages in their own thread with the patient.
    scopedClinicianId = authUser.clinicianId;
  } else {
    throw ApiError.forbidden(
      'You do not have permission to view messages.',
      'RESOURCE_ACCESS_DENIED',
    );
  }

  const offset = (query.page - 1) * query.limit;
  const end = offset + query.limit - 1;

  let builder = supabase
    .from('patient_clinician_messages')
    .select(MESSAGE_COLUMNS, { count: 'exact' })
    .eq('patient_id', patientId);

  if (scopedClinicianId) {
    builder = builder.eq('clinician_id', scopedClinicianId);
  }

  const { data, error, count } = await builder
    .order('sent_at', { ascending: false })
    .range(offset, end);

  if (error) {
    throw ApiError.internal('Unable to retrieve messages.');
  }

  const items = (data ?? []) as PatientClinicianMessageDto[];
  const total = count ?? items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1,
    },
  };
}

export async function sendPatientClinicianMessage(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  patientId: string,
  input: CreateMessageInput,
): Promise<PatientClinicianMessageDto> {
  if (authUser.role === 'caregiver') {
    rejectCaregiverMessaging();
  }

  let targetClinicianId: string;

  if (authUser.role === 'patient') {
    const owns = await hasPatientOwnership(supabase, authUser, patientId);
    if (!owns) {
      throw ApiError.forbidden(
        'You cannot send messages for another patient.',
        'PATIENT_ACCESS_DENIED',
      );
    }

    if (!input.clinician_id) {
      throw ApiError.badRequest(
        'clinician_id is required when a patient sends a message.',
        'CLINICIAN_ID_REQUIRED',
      );
    }

    const assigned = await isPatientAssignedToClinician(
      supabase,
      patientId,
      input.clinician_id,
    );
    if (!assigned) {
      throw ApiError.forbidden(
        'You may only message a clinician who is actively assigned to your care.',
        'CLINICIAN_NOT_ASSIGNED',
      );
    }

    targetClinicianId = input.clinician_id;
  } else if (authUser.role === 'clinician' && authUser.clinicianId) {
    const assigned = await hasActiveClinicianAssignment(
      supabase,
      authUser,
      patientId,
    );
    if (!assigned) {
      throw ApiError.forbidden(
        'You are not actively assigned to this patient.',
        'CLINICIAN_NOT_ASSIGNED',
      );
    }

    // Derive clinician_id strictly from authenticated clinician record.
    targetClinicianId = authUser.clinicianId;
  } else {
    throw ApiError.forbidden(
      'You do not have permission to send messages.',
      'RESOURCE_ACCESS_DENIED',
    );
  }

  const { data: created, error: insertError } = await supabase
    .from('patient_clinician_messages')
    .insert({
      patient_id: patientId,
      clinician_id: targetClinicianId,
      sender_profile_id: authUser.id,
      message_content: input.message_content,
    })
    .select(MESSAGE_COLUMNS)
    .single();

  if (insertError || !created) {
    throw ApiError.internal('Unable to send message.');
  }

  return created as PatientClinicianMessageDto;
}

export async function markMessageAsRead(
  supabase: AppSupabaseClient,
  authUser: AuthenticatedUser,
  messageId: string,
): Promise<PatientClinicianMessageDto> {
  if (authUser.role === 'caregiver') {
    rejectCaregiverMessaging();
  }

  const { data: existing, error: lookupError } = await supabase
    .from('patient_clinician_messages')
    .select(MESSAGE_COLUMNS)
    .eq('id', messageId)
    .maybeSingle();

  if (lookupError) {
    throw ApiError.internal('Unable to retrieve message.');
  }

  // Uniform 404 prevents leaking message existence or letting senders mark their own messages read.
  if (!existing || existing.sender_profile_id === authUser.id) {
    throw mapMessageNotFound();
  }

  const isAuthorizedRecipient =
    authUser.role === 'patient'
      ? (await hasPatientOwnership(supabase, authUser, existing.patient_id)) &&
        (await isPatientAssignedToClinician(
          supabase,
          existing.patient_id,
          existing.clinician_id,
        ))
      : authUser.role === 'clinician' &&
        authUser.clinicianId === existing.clinician_id &&
        (await hasActiveClinicianAssignment(
          supabase,
          authUser,
          existing.patient_id,
        ));

  if (!isAuthorizedRecipient) {
    throw mapMessageNotFound();
  }

  // Idempotent: preserve original read timestamp if already marked read.
  if (existing.read_at) {
    return existing as PatientClinicianMessageDto;
  }

  const sentMs = Date.parse(existing.sent_at);
  const nowMs = Date.now();
  const readAtIso = new Date(Number.isNaN(sentMs) ? nowMs : Math.max(sentMs, nowMs)).toISOString();

  const { data: updated, error: updateError } = await supabase
    .from('patient_clinician_messages')
    .update({ read_at: readAtIso })
    .eq('id', messageId)
    .select(MESSAGE_COLUMNS)
    .maybeSingle();

  if (updateError) {
    throw ApiError.internal('Unable to mark message as read.');
  }

  if (!updated) {
    throw mapMessageNotFound();
  }

  return updated as PatientClinicianMessageDto;
}
