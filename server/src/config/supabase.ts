import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env.js';
import type { Database } from '../types/database.types.js';
import { ApiError } from '../utils/ApiError.js';

export type AppSupabaseClient = SupabaseClient<Database>;

export interface SupabaseRuntimeConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  supabaseServiceRoleKey?: string;
}

export interface SupabaseClientFactory {
  createPublicClient: () => AppSupabaseClient;
  createUserClient: (accessToken: string) => AppSupabaseClient;
  createAdminClient: () => AppSupabaseClient;
}

const STATELESS_AUTH_OPTIONS = {
  autoRefreshToken: false,
  persistSession: false,
  detectSessionInUrl: false,
} as const;

function resolvePublicConfig(config?: SupabaseRuntimeConfig): {
  url: string;
  anonKey: string;
} {
  const url = config?.supabaseUrl ?? env.SUPABASE_URL;
  const anonKey = config?.supabaseAnonKey ?? env.SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new ApiError(
      503,
      'Supabase Auth is not configured on this server.',
      'SUPABASE_NOT_CONFIGURED',
    );
  }

  return { url, anonKey };
}

/**
 * Anonymous public client for stateless authentication calls (signUp, signInWithPassword).
 * Uses only the anon key and respects PostgreSQL RLS.
 */
export function createPublicSupabaseClient(
  config?: SupabaseRuntimeConfig,
): AppSupabaseClient {
  const { url, anonKey } = resolvePublicConfig(config);

  return createClient<Database>(url, anonKey, {
    auth: STATELESS_AUTH_OPTIONS,
  });
}

/**
 * User-scoped Supabase client bound to a verified caller JWT.
 * All database queries execute under the caller's identity so PostgreSQL RLS is enforced.
 */
export function createUserSupabaseClient(
  accessToken: string,
  config?: SupabaseRuntimeConfig,
): AppSupabaseClient {
  const { url, anonKey } = resolvePublicConfig(config);

  return createClient<Database>(url, anonKey, {
    auth: STATELESS_AUTH_OPTIONS,
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

/**
 * RESTRICTED server-side administrative client using SUPABASE_SERVICE_ROLE_KEY.
 *
 * WARNING: Bypasses PostgreSQL Row Level Security (RLS) completely.
 * - NEVER expose SUPABASE_SERVICE_ROLE_KEY to frontend code.
 * - NEVER use this client for routine patient/clinician/caregiver data reads or writes.
 * - Use ONLY inside tightly scoped server workflows such as:
 *   1. Patient profile provisioning when email confirmation prevents an initial session JWT.
 *   2. Compensating rollback (deleting an orphaned auth.users account) if provisioning fails.
 *   3. Trusted administrative clinician/caregiver onboarding and audit logging.
 */
export function createAdminSupabaseClient(
  config?: SupabaseRuntimeConfig,
): AppSupabaseClient {
  const url = config?.supabaseUrl ?? env.SUPABASE_URL;
  const serviceRoleKey = config?.supabaseServiceRoleKey ?? env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new ApiError(
      503,
      'Privileged Supabase administration is not configured on this server.',
      'SUPABASE_ADMIN_NOT_CONFIGURED',
    );
  }

  return createClient<Database>(url, serviceRoleKey, {
    auth: STATELESS_AUTH_OPTIONS,
  });
}

export const defaultSupabaseClientFactory: SupabaseClientFactory = {
  createPublicClient: () => createPublicSupabaseClient(),
  createUserClient: (accessToken) => createUserSupabaseClient(accessToken),
  createAdminClient: () => createAdminSupabaseClient(),
};
