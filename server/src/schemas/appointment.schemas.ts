import { z } from 'zod';
import { uuidSchema } from './auth.schemas.js';

export const appointmentTypeSchema = z.enum(['in_person', 'video', 'phone']);

export const appointmentStatusSchema = z.enum([
  'scheduled',
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
]);

export const createAppointmentSchema = z
  .object({
    scheduled_at: z
      .string()
      .trim()
      .datetime({
        offset: true,
        message: 'scheduled_at must be a valid ISO 8601 timestamp with timezone.',
      })
      .refine(
        (value) => !Number.isNaN(Date.parse(value)),
        'scheduled_at must be a valid date and time.',
      ),
    appointment_type: appointmentTypeSchema,
    status: z.enum(['scheduled', 'confirmed']).default('scheduled'),
    notes: z
      .string()
      .trim()
      .max(1000, 'notes must be 1000 characters or fewer.')
      .nullable()
      .optional(),
  })
  .strict();

export type CreateAppointmentInput = z.infer<typeof createAppointmentSchema>;

export const updateAppointmentStatusSchema = z
  .object({
    status: appointmentStatusSchema,
    notes: z
      .string()
      .trim()
      .max(1000, 'notes must be 1000 characters or fewer.')
      .nullable()
      .optional(),
  })
  .strict();

export type UpdateAppointmentStatusInput = z.infer<typeof updateAppointmentStatusSchema>;

export const appointmentIdParamSchema = z.object({
  appointmentId: uuidSchema,
});
