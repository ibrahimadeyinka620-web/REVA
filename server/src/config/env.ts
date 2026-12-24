import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const serverEnvPath = path.resolve(currentDir, '../../.env');

// Load server/.env if present without overriding environment variables supplied by the host.
dotenv.config({ path: serverEnvPath });

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const optionalNonEmpty = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

const optionalHttpUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .refine(isValidHttpUrl, 'Must be a valid http:// or https:// URL')
    .optional(),
);

export function parseAllowedOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_PREFIX: z
    .string()
    .trim()
    .min(1)
    .default('/api/v1')
    .refine((value) => value.startsWith('/'), 'API_PREFIX must start with "/"')
    .transform((value) => (value.length > 1 ? value.replace(/\/+$/, '') : value)),
  SERVICE_NAME: z.string().trim().min(1).default('REVA API'),
  API_VERSION: z.string().trim().min(1).default('1.0.0'),
  ALLOWED_ORIGINS: z
    .string()
    .default('http://localhost:3000,http://127.0.0.1:3000')
    .transform(parseAllowedOrigins)
    .refine(
      (origins) => origins.length > 0,
      'ALLOWED_ORIGINS must include at least one allowed origin',
    )
    .refine(
      (origins) => origins.every((origin) => origin !== '*' && isValidHttpUrl(origin)),
      'ALLOWED_ORIGINS must contain explicit http:// or https:// origins without wildcards',
    ),
  // Supabase Auth & PostgreSQL configuration (optional until connected).
  // SUPABASE_SERVICE_ROLE_KEY and DATABASE_URL must remain server-only.
  SUPABASE_URL: optionalHttpUrl,
  SUPABASE_ANON_KEY: optionalNonEmpty,
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmpty,
  SUPABASE_AUTH_EMAIL_REDIRECT_URL: optionalHttpUrl,
  DATABASE_URL: optionalNonEmpty,
  // Configurable pain threshold (0-10 scale) for administrative check-in review flagging.
  // Triage support only — not a diagnostic cutoff or clinical recommendation.
  CHECKIN_ELEVATED_PAIN_THRESHOLD: z.coerce.number().int().min(1).max(10).default(7),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid server environment configuration: ${formatted}`);
  }

  return parsed.data;
}

export const env: AppEnv = loadEnv();
