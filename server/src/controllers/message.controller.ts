import type { NextFunction, Request, Response } from 'express';
import { patientIdParamSchema } from '../schemas/checkIn.schemas.js';
import {
  createMessageSchema,
  messageIdParamSchema,
  messageListQuerySchema,
} from '../schemas/message.schemas.js';
import {
  listPatientMessages,
  markMessageAsRead,
  sendPatientClinicianMessage,
} from '../services/message.service.js';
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
    const query = messageListQuerySchema.parse(req.query);
    const result = await listPatientMessages(supabase, authUser, patientId, query);
    sendSuccess(
      res,
      200,
      { messages: result.items },
      'Messages retrieved.',
      { pagination: result.pagination },
    );
  } catch (error) {
    next(error);
  }
}

export async function sendForPatient(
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
      if ('sender_profile_id' in rawBody) {
        throw ApiError.forbidden(
          'sender_profile_id is derived from your authenticated account and cannot be supplied.',
          'SENDER_ID_SPOOFED',
        );
      }
      if (authUser.role === 'clinician' && 'clinician_id' in rawBody) {
        throw ApiError.forbidden(
          'clinician_id is derived from your authenticated clinician account and cannot be supplied.',
          'CLINICIAN_ID_SPOOFED',
        );
      }
    }

    const input = createMessageSchema.parse(req.body);
    const message = await sendPatientClinicianMessage(
      supabase,
      authUser,
      patientId,
      input,
    );
    sendSuccess(res, 201, { message }, 'Message sent.');
  } catch (error) {
    next(error);
  }
}

export async function markRead(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { messageId } = messageIdParamSchema.parse(req.params);
    const message = await markMessageAsRead(supabase, authUser, messageId);
    sendSuccess(res, 200, { message }, 'Message marked as read.');
  } catch (error) {
    next(error);
  }
}
