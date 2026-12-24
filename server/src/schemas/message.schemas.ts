import { z } from 'zod';
import { uuidSchema } from './auth.schemas.js';

export const createMessageSchema = z
  .object({
    clinician_id: uuidSchema.optional(),
    message_content: z
      .string()
      .trim()
      .min(1, 'message_content is required.')
      .max(2000, 'message_content must be 2000 characters or fewer.'),
  })
  .strict();

export type CreateMessageInput = z.infer<typeof createMessageSchema>;

export const messageListQuerySchema = z
  .object({
    clinician_id: uuidSchema.optional(),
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

export type MessageListQuery = z.infer<typeof messageListQuerySchema>;

export const messageIdParamSchema = z.object({
  messageId: uuidSchema,
});
