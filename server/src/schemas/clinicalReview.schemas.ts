import { z } from 'zod';
import { uuidSchema } from './auth.schemas.js';

export const clinicalReviewStatusSchema = z.enum([
  'pending',
  'in_progress',
  'reviewed',
  'follow_up_required',
]);

export const checkinReviewStatusSchema = z.enum([
  'not_required',
  'pending_review',
  'in_review',
  'reviewed',
]);

export const createClinicalReviewSchema = z
  .object({
    daily_checkin_id: uuidSchema.nullable().optional(),
    review_notes: z
      .string()
      .trim()
      .min(1, 'review_notes is required.')
      .max(4000, 'review_notes must be 4000 characters or fewer.'),
    review_status: clinicalReviewStatusSchema.default('pending'),
  })
  .strict();

export type CreateClinicalReviewInput = z.infer<typeof createClinicalReviewSchema>;

export const updateClinicalReviewSchema = z
  .object({
    review_notes: z
      .string()
      .trim()
      .min(1, 'review_notes must not be empty.')
      .max(4000, 'review_notes must be 4000 characters or fewer.')
      .optional(),
    review_status: clinicalReviewStatusSchema.optional(),
  })
  .strict()
  .refine(
    (data) => data.review_notes !== undefined || data.review_status !== undefined,
    { message: 'At least one field (review_notes or review_status) is required.' },
  );

export type UpdateClinicalReviewInput = z.infer<typeof updateClinicalReviewSchema>;

export const updateCheckInReviewStatusSchema = z
  .object({
    review_status: checkinReviewStatusSchema,
  })
  .strict();

export type UpdateCheckInReviewStatusInput = z.infer<typeof updateCheckInReviewStatusSchema>;

export const clinicalReviewPaginationSchema = z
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

export type ClinicalReviewPaginationQuery = z.infer<typeof clinicalReviewPaginationSchema>;

export const reviewIdParamSchema = z.object({
  reviewId: uuidSchema,
});
