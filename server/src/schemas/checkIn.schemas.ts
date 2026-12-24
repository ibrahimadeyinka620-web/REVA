import { z } from 'zod';
import { uuidSchema } from './auth.schemas.js';

export const mobilityStatusSchema = z.enum([
  'independent',
  'using_aid',
  'limited_movement',
  'mostly_resting',
]);

export const overallFeelingSchema = z.enum([
  'better',
  'same',
  'tired_or_sore',
  'struggling',
]);

export const createCheckInSchema = z
  .object({
    pain_score: z
      .number({ message: 'pain_score must be an integer from 0 to 10.' })
      .int('pain_score must be an integer from 0 to 10.')
      .min(0, 'pain_score must be between 0 and 10.')
      .max(10, 'pain_score must be between 0 and 10.'),
    mobility_status: mobilityStatusSchema,
    wound_observations: z
      .array(
        z
          .string()
          .trim()
          .min(1, 'Wound observation entries cannot be empty.')
          .max(120, 'Each wound observation must be 120 characters or fewer.'),
      )
      .max(10, 'A maximum of 10 wound observations is allowed.')
      .default([]),
    overall_feeling: overallFeelingSchema,
    patient_note: z
      .string()
      .trim()
      .max(1000, 'patient_note must be 1000 characters or fewer.')
      .nullable()
      .optional(),
    recovery_plan_id: uuidSchema.nullable().optional(),
  })
  .strict();

export type CreateCheckInInput = z.infer<typeof createCheckInSchema>;

export const checkInPaginationSchema = z
  .object({
    page: z.coerce
      .number()
      .int('page must be an integer.')
      .min(1, 'page must be at least 1.')
      .default(1),
    limit: z.coerce
      .number()
      .int('limit must be an integer.')
      .min(1, 'limit must be at least 1.')
      .max(50, 'limit cannot exceed 50.')
      .default(20),
  })
  .strict();

export type CheckInPaginationQuery = z.infer<typeof checkInPaginationSchema>;

export const patientIdParamSchema = z.object({
  patientId: uuidSchema,
});

export const checkInIdParamSchema = z.object({
  checkInId: uuidSchema,
});
