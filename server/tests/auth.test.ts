import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express, { type Request, type Response } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import {
  createAdminSupabaseClient,
  type AppSupabaseClient,
  type SupabaseClientFactory,
} from '../src/config/supabase.js';
import {
  createAuthMiddleware,
  extractBearerToken,
} from '../src/middleware/auth.middleware.js';
import {
  requireActiveCaregiverConsent,
  requireActiveClinicianAssignment,
  requirePatientOwnership,
  requireRole,
} from '../src/middleware/authorize.middleware.js';
import { errorMiddleware } from '../src/middleware/error.middleware.js';
import { createAuthService } from '../src/services/auth.service.js';
import type { CaregiverPermissions, UserRole } from '../src/types/database.types.js';

/**
 * NOTE: All tests in this suite use an in-memory mock SupabaseClientFactory.
 * Passing results verify REVA Express API logic, validation, and middleware behavior only;
 * they do NOT prove live Supabase Auth security or live PostgreSQL RLS enforcement.
 */

const IDS = {
  patientUserId: '11111111-1111-4111-8111-111111111111',
  patientRecordId: '11111111-2222-4111-8111-111111111111',
  otherPatientRecordId: '99999999-2222-4111-8111-999999999999',
  clinicianUserId: '22222222-1111-4111-8111-222222222222',
  clinicianRecordId: '22222222-2222-4111-8111-222222222222',
  caregiverUserId: '33333333-1111-4111-8111-333333333333',
  caregiverRecordId: '33333333-2222-4111-8111-333333333333',
  orphanUserId: '44444444-1111-4111-8111-444444444444',
  newUserId: '55555555-1111-4111-8111-555555555555',
  newPatientRecordId: '55555555-2222-4111-8111-555555555555',
} as const;

interface MockProfileRow {
  id: string;
  full_name: string;
  role: UserRole;
  avatar_url: string | null;
}

interface MockPatientRow {
  id: string;
  profile_id: string;
  preferred_language: string | null;
  date_of_birth: string | null;
}

interface MockAssignmentRow {
  id: string;
  patient_id: string;
  clinician_id: string;
  status: 'active' | 'ended';
  ended_at: string | null;
}

interface MockConsentRow {
  id: string;
  patient_id: string;
  caregiver_id: string;
  permissions: CaregiverPermissions;
  status: 'active' | 'revoked';
  revoked_at: string | null;
}

interface MockState {
  tokens: Record<
    string,
    {
      userId: string;
      email: string;
      emailConfirmedAt: string | null;
      error?: string;
    }
  >;
  profiles: MockProfileRow[];
  patients: MockPatientRow[];
  clinicians: Array<{ id: string; profile_id: string }>;
  caregivers: Array<{ id: string; profile_id: string }>;
  assignments: MockAssignmentRow[];
  consents: MockConsentRow[];
  signUpResult: {
    session: {
      access_token: string;
      refresh_token: string;
      expires_at: number;
      expires_in: number;
      token_type: string;
    } | null;
    error: { message: string } | null;
  };
  signInResult: {
    session: {
      access_token: string;
      refresh_token: string;
      expires_at: number;
      expires_in: number;
      token_type: string;
    } | null;
    userId: string;
    email: string;
    emailConfirmedAt: string | null;
    error: { message: string } | null;
  };
  failInsertTable: 'profiles' | 'patients' | null;
  signOutError: { message: string } | null;
}

function createInitialMockState(): MockState {
  return {
    tokens: {
      'token-patient': {
        userId: IDS.patientUserId,
        email: 'patient@example.test',
        emailConfirmedAt: '2026-12-01T10:00:00.000Z',
      },
      'token-clinician': {
        userId: IDS.clinicianUserId,
        email: 'clinician@example.test',
        emailConfirmedAt: '2026-12-01T10:00:00.000Z',
      },
      'token-caregiver': {
        userId: IDS.caregiverUserId,
        email: 'caregiver@example.test',
        emailConfirmedAt: '2026-12-01T10:00:00.000Z',
      },
      'token-orphan': {
        userId: IDS.orphanUserId,
        email: 'orphan@example.test',
        emailConfirmedAt: '2026-12-01T10:00:00.000Z',
      },
      'token-expired': {
        userId: IDS.patientUserId,
        email: 'patient@example.test',
        emailConfirmedAt: '2026-12-01T10:00:00.000Z',
        error: 'JWT expired',
      },
      'token-invalid': {
        userId: '',
        email: '',
        emailConfirmedAt: null,
        error: 'invalid JWT: unable to parse or verify signature',
      },
      'token-new-patient': {
        userId: IDS.newUserId,
        email: 'new.patient@example.test',
        emailConfirmedAt: '2026-12-24T00:00:00.000Z',
      },
    },
    profiles: [
      {
        id: IDS.patientUserId,
        full_name: 'Ada Obi',
        role: 'patient',
        avatar_url: null,
      },
      {
        id: IDS.clinicianUserId,
        full_name: 'Dr. Tunde Bello',
        role: 'clinician',
        avatar_url: null,
      },
      {
        id: IDS.caregiverUserId,
        full_name: 'Chidi Obi',
        role: 'caregiver',
        avatar_url: null,
      },
    ],
    patients: [
      {
        id: IDS.patientRecordId,
        profile_id: IDS.patientUserId,
        preferred_language: 'en',
        date_of_birth: '1990-05-12',
      },
    ],
    clinicians: [
      {
        id: IDS.clinicianRecordId,
        profile_id: IDS.clinicianUserId,
      },
    ],
    caregivers: [
      {
        id: IDS.caregiverRecordId,
        profile_id: IDS.caregiverUserId,
      },
    ],
    assignments: [
      {
        id: 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
        patient_id: IDS.patientRecordId,
        clinician_id: IDS.clinicianRecordId,
        status: 'active',
        ended_at: null,
      },
    ],
    consents: [
      {
        id: 'cccccccc-1111-4111-8111-cccccccccccc',
        patient_id: IDS.patientRecordId,
        caregiver_id: IDS.caregiverRecordId,
        permissions: {
          view_recovery_plan: true,
          view_medications: true,
          view_appointments: false,
          view_checkins: true,
        },
        status: 'active',
        revoked_at: null,
      },
    ],
    signUpResult: {
      session: {
        access_token: 'token-new-patient',
        refresh_token: 'refresh-new-patient',
        expires_at: 1893456000,
        expires_in: 3600,
        token_type: 'bearer',
      },
      error: null,
    },
    signInResult: {
      session: {
        access_token: 'token-patient',
        refresh_token: 'refresh-secret-value',
        expires_at: 1893456000,
        expires_in: 3600,
        token_type: 'bearer',
      },
      userId: IDS.patientUserId,
      email: 'patient@example.test',
      emailConfirmedAt: '2026-12-01T10:00:00.000Z',
      error: null,
    },
    failInsertTable: null,
    signOutError: null,
  };
}

function createMockHarness() {
  let state = createInitialMockState();

  const spies = {
    createPublicClient: vi.fn(),
    createUserClient: vi.fn(),
    createAdminClient: vi.fn(),
    signUp: vi.fn(),
    signInWithPassword: vi.fn(),
    signOut: vi.fn(),
    adminDeleteUser: vi.fn(),
    insertedRows: [] as Array<{ table: string; clientKind: string; payload: Record<string, unknown> }>,
    deletedRows: [] as Array<{ table: string; clientKind: string; column: string; value: unknown }>,
  };

  function getTableRows(table: string): Array<Record<string, unknown>> {
    switch (table) {
      case 'profiles':
        return state.profiles as unknown as Array<Record<string, unknown>>;
      case 'patients':
        return state.patients as unknown as Array<Record<string, unknown>>;
      case 'clinicians':
        return state.clinicians as unknown as Array<Record<string, unknown>>;
      case 'caregivers':
        return state.caregivers as unknown as Array<Record<string, unknown>>;
      case 'care_team_assignments':
        return state.assignments as unknown as Array<Record<string, unknown>>;
      case 'caregiver_consents':
        return state.consents as unknown as Array<Record<string, unknown>>;
      default:
        return [];
    }
  }

  function makeQueryBuilder(table: string, clientKind: 'public' | 'user' | 'admin') {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let pendingInsert: Record<string, unknown> | null = null;
    let isDelete = false;

    const executeSelect = () => {
      const rows = getTableRows(table).filter((row) => filters.every((fn) => fn(row)));
      return { data: rows[0] ?? null, error: null };
    };

    const executeInsert = () => {
      if (state.failInsertTable === table) {
        return { data: null, error: { message: `simulated ${table} insert failure` } };
      }

      const row = {
        ...pendingInsert,
        ...(table === 'patients' && !pendingInsert?.id ? { id: IDS.newPatientRecordId } : {}),
      };
      spies.insertedRows.push({ table, clientKind, payload: row });
      getTableRows(table).push(row);
      return { data: row, error: null };
    };

    const builder = {
      select() {
        return builder;
      },
      insert(payload: Record<string, unknown>) {
        pendingInsert = payload;
        return builder;
      },
      delete() {
        isDelete = true;
        return builder;
      },
      eq(column: string, value: unknown) {
        if (isDelete) {
          spies.deletedRows.push({ table, clientKind, column, value });
          const rows = getTableRows(table);
          const remaining = rows.filter((row) => row[column] !== value);
          rows.length = 0;
          rows.push(...remaining);
        } else {
          filters.push((row) => row[column] === value);
        }
        return builder;
      },
      is(column: string, value: unknown) {
        filters.push((row) => row[column] === value);
        return builder;
      },
      async maybeSingle() {
        if (pendingInsert) return executeInsert();
        return executeSelect();
      },
      async single() {
        if (pendingInsert) {
          const result = executeInsert();
          if (result.error) return result;
          return result;
        }
        const selected = executeSelect();
        if (!selected.data) {
          return { data: null, error: { message: 'Row not found' } };
        }
        return selected;
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: { data: null; error: { message: string } | null }) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        const result = pendingInsert
          ? { data: null, error: executeInsert().error }
          : { data: null, error: null };
        return Promise.resolve(result).then(onfulfilled, onrejected);
      },
    };

    return builder;
  }

  function makeClient(clientKind: 'public' | 'user' | 'admin'): AppSupabaseClient {
    return {
      auth: {
        getUser: async (token: string) => {
          const entry = state.tokens[token];
          if (!entry) {
            return { data: { user: null }, error: { message: 'Invalid token' } };
          }
          if (entry.error) {
            return { data: { user: null }, error: { message: entry.error } };
          }
          return {
            data: {
              user: {
                id: entry.userId,
                email: entry.email,
                email_confirmed_at: entry.emailConfirmedAt,
              },
            },
            error: null,
          };
        },
        signUp: async (payload: unknown) => {
          spies.signUp(payload);
          if (state.signUpResult.error) {
            return { data: { user: null, session: null }, error: state.signUpResult.error };
          }
          const input = payload as { email: string };
          return {
            data: {
              user: {
                id: IDS.newUserId,
                email: input.email,
                email_confirmed_at: state.signUpResult.session ? '2026-12-24T00:00:00.000Z' : null,
              },
              session: state.signUpResult.session,
            },
            error: null,
          };
        },
        signInWithPassword: async (payload: unknown) => {
          spies.signInWithPassword(payload);
          if (state.signInResult.error || !state.signInResult.session) {
            return {
              data: { user: null, session: null },
              error: state.signInResult.error ?? { message: 'Invalid login credentials' },
            };
          }
          return {
            data: {
              user: {
                id: state.signInResult.userId,
                email: state.signInResult.email,
                email_confirmed_at: state.signInResult.emailConfirmedAt,
              },
              session: state.signInResult.session,
            },
            error: null,
          };
        },
        signOut: async (options?: unknown) => {
          spies.signOut(clientKind, options);
          return { error: state.signOutError };
        },
        admin: {
          deleteUser: async (userId: string) => {
            spies.adminDeleteUser(userId);
            return { data: { user: null }, error: null };
          },
        },
      },
      from(table: string) {
        return makeQueryBuilder(table, clientKind);
      },
    } as unknown as AppSupabaseClient;
  }

  const clientFactory: SupabaseClientFactory = {
    createPublicClient: () => {
      spies.createPublicClient();
      return makeClient('public');
    },
    createUserClient: (token: string) => {
      spies.createUserClient(token);
      return makeClient('user');
    },
    createAdminClient: () => {
      spies.createAdminClient();
      return makeClient('admin');
    },
  };

  return {
    get state() {
      return state;
    },
    reset() {
      state = createInitialMockState();
      vi.clearAllMocks();
      spies.insertedRows.length = 0;
      spies.deletedRows.length = 0;
    },
    spies,
    clientFactory,
  };
}

const harness = createMockHarness();
const authService = createAuthService({ clientFactory: harness.clientFactory });

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  const app = createApp({
    allowedOrigins: ['http://localhost:3000'],
    apiPrefix: '/api/v1',
    authService,
  });

  // Mount test-only routes directly on a separate Express app inside the authorization suite below.
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

beforeEach(() => {
  harness.reset();
});

describe('Bearer token parsing & Supabase client safety', () => {
  it('extracts valid Bearer token and rejects missing or malformed headers', () => {
    expect(extractBearerToken('Bearer valid-jwt-token')).toBe('valid-jwt-token');
    expect(() => extractBearerToken(undefined)).toThrowError(/required/i);
    expect(() => extractBearerToken('Basic abc123')).toThrowError(/Bearer/);
    expect(() => extractBearerToken('Bearer')).toThrowError(/Bearer/);
    expect(() => extractBearerToken('Bearer a b')).toThrowError(/Bearer/);
  });

  it('fails closed when creating the admin Supabase client without env vars', () => {
    expect(() =>
      createAdminSupabaseClient({
        supabaseUrl: '',
        supabaseServiceRoleKey: '',
      }),
    ).toThrowError(/not configured/i);
  });
});

describe('Authentication middleware & GET /api/v1/auth/me (mocked Supabase)', () => {
  it('rejects missing Authorization Bearer token with 401 MISSING_AUTH_TOKEN', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/me`);
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(401);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('MISSING_AUTH_TOKEN');
  });

  it('rejects malformed Authorization header with 401 INVALID_AUTH_HEADER', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Basic dXNlcjpwYXNz' },
    });
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(401);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('INVALID_AUTH_HEADER');
  });

  it('rejects invalid token with 401 INVALID_TOKEN', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer token-invalid' },
    });
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(401);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('INVALID_TOKEN');
  });

  it('rejects expired token with 401 TOKEN_EXPIRED', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer token-expired' },
    });
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(401);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('returns verified user profile and DB-backed role without exposing tokens or admin keys', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/me?role=clinician`, {
      headers: {
        Authorization: 'Bearer token-patient',
        'X-User-Role': 'clinician',
      },
    });
    const body = (await res.json()) as {
      success: boolean;
      data: { user: Record<string, unknown> };
    };

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.user).toEqual({
      id: IDS.patientUserId,
      email: 'patient@example.test',
      fullName: 'Ada Obi',
      role: 'patient',
      avatarUrl: null,
      emailConfirmed: true,
      patientId: IDS.patientRecordId,
    });
    expect(JSON.stringify(body)).not.toContain('token-patient');
    expect(JSON.stringify(body)).not.toContain('serviceRole');
  });

  it('fails closed with 403 PROFILE_NOT_FOUND when verified auth user lacks a profile row', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer token-orphan' },
    });
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(403);
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('PROFILE_NOT_FOUND');
  });
});

describe('POST /api/v1/auth/register (patient-only self-registration)', () => {
  const validPayload = {
    email: 'New.Patient@Example.Test',
    password: 'StrongPassword123',
    fullName: 'Ngozi Eze',
    preferredLanguage: 'en',
    dateOfBirth: '1992-03-14',
  };

  it('registers a patient with immediate session using the user-scoped client and hardcoded patient role', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });
    const body = (await res.json()) as {
      success: boolean;
      data: {
        user: { id: string; email: string; role: string; patientId: string };
        session: { accessToken: string } | null;
        requiresEmailConfirmation: boolean;
      };
    };

    expect(res.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.data.requiresEmailConfirmation).toBe(false);
    expect(body.data.user.role).toBe('patient');
    expect(body.data.user.email).toBe('new.patient@example.test');
    expect(body.data.user.patientId).toBe(IDS.newPatientRecordId);
    expect(body.data.session?.accessToken).toBe('token-new-patient');
    expect(harness.spies.createAdminClient).not.toHaveBeenCalled();

    const profileInsert = harness.spies.insertedRows.find((r) => r.table === 'profiles');
    expect(profileInsert?.clientKind).toBe('user');
    expect(profileInsert?.payload.role).toBe('patient');
  });

  it('handles email confirmation enabled (session = null) using restricted admin client for initial provisioning', async () => {
    harness.state.signUpResult.session = null;

    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });
    const body = (await res.json()) as {
      success: boolean;
      data: {
        user: { role: string; emailConfirmed: boolean };
        session: null;
        requiresEmailConfirmation: boolean;
      };
    };

    expect(res.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.data.requiresEmailConfirmation).toBe(true);
    expect(body.data.session).toBeNull();
    expect(body.data.user.role).toBe('patient');
    expect(body.data.user.emailConfirmed).toBe(false);
    expect(harness.spies.createAdminClient).toHaveBeenCalledTimes(1);

    const profileInsert = harness.spies.insertedRows.find((r) => r.table === 'profiles');
    expect(profileInsert?.clientKind).toBe('admin');
    expect(profileInsert?.payload.role).toBe('patient');
  });

  it('runs compensating rollback when patient record insert fails after profile insert', async () => {
    harness.state.failInsertTable = 'patients';

    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(validPayload),
    });
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(500);
    expect(body.success).toBe(false);
    expect(harness.spies.adminDeleteUser).toHaveBeenCalledWith(IDS.newUserId);
    expect(
      harness.spies.deletedRows.some(
        (r) => r.table === 'profiles' && r.clientKind === 'admin' && r.value === IDS.newUserId,
      ),
    ).toBe(true);
  });

  it('rejects clinician self-registration (case-insensitive) with 403 without calling signUp', async () => {
    for (const attemptedRole of ['clinician', 'Clinician']) {
      const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...validPayload, role: attemptedRole }),
      });
      const body = (await res.json()) as { success: boolean; error: { code: string } };

      expect(res.status).toBe(403);
      expect(body.error.code).toBe('SELF_REGISTRATION_ROLE_FORBIDDEN');
    }

    expect(harness.spies.signUp).not.toHaveBeenCalled();
  });

  it('rejects caregiver self-registration with 403 without calling signUp', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...validPayload, role: 'caregiver' }),
    });
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(403);
    expect(body.error.code).toBe('SELF_REGISTRATION_ROLE_FORBIDDEN');
    expect(harness.spies.signUp).not.toHaveBeenCalled();
  });

  it('rejects weak passwords and invalid emails with 400 VALIDATION_ERROR', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'not-an-email',
        password: 'short',
        fullName: '',
      }),
    });
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(harness.spies.signUp).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/auth/login and POST /api/v1/auth/logout', () => {
  it('signs in valid user without logging password or tokens', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const secretPassword = 'MySuperSecretPassword99';
      const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'patient@example.test',
          password: secretPassword,
        }),
      });
      const body = (await res.json()) as {
        success: boolean;
        data: {
          user: { id: string; role: string };
          session: { accessToken: string; refreshToken: string };
        };
      };

      expect(res.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.data.user.id).toBe(IDS.patientUserId);
      expect(body.data.user.role).toBe('patient');
      expect(body.data.session.accessToken).toBe('token-patient');

      const allLogged = [
        ...logSpy.mock.calls,
        ...infoSpy.mock.calls,
        ...errorSpy.mock.calls,
      ]
        .flat()
        .map((value) => String(value))
        .join(' ');

      expect(allLogged).not.toContain(secretPassword);
      expect(allLogged).not.toContain('token-patient');
      expect(allLogged).not.toContain('refresh-secret-value');
    } finally {
      logSpy.mockRestore();
      infoSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('returns generic 401 INVALID_CREDENTIALS on login failure', async () => {
    harness.state.signInResult.error = { message: 'Invalid login credentials' };
    harness.state.signInResult.session = null;

    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'patient@example.test',
        password: 'WrongPassword123',
      }),
    });
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(401);
    expect(body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns 403 EMAIL_NOT_CONFIRMED when email confirmation is pending', async () => {
    harness.state.signInResult.error = { message: 'Email not confirmed' };
    harness.state.signInResult.session = null;

    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'patient@example.test',
        password: 'ValidPassword123',
      }),
    });
    const body = (await res.json()) as { success: boolean; error: { code: string } };

    expect(res.status).toBe(403);
    expect(body.error.code).toBe('EMAIL_NOT_CONFIRMED');
  });

  it('signs out via the user-scoped Supabase client using local scope', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-patient' },
    });
    const body = (await res.json()) as { success: boolean; data: { signedOut: boolean } };

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.signedOut).toBe(true);
    expect(harness.spies.signOut).toHaveBeenCalledWith('user', { scope: 'local' });
  });
});

describe('Authorization middleware (role, ownership, assignment, consent)', () => {
  let authzServer: Server;
  let authzUrl: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    const { requireAuthenticated } = createAuthMiddleware(authService);

    app.post(
      '/test/clinician-only',
      requireAuthenticated,
      requireRole('clinician'),
      (_req: Request, res: Response) => {
        res.json({ ok: true });
      },
    );

    app.get(
      '/test/patients/:patientId/own',
      requireAuthenticated,
      requirePatientOwnership(),
      (_req: Request, res: Response) => {
        res.json({ ok: true });
      },
    );

    app.get(
      '/test/patients/:patientId/assigned',
      requireAuthenticated,
      requireActiveClinicianAssignment(),
      (_req: Request, res: Response) => {
        res.json({ ok: true });
      },
    );

    app.get(
      '/test/patients/:patientId/caregiver-plan',
      requireAuthenticated,
      requireActiveCaregiverConsent({ requiredPermission: 'view_recovery_plan' }),
      (_req: Request, res: Response) => {
        res.json({ ok: true });
      },
    );

    app.get(
      '/test/patients/:patientId/caregiver-appointments',
      requireAuthenticated,
      requireActiveCaregiverConsent({ requiredPermission: 'view_appointments' }),
      (_req: Request, res: Response) => {
        res.json({ ok: true });
      },
    );

    app.use(errorMiddleware);

    await new Promise<void>((resolve) => {
      authzServer = app.listen(0, '127.0.0.1', () => {
        const addr = authzServer.address() as AddressInfo;
        authzUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      authzServer.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('requireRole allows matching DB role and ignores spoofed req.body.role', async () => {
    const allowed = await fetch(`${authzUrl}/test/clinician-only`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    expect(allowed.status).toBe(200);

    const denied = await fetch(`${authzUrl}/test/clinician-only`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ role: 'clinician' }),
    });
    const deniedBody = (await denied.json()) as { error: { code: string } };
    expect(denied.status).toBe(403);
    expect(deniedBody.error.code).toBe('INSUFFICIENT_ROLE');
  });

  it('requirePatientOwnership allows owning patient and rejects other records, roles, and bad UUIDs', async () => {
    const own = await fetch(`${authzUrl}/test/patients/${IDS.patientRecordId}/own`, {
      headers: { Authorization: 'Bearer token-patient' },
    });
    expect(own.status).toBe(200);

    const other = await fetch(`${authzUrl}/test/patients/${IDS.otherPatientRecordId}/own`, {
      headers: { Authorization: 'Bearer token-patient' },
    });
    const otherBody = (await other.json()) as { error: { code: string } };
    expect(other.status).toBe(403);
    expect(otherBody.error.code).toBe('PATIENT_ACCESS_DENIED');

    const nonPatient = await fetch(`${authzUrl}/test/patients/${IDS.patientRecordId}/own`, {
      headers: { Authorization: 'Bearer token-clinician' },
    });
    expect(nonPatient.status).toBe(403);

    const badUuid = await fetch(`${authzUrl}/test/patients/not-a-uuid/own`, {
      headers: { Authorization: 'Bearer token-patient' },
    });
    const badUuidBody = (await badUuid.json()) as { error: { code: string } };
    expect(badUuid.status).toBe(400);
    expect(badUuidBody.error.code).toBe('INVALID_PATIENT_ID');
  });

  it('requireActiveClinicianAssignment allows active assignment and denies ended or unassigned clinicians', async () => {
    const active = await fetch(`${authzUrl}/test/patients/${IDS.patientRecordId}/assigned`, {
      headers: { Authorization: 'Bearer token-clinician' },
    });
    expect(active.status).toBe(200);

    harness.state.assignments[0].status = 'ended';
    harness.state.assignments[0].ended_at = '2026-12-20T00:00:00.000Z';

    const ended = await fetch(`${authzUrl}/test/patients/${IDS.patientRecordId}/assigned`, {
      headers: { Authorization: 'Bearer token-clinician' },
    });
    const endedBody = (await ended.json()) as { error: { code: string } };
    expect(ended.status).toBe(403);
    expect(endedBody.error.code).toBe('CLINICIAN_NOT_ASSIGNED');

    const patientRole = await fetch(`${authzUrl}/test/patients/${IDS.patientRecordId}/assigned`, {
      headers: { Authorization: 'Bearer token-patient' },
    });
    expect(patientRole.status).toBe(403);
  });

  it('requireActiveCaregiverConsent enforces active non-revoked consent and granular permission flags', async () => {
    const allowed = await fetch(
      `${authzUrl}/test/patients/${IDS.patientRecordId}/caregiver-plan`,
      { headers: { Authorization: 'Bearer token-caregiver' } },
    );
    expect(allowed.status).toBe(200);

    const missingPerm = await fetch(
      `${authzUrl}/test/patients/${IDS.patientRecordId}/caregiver-appointments`,
      { headers: { Authorization: 'Bearer token-caregiver' } },
    );
    const missingPermBody = (await missingPerm.json()) as { error: { code: string } };
    expect(missingPerm.status).toBe(403);
    expect(missingPermBody.error.code).toBe('CAREGIVER_PERMISSION_DENIED');

    harness.state.consents[0].status = 'revoked';
    harness.state.consents[0].revoked_at = '2026-12-21T00:00:00.000Z';

    const revoked = await fetch(
      `${authzUrl}/test/patients/${IDS.patientRecordId}/caregiver-plan`,
      { headers: { Authorization: 'Bearer token-caregiver' } },
    );
    const revokedBody = (await revoked.json()) as { error: { code: string } };
    expect(revoked.status).toBe(403);
    expect(revokedBody.error.code).toBe('CAREGIVER_CONSENT_REQUIRED');
  });
});
