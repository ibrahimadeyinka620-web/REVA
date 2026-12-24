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

export const planItemCategorySchema = z.enum([
  'mobility',
  'wound_care',
  'medication',
  'follow_up',
  'nutrition',
  'monitoring',
  'general',
]);

export const createRecoveryPlanItemSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Item title is required.')
      .max(180, 'Item title must be 180 characters or fewer.'),
    instructions: z
      .string()
      .trim()
      .min(1, 'Item instructions are required.')
      .max(4000, 'Item instructions must be 4000 characters or fewer.'),
    category: planItemCategorySchema.default('general'),
    scheduled_frequency: z
      .string()
      .trim()
      .min(1, 'Scheduled frequency is required.')
      .max(120, 'Scheduled frequency must be 120 characters or fewer.'),
  })
  .strict();

export const createRecoveryPlanSchema = z
  .object({
    patient_id: uuidSchema,
    title: z
      .string()
      .trim()
      .min(1, 'Recovery plan title is required.')
      .max(180, 'Recovery plan title must be 180 characters or fewer.'),
    description: z
      .string()
      .max(4000, 'Description must be 4000 characters or fewer.')
      .default(''),
    start_date: isoDateSchema,
    end_date: isoDateSchema.nullable().optional(),
    status: z.enum(['draft', 'active']).default('active'),
    items: z
      .array(createRecoveryPlanItemSchema)
      .max(50, 'A maximum of 50 recovery plan items may be created at once.')
      .optional(),
  })
  .strict()
  .refine(
    (data) => !data.end_date || data.end_date >= data.start_date,
    {
      message: 'end_date must be on or after start_date.',
      path: ['end_date'],
    },
  );

export type CreateRecoveryPlanInput = z.infer<typeof createRecoveryPlanSchema>;

export const patientPlanCompletionSchema = z
  .object({
    is_completed: z.boolean({
      message: 'is_completed must be a boolean.',
    }),
  })
  .strict();

export const clinicianPlanItemUpdateSchema = z
  .object({
    is_completed: z.boolean().optional(),
    title: z
      .string()
      .trim()
      .min(1, 'Item title must not be empty.')
      .max(180, 'Item title must be 180 characters or fewer.')
      .optional(),
    instructions: z
      .string()
      .trim()
      .min(1, 'Item instructions must not be empty.')
      .max(4000, 'Item instructions must be 4000 characters or fewer.')
      .optional(),
    category: planItemCategorySchema.optional(),
    scheduled_frequency: z
      .string()
      .trim()
      .min(1, 'Scheduled frequency must not be empty.')
      .max(120, 'Scheduled frequency must be 120 characters or fewer.')
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.is_completed !== undefined ||
      data.title !== undefined ||
      data.instructions !== undefined ||
      data.category !== undefined ||
      data.scheduled_frequency !== undefined,
    { message: 'At least one permitted update field is required.' },
  );

export type PatientPlanCompletionInput = z.infer<typeof patientPlanCompletionSchema>;
export type ClinicianPlanItemUpdateInput = z.infer<typeof clinicianPlanItemUpdateSchema>;

export const PATIENT_IMMUTABLE_ITEM_FIELDS = new Set([
  'id',
  'recovery_plan_id',
  'title',
  'instructions',
  'category',
  'scheduled_frequency',
  'created_at',
]);

export const planIdParamSchema = z.object({
  planId: uuidSchema,
});

export const planItemParamsSchema = z.object({
  planId: uuidSchema,
  itemId: uuidSchema,
});
