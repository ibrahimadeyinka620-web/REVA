import { env } from '../config/env.js';
import {
  defaultSupabaseClientFactory,
  type AppSupabaseClient,
  type SupabaseClientFactory,
} from '../config/supabase.js';
import type { LoginInput, RegisterPatientInput } from '../schemas/auth.schemas.js';
import type { UserRole } from '../types/database.types.js';
import type { AuthenticatedUser } from '../types/express.d.js';
import { ApiError } from '../utils/ApiError.js';

export interface AuthSessionSummary {
  accessToken: string;
  refreshToken: string;
  expiresAt: number | null;
  expiresIn: number | null;
  tokenType: string;
}

export interface RegisterResult {
  user: AuthenticatedUser;
  session: AuthSessionSummary | null;
  requiresEmailConfirmation: boolean;
}

export interface LoginResult {
  user: AuthenticatedUser;
  session: AuthSessionSummary;
}

export interface AuthServiceDependencies {
  clientFactory?: SupabaseClientFactory;
  emailRedirectTo?: string;
}

function mapTokenVerificationError(message: string | undefined): ApiError {
  const normalized = (message ?? '').toLowerCase();
  if (normalized.includes('expired')) {
    return ApiError.unauthorized('Authentication token has expired.', 'TOKEN_EXPIRED');
  }
  return ApiError.unauthorized('Invalid authentication token.', 'INVALID_TOKEN');
}

function isDuplicateUserError(message: string | undefined): boolean {
  const normalized = (message ?? '').toLowerCase();
  return (
    normalized.includes('already registered') ||
    normalized.includes('already exists') ||
    normalized.includes('duplicate')
  );
}

async function resolveRoleSubProfileIds(
  supabase: AppSupabaseClient,
  profileId: string,
  role: UserRole,
): Promise<Pick<AuthenticatedUser, 'patientId' | 'clinicianId' | 'caregiverId'>> {
  if (role === 'patient') {
    const { data } = await supabase
      .from('patients')
      .select('id')
      .eq('profile_id', profileId)
      .maybeSingle();
    return data ? { patientId: data.id } : {};
  }

  if (role === 'clinician') {
    const { data } = await supabase
      .from('clinicians')
      .select('id')
      .eq('profile_id', profileId)
      .maybeSingle();
    return data ? { clinicianId: data.id } : {};
  }

  const { data } = await supabase
    .from('caregivers')
    .select('id')
    .eq('profile_id', profileId)
    .maybeSingle();
  return data ? { caregiverId: data.id } : {};
}

export function createAuthService(deps: AuthServiceDependencies = {}) {
  const clientFactory = deps.clientFactory ?? defaultSupabaseClientFactory;
  const emailRedirectTo = deps.emailRedirectTo ?? env.SUPABASE_AUTH_EMAIL_REDIRECT_URL;

  /**
   * Verifies a Bearer JWT with Supabase Auth and loads the trusted profile + role
   * from PostgreSQL under the caller's user-scoped client (RLS enforced).
   */
  async function resolveAuthenticatedUser(accessToken: string): Promise<{
    authUser: AuthenticatedUser;
    supabase: AppSupabaseClient;
  }> {
    const userClient = clientFactory.createUserClient(accessToken);
    const { data: userData, error: userError } = await userClient.auth.getUser(accessToken);

    if (userError || !userData.user) {
      throw mapTokenVerificationError(userError?.message);
    }

    const { data: profile, error: profileError } = await userClient
      .from('profiles')
      .select('id, full_name, role, avatar_url')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (profileError) {
      throw ApiError.internal('Failed to load authenticated user profile.');
    }

    if (!profile) {
      throw ApiError.forbidden(
        'Authenticated account is missing a provisioned REVA profile.',
        'PROFILE_NOT_FOUND',
      );
    }

    const subIds = await resolveRoleSubProfileIds(userClient, profile.id, profile.role);

    return {
      authUser: {
        id: profile.id,
        email: userData.user.email ?? null,
        fullName: profile.full_name,
        role: profile.role,
        avatarUrl: profile.avatar_url,
        emailConfirmed: Boolean(userData.user.email_confirmed_at),
        ...subIds,
      },
      supabase: userClient,
    };
  }

  /**
   * Public patient-only self-registration.
   *
   * Security guarantees:
   * - Explicitly rejects any non-patient role with 403 before calling Supabase Auth.
   * - Hardcodes role = 'patient' in public.profiles regardless of client payload.
   * - Uses user-scoped client when a session JWT is issued (RLS enforced).
   * - Falls back to restricted admin client ONLY for initial profile provisioning
   *   when email confirmation prevents an initial session JWT.
   * - Performs compensating rollback (deleting partial profile + auth.users row)
   *   if provisioning fails so no orphaned account remains.
   */
  async function registerPatient(input: RegisterPatientInput): Promise<RegisterResult> {
    if (input.role !== undefined && input.role.toLowerCase() !== 'patient') {
      throw ApiError.forbidden(
        'Public self-registration is permitted for patients only. Clinician and caregiver accounts require authorized provisioning.',
        'SELF_REGISTRATION_ROLE_FORBIDDEN',
      );
    }

    const publicClient = clientFactory.createPublicClient();

    const { data: signUpData, error: signUpError } = await publicClient.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: {
          full_name: input.fullName,
        },
        ...(emailRedirectTo ? { emailRedirectTo } : {}),
      },
    });

    if (signUpError) {
      if (isDuplicateUserError(signUpError.message)) {
        throw ApiError.conflict(
          'An account with this email address already exists.',
          'EMAIL_ALREADY_REGISTERED',
        );
      }
      throw ApiError.badRequest(
        'Unable to register account with the provided details.',
        'REGISTRATION_FAILED',
      );
    }

    if (!signUpData.user) {
      throw ApiError.internal('Registration did not return a user record.');
    }

    const userId = signUpData.user.id;
    const session = signUpData.session;
    const requiresEmailConfirmation = !session;

    // Prefer user-scoped RLS-enforced client when an initial session JWT is issued.
    // Use restricted admin client strictly when email confirmation leaves no JWT yet.
    const provisioningClient = session
      ? clientFactory.createUserClient(session.access_token)
      : clientFactory.createAdminClient();

    let createdProfile = false;

    try {
      const { error: profileError } = await provisioningClient.from('profiles').insert({
        id: userId,
        full_name: input.fullName,
        role: 'patient',
      });

      if (profileError) {
        throw new Error(`Profile insert failed: ${profileError.message}`);
      }
      createdProfile = true;

      const { data: patientRow, error: patientError } = await provisioningClient
        .from('patients')
        .insert({
          profile_id: userId,
          preferred_language: input.preferredLanguage ?? null,
          date_of_birth: input.dateOfBirth ?? null,
        })
        .select('id')
        .single();

      if (patientError || !patientRow) {
        throw new Error(`Patient record insert failed: ${patientError?.message ?? 'missing row'}`);
      }

      return {
        user: {
          id: userId,
          email: signUpData.user.email ?? input.email,
          fullName: input.fullName,
          role: 'patient',
          avatarUrl: null,
          emailConfirmed: Boolean(signUpData.user.email_confirmed_at),
          patientId: patientRow.id,
        },
        session: session
          ? {
              accessToken: session.access_token,
              refreshToken: session.refresh_token,
              expiresAt: session.expires_at ?? null,
              expiresIn: session.expires_in ?? null,
              tokenType: session.token_type,
            }
          : null,
        requiresEmailConfirmation,
      };
    } catch {
      // Compensating rollback to prevent inconsistent auth.users / profiles / patients state.
      try {
        const adminClient = clientFactory.createAdminClient();
        if (createdProfile) {
          await adminClient.from('profiles').delete().eq('id', userId);
        }
        await adminClient.auth.admin.deleteUser(userId);
      } catch {
        // Swallow secondary rollback errors so the caller receives a clean, safe API error.
      }

      throw ApiError.internal(
        'Account setup could not be completed. Please try again later.',
      );
    }
  }

  /**
   * Authenticates an existing user via Supabase Auth and loads their trusted profile.
   * Never logs passwords, access tokens, or refresh tokens.
   */
  async function loginUser(input: LoginInput): Promise<LoginResult> {
    const publicClient = clientFactory.createPublicClient();

    const { data, error } = await publicClient.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    });

    if (error || !data.session || !data.user) {
      const normalized = (error?.message ?? '').toLowerCase();
      if (normalized.includes('email not confirmed')) {
        throw ApiError.forbidden(
          'Please confirm your email address before signing in.',
          'EMAIL_NOT_CONFIRMED',
        );
      }
      throw ApiError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const { authUser } = await resolveAuthenticatedUser(data.session.access_token);

    return {
      user: authUser,
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at ?? null,
        expiresIn: data.session.expires_in ?? null,
        tokenType: data.session.token_type,
      },
    };
  }

  /**
   * Revokes the caller's current Supabase session using their user-scoped client.
   */
  async function logoutUser(userClient: AppSupabaseClient): Promise<void> {
    const { error } = await userClient.auth.signOut({ scope: 'local' });
    if (error) {
      throw ApiError.internal('Unable to complete sign out at this time.');
    }
  }

  /**
   * Projects only safe, non-administrative profile details for GET /auth/me.
   */
  function getPublicProfileSummary(authUser: AuthenticatedUser): AuthenticatedUser {
    return {
      id: authUser.id,
      email: authUser.email,
      fullName: authUser.fullName,
      role: authUser.role,
      avatarUrl: authUser.avatarUrl,
      emailConfirmed: authUser.emailConfirmed,
      ...(authUser.patientId ? { patientId: authUser.patientId } : {}),
      ...(authUser.clinicianId ? { clinicianId: authUser.clinicianId } : {}),
      ...(authUser.caregiverId ? { caregiverId: authUser.caregiverId } : {}),
    };
  }

  return {
    resolveAuthenticatedUser,
    registerPatient,
    loginUser,
    logoutUser,
    getPublicProfileSummary,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
export const defaultAuthService = createAuthService();
