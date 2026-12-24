import { z } from 'zod';
import { uuidSchema } from './auth.schemas.js';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoCalendarDate(value: string): boolean {
  if (!isoDateRegex.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  return parsed.toISOString().slice(0, 10) === value;
}

const isoDateSchema = z
  .string()
  .trim()
  .refine(isValidIsoCalendarDate, 'Date must be a valid YYYY-MM-DD calendar date.');

export const medicationPlanStatusSchema = z.enum([
  'active',
  'paused',
  'completed',
  'discontinued',
]);

export const adherenceStatusSchema = z.enum([
  'taken',
  'skipped',
  'delayed',
  'not_recorded',
]);

export const createMedicationPlanSchema = z
  .object({
    recovery_plan_id: uuidSchema,
    medication_name: z
      .string()
      .trim()
      .min(1, 'medication_name is required.')
      .max(180, 'medication_name must be 180 characters or fewer.'),
    dosage_instructions: z
      .string()
      .trim()
      .min(1, 'dosage_instructions is required.')
      .max(500, 'dosage_instructions must be 500 characters or fewer.'),
    frequency: z
      .string()
      .trim()
      .min(1, 'frequency is required.')
      .max(120, 'frequency must be 120 characters or fewer.'),
    start_date: isoDateSchema,
    end_date: isoDateSchema.nullable().optional(),
    status: medicationPlanStatusSchema.default('active'),
  })
  .strict()
  .refine(
    (data) => !data.end_date || data.end_date >= data.start_date,
    {
      message: 'end_date must be on or after start_date.',
      path: ['end_date'],
    },
  );

export type CreateMedicationPlanInput = z.infer<typeof createMedicationPlanSchema>;

export const createMedicationLogSchema = z
  .object({
    medication_plan_id: uuidSchema,
    adherence_status: adherenceStatusSchema,
    recorded_at: z
      .string()
      .trim()
      .datetime({ offset: true, message: 'recorded_at must be a valid ISO 8601 timestamp with timezone.' })
      .refine(
        (value) => Date.parse(value) <= Date.now() + 5 * 60 * 1000,
        'recorded_at cannot be in the future.',
      )
      .optional(),
    note: z
      .string()
      .trim()
      .max(500, 'note must be 500 characters or fewer.')
      .nullable()
      .optional(),
  })
  .strict();

export type CreateMedicationLogInput = z.infer<typeof createMedicationLogSchema>;

export const medicationLogPaginationSchema = z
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

export type MedicationLogPaginationQuery = z.infer<typeof medicationLogPaginationSchema>;

export const medicationPlanIdParamSchema = z.object({
  medicationPlanId: uuidSchema,
});

export const PRESCRIPTION_FIELDS = new Set([
  'medication_name',
  'dosage_instructions',
  'frequency',
  'start_date',
  'end_date',
  'prescribing_clinician_id',
  'status',
]);
