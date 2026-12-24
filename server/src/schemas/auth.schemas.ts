import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

function isNotFutureIsoDate(value: string): boolean {
  if (!isoDateRegex.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return false;
  const todayUtc = new Date().toISOString().slice(0, 10);
  return value <= todayUtc;
}

export const registerPatientSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Email is required.')
      .max(254, 'Email must be 254 characters or fewer.')
      .email('Enter a valid email address.')
      .transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(10, 'Password must be at least 10 characters long.')
      .max(128, 'Password must be 128 characters or fewer.')
      .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
      .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
      .regex(/[0-9]/, 'Password must include at least one number.'),
    fullName: z
      .string()
      .trim()
      .min(1, 'Full name is required.')
      .max(160, 'Full name must be 160 characters or fewer.'),
    preferredLanguage: z
      .string()
      .trim()
      .min(2, 'Preferred language must be at least 2 characters.')
      .max(35, 'Preferred language must be 35 characters or fewer.')
      .optional(),
    dateOfBirth: z
      .string()
      .trim()
      .refine(isNotFutureIsoDate, 'dateOfBirth must be a valid YYYY-MM-DD date not in the future.')
      .optional(),
    // Captured solely so non-patient self-registration attempts can be rejected explicitly with 403.
    role: z.string().trim().optional(),
  })
  .strict();

export type RegisterPatientInput = z.infer<typeof registerPatientSchema>;

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Email is required.')
      .max(254, 'Email must be 254 characters or fewer.')
      .email('Enter a valid email address.')
      .transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(1, 'Password is required.')
      .max(128, 'Password must be 128 characters or fewer.'),
  })
  .strict();

export type LoginInput = z.infer<typeof loginSchema>;

export const uuidSchema = z.string().uuid('Identifier must be a valid UUID.');
