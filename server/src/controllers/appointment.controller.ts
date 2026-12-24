import type { NextFunction, Request, Response } from 'express';
import {
  appointmentIdParamSchema,
  createAppointmentSchema,
  updateAppointmentStatusSchema,
} from '../schemas/appointment.schemas.js';
import { patientIdParamSchema } from '../schemas/checkIn.schemas.js';
import {
  getAppointmentById,
  listPatientAppointments,
  scheduleAppointment,
  updateAppointmentStatus,
} from '../services/appointment.service.js';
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
    const appointments = await listPatientAppointments(supabase, authUser, patientId);
    sendSuccess(res, 200, { appointments }, 'Appointments retrieved.');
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
    const { appointmentId } = appointmentIdParamSchema.parse(req.params);
    const appointment = await getAppointmentById(supabase, authUser, appointmentId);
    sendSuccess(res, 200, { appointment }, 'Appointment retrieved.');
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

    const input = createAppointmentSchema.parse(req.body);
    const appointment = await scheduleAppointment(supabase, authUser, patientId, input);
    sendSuccess(res, 201, { appointment }, 'Appointment scheduled.');
  } catch (error) {
    next(error);
  }
}

export async function updateStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { authUser, supabase } = assertRequestAuth(req);
    const { appointmentId } = appointmentIdParamSchema.parse(req.params);
    const input = updateAppointmentStatusSchema.parse(req.body);
    const appointment = await updateAppointmentStatus(
      supabase,
      authUser,
      appointmentId,
      input,
    );
    sendSuccess(res, 200, { appointment }, 'Appointment status updated.');
  } catch (error) {
    next(error);
  }
}
