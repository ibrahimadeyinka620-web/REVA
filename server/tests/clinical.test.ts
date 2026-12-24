import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type {
  AppSupabaseClient,
  SupabaseClientFactory,
} from '../src/config/supabase.js';
import { createAuthService } from '../src/services/auth.service.js';
import type {
  CaregiverPermissions,
  CheckinReviewStatus,
  MobilityStatus,
  OverallFeeling,
  PlanItemCategory,
  RecoveryPlanStatus,
  UserRole,
} from '../src/types/database.types.js';
import {
  deriveInitialCheckInReviewStatus,
  evaluateCheckInReviewFlag,
  findConcerningWoundObservations,
} from '../src/utils/reviewFlags.js';

/**
 * NOTE: All API tests in this suite use an in-memory mock SupabaseClientFactory.
 * Passing results verify Express API logic, Zod validation, authorization rules,
 * pagination, and review-flag behavior only; they do NOT prove live Supabase Auth
 * security or live PostgreSQL RLS / trigger enforcement.
 */

const IDS = {
  patientAUser: '11111111-1111-4111-8111-111111111111',
  patientA: '11111111-2222-4111-8111-111111111111',
  patientBUser: '99999999-1111-4111-8111-999999999999',
  patientB: '99999999-2222-4111-8111-999999999999',
  clinicianAUser: '22222222-1111-4111-8111-222222222222',
  clinicianA: '22222222-2222-4111-8111-222222222222',
  clinicianBUser: '88888888-1111-4111-8111-888888888888',
  clinicianB: '88888888-2222-4111-8111-888888888888',
  caregiverUser: '33333333-1111-4111-8111-333333333333',
  caregiver: '33333333-2222-4111-8111-333333333333',
  planA: 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
  planB: 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb',
  itemA1: 'aaaaaaaa-2222-4111-8111-111111111111',
  itemB1: 'bbbbbbbb-2222-4111-8111-111111111111',
  checkInA1: 'cccccccc-1111-4111-8111-111111111111',
  checkInA2: 'cccccccc-2222-4111-8111-222222222222',
  checkInA3: 'cccccccc-3333-4111-8111-333333333333',
  checkInB1: 'dddddddd-1111-4111-8111-111111111111',
} as const;

interface MockPlanRow {
  id: string;
  patient_id: string;
  assigned_clinician_id: string;
  title: string;
  description: string;
  start_date: string;
  end_date: string | null;
  status: RecoveryPlanStatus;
  created_at: string;
  updated_at: string;
}

interface MockPlanItemRow {
  id: string;
  recovery_plan_id: string;
  title: string;
  instructions: string;
  category: PlanItemCategory;
  scheduled_frequency: string;
  is_completed: boolean;
  completed_at: string | null;
  created_at: string;
}

interface MockCheckInRow {
  id: string;
  patient_id: string;
  recovery_plan_id: string | null;
  pain_score: number;
  mobility_status: MobilityStatus;
  wound_observations: string[];
  overall_feeling: OverallFeeling;
  patient_note: string | null;
  submitted_at: string;
  review_status: CheckinReviewStatus;
}

interface MockConsentRow {
  id: string;
  patient_id: string;
  caregiver_id: string;
  permissions: CaregiverPermissions;
  status: 'active' | 'revoked';
  revoked_at: string | null;
}

interface MockDb {
  tokens: Record<string, { userId: string; email: string }>;
  profiles: Array<{ id: string; full_name: string; role: UserRole; avatar_url: string | null }>;
  patients: Array<{ id: string; profile_id: string }>;
  clinicians: Array<{ id: string; profile_id: string }>;
  caregivers: Array<{ id: string; profile_id: string }>;
  care_team_assignments: Array<{
    id: string;
    patient_id: string;
    clinician_id: string;
    status: 'active' | 'ended';
    ended_at: string | null;
  }>;
  caregiver_consents: MockConsentRow[];
  recovery_plans: MockPlanRow[];
  recovery_plan_items: MockPlanItemRow[];
  daily_checkins: MockCheckInRow[];
}

function createInitialDb(): MockDb {
  return {
    tokens: {
      'token-patient-a': { userId: IDS.patientAUser, email: 'patient.a@example.test' },
      'token-patient-b': { userId: IDS.patientBUser, email: 'patient.b@example.test' },
      'token-clinician-a': { userId: IDS.clinicianAUser, email: 'clinician.a@example.test' },
      'token-clinician-b': { userId: IDS.clinicianBUser, email: 'clinician.b@example.test' },
      'token-caregiver': { userId: IDS.caregiverUser, email: 'caregiver@example.test' },
    },
    profiles: [
      { id: IDS.patientAUser, full_name: 'Demo Patient A', role: 'patient', avatar_url: null },
      { id: IDS.patientBUser, full_name: 'Demo Patient B', role: 'patient', avatar_url: null },
      { id: IDS.clinicianAUser, full_name: 'Demo Clinician A', role: 'clinician', avatar_url: null },
      { id: IDS.clinicianBUser, full_name: 'Demo Clinician B', role: 'clinician', avatar_url: null },
      { id: IDS.caregiverUser, full_name: 'Demo Caregiver', role: 'caregiver', avatar_url: null },
    ],
    patients: [
      { id: IDS.patientA, profile_id: IDS.patientAUser },
      { id: IDS.patientB, profile_id: IDS.patientBUser },
    ],
    clinicians: [
      { id: IDS.clinicianA, profile_id: IDS.clinicianAUser },
      { id: IDS.clinicianB, profile_id: IDS.clinicianBUser },
    ],
    caregivers: [{ id: IDS.caregiver, profile_id: IDS.caregiverUser }],
    care_team_assignments: [
      {
        id: '10000000-0000-4000-8000-000000000001',
        patient_id: IDS.patientA,
        clinician_id: IDS.clinicianA,
        status: 'active',
        ended_at: null,
      },
    ],
    caregiver_consents: [
      {
        id: '20000000-0000-4000-8000-000000000001',
        patient_id: IDS.patientA,
        caregiver_id: IDS.caregiver,
        permissions: {
          view_recovery_plan: true,
          view_milestones: true,
          view_medications: true,
          view_appointments: false,
          view_checkins: true,
        },
        status: 'active',
        revoked_at: null,
      },
    ],
    recovery_plans: [
      {
        id: IDS.planA,
        patient_id: IDS.patientA,
        assigned_clinician_id: IDS.clinicianA,
        title: 'Post-Discharge Demo Plan A',
        description: 'Fictional demo recovery plan for Patient A.',
        start_date: '2026-12-01',
        end_date: '2026-12-30',
        status: 'active',
        created_at: '2026-12-01T08:00:00.000Z',
        updated_at: '2026-12-01T08:00:00.000Z',
      },
      {
        id: IDS.planB,
        patient_id: IDS.patientB,
        assigned_clinician_id: IDS.clinicianB,
        title: 'Post-Discharge Demo Plan B',
        description: 'Fictional demo recovery plan for Patient B.',
        start_date: '2026-12-02',
        end_date: null,
        status: 'active',
        created_at: '2026-12-02T08:00:00.000Z',
        updated_at: '2026-12-02T08:00:00.000Z',
      },
    ],
    recovery_plan_items: [
      {
        id: IDS.itemA1,
        recovery_plan_id: IDS.planA,
        title: 'Short corridor walk',
        instructions: 'Walk gently as instructed in the demo discharge sheet.',
        category: 'mobility',
        scheduled_frequency: 'Twice daily',
        is_completed: false,
        completed_at: null,
        created_at: '2026-12-01T08:05:00.000Z',
      },
      {
        id: IDS.itemB1,
        recovery_plan_id: IDS.planB,
        title: 'Hydration check',
        instructions: 'Demo instruction for Patient B only.',
        category: 'nutrition',
        scheduled_frequency: 'Daily',
        is_completed: false,
        completed_at: null,
        created_at: '2026-12-02T08:05:00.000Z',
      },
    ],
    daily_checkins: [
      {
        id: IDS.checkInA1,
        patient_id: IDS.patientA,
        recovery_plan_id: IDS.planA,
        pain_score: 3,
        mobility_status: 'independent',
        wound_observations: ['clean and dry'],
        overall_feeling: 'better',
        patient_note: 'Private demo note 1',
        submitted_at: '2026-12-20T09:00:00.000Z',
        review_status: 'not_required',
      },
      {
        id: IDS.checkInA2,
        patient_id: IDS.patientA,
        recovery_plan_id: IDS.planA,
        pain_score: 5,
        mobility_status: 'using_aid',
        wound_observations: ['no redness'],
        overall_feeling: 'same',
        patient_note: 'Private demo note 2',
        submitted_at: '2026-12-21T09:00:00.000Z',
        review_status: 'not_required',
      },
      {
        id: IDS.checkInA3,
        patient_id: IDS.patientA,
        recovery_plan_id: IDS.planA,
        pain_score: 8,
        mobility_status: 'mostly_resting',
        wound_observations: ['redness'],
        overall_feeling: 'struggling',
        patient_note: 'Private demo note 3',
        submitted_at: '2026-12-22T09:00:00.000Z',
        review_status: 'pending_review',
      },
      {
        id: IDS.checkInB1,
        patient_id: IDS.patientB,
        recovery_plan_id: IDS.planB,
        pain_score: 2,
        mobility_status: 'independent',
        wound_observations: ['none'],
        overall_feeling: 'better',
        patient_note: 'Patient B private note',
        submitted_at: '2026-12-22T10:00:00.000Z',
        review_status: 'not_required',
      },
    ],
  };
}

function projectRow(row: Record<string, unknown>, columns: string | undefined): Record<string, unknown> {
  if (!columns || columns === '*') return { ...row };
  const keys = columns
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean);
  const projected: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in row) {
      projected[key] = row[key];
    }
  }
  return projected;
}

function createMockHarness() {
  let db = createInitialDb();
  let nextUuidCounter = 1;

  const spies = {
    createUserClient: vi.fn(),
    createAdminClient: vi.fn(),
  };

  function makeId(): string {
    const suffix = String(nextUuidCounter++).padStart(12, '0');
    return `ffffffff-0000-4000-8000-${suffix}`;
  }

  function getTable(table: string): Array<Record<string, unknown>> {
    return (db as unknown as Record<string, Array<Record<string, unknown>>>)[table] ?? [];
  }

  function makeQueryBuilder(table: string) {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let selectColumns: string | undefined;
    let wantCount = false;
    let orderCol: string | undefined;
    let orderAsc = true;
    let rangeStart: number | undefined;
    let rangeEnd: number | undefined;
    let insertPayload: Record<string, unknown> | Array<Record<string, unknown>> | null = null;
    let updatePayload: Record<string, unknown> | null = null;
    let isDelete = false;

    const applyFilters = () => getTable(table).filter((row) => filters.every((fn) => fn(row)));

    const executeSelect = () => {
      let rows = applyFilters();
      const total = rows.length;
      if (orderCol) {
        const col = orderCol;
        rows = [...rows].sort((a, b) => {
          const av = String(a[col] ?? '');
          const bv = String(b[col] ?? '');
          return orderAsc ? av.localeCompare(bv) : bv.localeCompare(av);
        });
      }
      if (rangeStart !== undefined && rangeEnd !== undefined) {
        rows = rows.slice(rangeStart, rangeEnd + 1);
      }
      const projected = rows.map((row) => projectRow(row, selectColumns));
      return { data: projected, error: null, count: wantCount ? total : null };
    };

    const executeInsert = () => {
      const target = getTable(table);
      const now = '2026-12-24T08:00:00.000Z';
      const items = Array.isArray(insertPayload) ? insertPayload : [insertPayload!];
      const created = items.map((item) => {
        const row: Record<string, unknown> = {
          id: makeId(),
          created_at: now,
          ...(table === 'recovery_plans' ? { updated_at: now } : {}),
          ...(table === 'daily_checkins' ? { submitted_at: now } : {}),
          ...item,
        };
        target.push(row);
        return row;
      });
      return {
        data: created.map((row) => projectRow(row, selectColumns)),
        error: null,
      };
    };

    const executeUpdate = () => {
      const matching = applyFilters();
      for (const row of matching) {
        Object.assign(row, updatePayload);
      }
      return {
        data: matching.map((row) => projectRow(row, selectColumns)),
        error: null,
      };
    };

    const executeDelete = () => {
      const target = getTable(table);
      const remaining = target.filter((row) => !filters.every((fn) => fn(row)));
      target.length = 0;
      target.push(...remaining);
      return { data: null, error: null };
    };

    const resolve = () => {
      if (insertPayload) return executeInsert();
      if (updatePayload) return executeUpdate();
      if (isDelete) return executeDelete();
      return executeSelect();
    };

    const builder = {
      select(cols?: string, opts?: { count?: string }) {
        selectColumns = cols;
        if (opts?.count === 'exact') wantCount = true;
        return builder;
      },
      insert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
        insertPayload = payload;
        return builder;
      },
      update(payload: Record<string, unknown>) {
        updatePayload = payload;
        return builder;
      },
      delete() {
        isDelete = true;
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((row) => row[col] === val);
        return builder;
      },
      is(col: string, val: unknown) {
        filters.push((row) => row[col] === val);
        return builder;
      },
      in(col: string, vals: unknown[]) {
        filters.push((row) => vals.includes(row[col]));
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending !== false;
        return builder;
      },
      range(from: number, to: number) {
        rangeStart = from;
        rangeEnd = to;
        return builder;
      },
      async maybeSingle() {
        const res = resolve();
        const rows = Array.isArray(res.data) ? res.data : [];
        return { data: rows[0] ?? null, error: res.error };
      },
      async single() {
        const res = resolve();
        const rows = Array.isArray(res.data) ? res.data : [];
        if (!rows[0]) {
          return { data: null, error: { message: 'Row not found' } };
        }
        return { data: rows[0], error: res.error };
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: ReturnType<typeof resolve>) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        return Promise.resolve(resolve()).then(onfulfilled, onrejected);
      },
    };

    return builder;
  }

  function makeUserClient(): AppSupabaseClient {
    return {
      auth: {
        getUser: async (token: string) => {
          const entry = db.tokens[token];
          if (!entry) {
            return { data: { user: null }, error: { message: 'Invalid token' } };
          }
          return {
            data: {
              user: {
                id: entry.userId,
                email: entry.email,
                email_confirmed_at: '2026-12-01T00:00:00.000Z',
              },
            },
            error: null,
          };
        },
      },
      from(table: string) {
        return makeQueryBuilder(table);
      },
    } as unknown as AppSupabaseClient;
  }

  const clientFactory: SupabaseClientFactory = {
    createPublicClient: () => makeUserClient(),
    createUserClient: (token: string) => {
      spies.createUserClient(token);
      return makeUserClient();
    },
    createAdminClient: () => {
      spies.createAdminClient();
      throw new Error('Admin client must never be called by clinical endpoints.');
    },
  };

  return {
    get db() {
      return db;
    },
    spies,
    clientFactory,
    reset() {
      db = createInitialDb();
      nextUuidCounter = 1;
      vi.clearAllMocks();
    },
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

describe('Recovery Plan API (mocked Supabase)', () => {
  it('allows a patient to view their own recovery plans with items', async () => {
    const res = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/recovery-plans`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    const body = (await res.json()) as {
      success: boolean;
      data: { plans: Array<{ id: string; patient_id: string; items: Array<{ id: string }> }> };
    };

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.plans).toHaveLength(1);
    expect(body.data.plans[0].id).toBe(IDS.planA);
    expect(body.data.plans[0].items).toHaveLength(1);
    expect(body.data.plans[0].items[0].id).toBe(IDS.itemA1);
    expect(harness.spies.createAdminClient).not.toHaveBeenCalled();
  });

  it('denies a patient from viewing another patient recovery plans (403 list, 404 single)', async () => {
    const listRes = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientB}/recovery-plans`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    expect(listRes.status).toBe(403);

    const singleRes = await fetch(`${baseUrl}/api/v1/recovery-plans/${IDS.planB}`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    const singleBody = (await singleRes.json()) as { error: { code: string } };
    expect(singleRes.status).toBe(404);
    expect(singleBody.error.code).toBe('RECOVERY_PLAN_NOT_FOUND');

    const missingRes = await fetch(
      `${baseUrl}/api/v1/recovery-plans/00000000-0000-4000-8000-000000000000`,
      { headers: { Authorization: 'Bearer token-patient-a' } },
    );
    expect(missingRes.status).toBe(404);
  });

  it('allows assigned clinician and denies unassigned clinician from viewing plans', async () => {
    const assigned = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/recovery-plans`, {
      headers: { Authorization: 'Bearer token-clinician-a' },
    });
    expect(assigned.status).toBe(200);

    const unassigned = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientB}/recovery-plans`, {
      headers: { Authorization: 'Bearer token-clinician-a' },
    });
    expect(unassigned.status).toBe(403);

    const unassignedSingle = await fetch(`${baseUrl}/api/v1/recovery-plans/${IDS.planB}`, {
      headers: { Authorization: 'Bearer token-clinician-a' },
    });
    expect(unassignedSingle.status).toBe(404);
  });

  it('enforces active caregiver consent and view_recovery_plan permission', async () => {
    const allowed = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/recovery-plans`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(allowed.status).toBe(200);

    harness.db.caregiver_consents[0].permissions.view_recovery_plan = false;
    const noPerm = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/recovery-plans`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(noPerm.status).toBe(403);

    harness.db.caregiver_consents[0].permissions.view_recovery_plan = true;
    harness.db.caregiver_consents[0].status = 'revoked';
    harness.db.caregiver_consents[0].revoked_at = '2026-12-23T00:00:00.000Z';
    const revoked = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/recovery-plans`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(revoked.status).toBe(403);
  });

  it('allows an assigned clinician to create a recovery plan with items and forces server clinician ID', async () => {
    const res = await fetch(`${baseUrl}/api/v1/recovery-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        patient_id: IDS.patientA,
        title: 'Week 2 Demo Mobilization Plan',
        description: 'Fictional demo instructions only.',
        start_date: '2026-12-24',
        end_date: '2027-01-07',
        status: 'active',
        items: [
          {
            title: 'Gentle stretching',
            instructions: 'Perform gentle range-of-motion exercise per demo plan.',
            category: 'mobility',
            scheduled_frequency: 'Once daily',
          },
        ],
      }),
    });
    const body = (await res.json()) as {
      success: boolean;
      data: {
        plan: {
          patient_id: string;
          assigned_clinician_id: string;
          items: Array<{ is_completed: boolean; completed_at: string | null }>;
        };
      };
    };

    expect(res.status).toBe(201);
    expect(body.data.plan.patient_id).toBe(IDS.patientA);
    expect(body.data.plan.assigned_clinician_id).toBe(IDS.clinicianA);
    expect(body.data.plan.items).toHaveLength(1);
    expect(body.data.plan.items[0].is_completed).toBe(false);
    expect(body.data.plan.items[0].completed_at).toBeNull();
  });

  it('blocks unauthorized plan creation and spoofed assigned_clinician_id', async () => {
    const payload = {
      patient_id: IDS.patientA,
      title: 'Unauthorized Plan',
      start_date: '2026-12-24',
    };

    const patientTry = await fetch(`${baseUrl}/api/v1/recovery-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    expect(patientTry.status).toBe(403);

    const caregiverTry = await fetch(`${baseUrl}/api/v1/recovery-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-caregiver',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    expect(caregiverTry.status).toBe(403);

    const unassignedClinician = await fetch(`${baseUrl}/api/v1/recovery-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-b',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const unassignedBody = (await unassignedClinician.json()) as { error: { code: string } };
    expect(unassignedClinician.status).toBe(403);
    expect(unassignedBody.error.code).toBe('CLINICIAN_NOT_ASSIGNED');

    const spoofed = await fetch(`${baseUrl}/api/v1/recovery-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...payload, assigned_clinician_id: IDS.clinicianB }),
    });
    const spoofedBody = (await spoofed.json()) as { error: { code: string } };
    expect(spoofed.status).toBe(403);
    expect(spoofedBody.error.code).toBe('CLINICIAN_ID_SPOOFED');
  });

  it('rejects invalid end_date before start_date', async () => {
    const res = await fetch(`${baseUrl}/api/v1/recovery-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        patient_id: IDS.patientA,
        title: 'Bad date range plan',
        start_date: '2026-12-30',
        end_date: '2026-12-20',
      }),
    });
    expect(res.status).toBe(400);
  });

  it('lets patients toggle completion only, blocks instruction edits, and keeps caregivers read-only', async () => {
    const markDone = await fetch(
      `${baseUrl}/api/v1/recovery-plans/${IDS.planA}/items/${IDS.itemA1}/completion`,
      {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer token-patient-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ is_completed: true }),
      },
    );
    const doneBody = (await markDone.json()) as {
      data: { item: { is_completed: boolean; completed_at: string | null } };
    };
    expect(markDone.status).toBe(200);
    expect(doneBody.data.item.is_completed).toBe(true);
    expect(doneBody.data.item.completed_at).toBeTruthy();

    const markUndone = await fetch(
      `${baseUrl}/api/v1/recovery-plans/${IDS.planA}/items/${IDS.itemA1}/completion`,
      {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer token-patient-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ is_completed: false }),
      },
    );
    const undoneBody = (await markUndone.json()) as {
      data: { item: { is_completed: boolean; completed_at: string | null } };
    };
    expect(markUndone.status).toBe(200);
    expect(undoneBody.data.item.is_completed).toBe(false);
    expect(undoneBody.data.item.completed_at).toBeNull();

    const patientEditInstructions = await fetch(
      `${baseUrl}/api/v1/recovery-plans/${IDS.planA}/items/${IDS.itemA1}/completion`,
      {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer token-patient-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ is_completed: true, instructions: 'Altered by patient' }),
      },
    );
    const tamperBody = (await patientEditInstructions.json()) as { error: { code: string } };
    expect(patientEditInstructions.status).toBe(403);
    expect(tamperBody.error.code).toBe('CLINICAL_INSTRUCTIONS_IMMUTABLE');

    const caregiverTry = await fetch(
      `${baseUrl}/api/v1/recovery-plans/${IDS.planA}/items/${IDS.itemA1}/completion`,
      {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer token-caregiver',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ is_completed: true }),
      },
    );
    const caregiverBody = (await caregiverTry.json()) as { error: { code: string } };
    expect(caregiverTry.status).toBe(403);
    expect(caregiverBody.error.code).toBe('CAREGIVER_READ_ONLY');

    const clinicianUpdate = await fetch(
      `${baseUrl}/api/v1/recovery-plans/${IDS.planA}/items/${IDS.itemA1}/completion`,
      {
        method: 'PATCH',
        headers: {
          Authorization: 'Bearer token-clinician-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ instructions: 'Updated demo instruction by assigned clinician.' }),
      },
    );
    const clinicianBody = (await clinicianUpdate.json()) as {
      data: { item: { instructions: string } };
    };
    expect(clinicianUpdate.status).toBe(200);
    expect(clinicianBody.data.item.instructions).toBe(
      'Updated demo instruction by assigned clinician.',
    );
  });
});

describe('Daily Check-In API (mocked Supabase)', () => {
  it('allows a patient to submit their own check-in and computes server triage flag + initial status', async () => {
    const res = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        pain_score: 8,
        mobility_status: 'limited_movement',
        wound_observations: ['spreading redness'],
        overall_feeling: 'struggling',
        patient_note: 'Demo check-in note',
        recovery_plan_id: IDS.planA,
      }),
    });
    const body = (await res.json()) as {
      success: boolean;
      data: {
        checkIn: { patient_id: string; review_status: string; pain_score: number };
        reviewFlag: {
          flagged: boolean;
          classification: string;
          reasons: Array<{ code: string }>;
        };
      };
    };

    expect(res.status).toBe(201);
    expect(body.data.checkIn.patient_id).toBe(IDS.patientA);
    expect(body.data.checkIn.review_status).toBe('pending_review');
    expect(body.data.reviewFlag.flagged).toBe(true);
    expect(body.data.reviewFlag.classification).toBe('administrative_triage_support');
    expect(body.data.reviewFlag.reasons.map((r) => r.code)).toEqual([
      'ELEVATED_PAIN',
      'CONCERNING_WOUND_OBSERVATION',
      'STRUGGLING_FEELING',
    ]);
    expect(harness.spies.createAdminClient).not.toHaveBeenCalled();
  });

  it('denies submitting a check-in for another patient or as clinician/caregiver', async () => {
    const payload = {
      pain_score: 3,
      mobility_status: 'independent',
      wound_observations: ['clean'],
      overall_feeling: 'better',
    };

    const otherPatient = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientB}/check-ins`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    expect(otherPatient.status).toBe(403);

    const clinicianTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    expect(clinicianTry.status).toBe(403);

    const caregiverTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-caregiver',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    expect(caregiverTry.status).toBe(403);
  });

  it('rejects invalid pain scores, spoofed patient_id, client review_status, and foreign recovery_plan_id', async () => {
    for (const badScore of [-1, 11, 3.5, 'high']) {
      const res = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-patient-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pain_score: badScore,
          mobility_status: 'independent',
          wound_observations: [],
          overall_feeling: 'same',
        }),
      });
      expect(res.status).toBe(400);
    }

    const spoofPatient = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        patient_id: IDS.patientB,
        pain_score: 2,
        mobility_status: 'independent',
        wound_observations: [],
        overall_feeling: 'better',
      }),
    });
    const spoofPatientBody = (await spoofPatient.json()) as { error: { code: string } };
    expect(spoofPatient.status).toBe(403);
    expect(spoofPatientBody.error.code).toBe('PATIENT_ID_SPOOFED');

    const spoofStatus = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        pain_score: 2,
        mobility_status: 'independent',
        wound_observations: [],
        overall_feeling: 'better',
        review_status: 'reviewed',
      }),
    });
    const spoofStatusBody = (await spoofStatus.json()) as { error: { code: string } };
    expect(spoofStatus.status).toBe(403);
    expect(spoofStatusBody.error.code).toBe('REVIEW_STATUS_FORBIDDEN');

    const foreignPlan = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        pain_score: 2,
        mobility_status: 'independent',
        wound_observations: [],
        overall_feeling: 'better',
        recovery_plan_id: IDS.planB,
      }),
    });
    const foreignPlanBody = (await foreignPlan.json()) as { error: { code: string } };
    expect(foreignPlan.status).toBe(400);
    expect(foreignPlanBody.error.code).toBe('INVALID_RECOVERY_PLAN');
  });

  it('paginates newest-first and omits private patient_note for consented caregivers', async () => {
    const page1 = await fetch(
      `${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins?page=1&limit=2`,
      { headers: { Authorization: 'Bearer token-patient-a' } },
    );
    const page1Body = (await page1.json()) as {
      data: { checkIns: Array<{ id: string; patient_note?: string }> };
      meta: {
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
          hasNextPage: boolean;
          hasPreviousPage: boolean;
        };
      };
    };

    expect(page1.status).toBe(200);
    expect(page1Body.data.checkIns.map((c) => c.id)).toEqual([IDS.checkInA3, IDS.checkInA2]);
    expect(page1Body.data.checkIns[0].patient_note).toBe('Private demo note 3');
    expect(page1Body.meta.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });

    const caregiverRes = await fetch(
      `${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins?page=1&limit=2`,
      { headers: { Authorization: 'Bearer token-caregiver' } },
    );
    const caregiverBody = (await caregiverRes.json()) as {
      data: { checkIns: Array<Record<string, unknown>> };
    };
    expect(caregiverRes.status).toBe(200);
    expect('patient_note' in caregiverBody.data.checkIns[0]).toBe(false);

    harness.db.caregiver_consents[0].permissions.view_checkins = false;
    const deniedCaregiver = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/check-ins`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(deniedCaregiver.status).toBe(403);
  });

  it('returns uniform 404 for unauthorized or nonexistent GET /api/v1/check-ins/:checkInId and validates UUIDs', async () => {
    const allowed = await fetch(`${baseUrl}/api/v1/check-ins/${IDS.checkInA1}`, {
      headers: { Authorization: 'Bearer token-clinician-a' },
    });
    expect(allowed.status).toBe(200);

    const unauthorized = await fetch(`${baseUrl}/api/v1/check-ins/${IDS.checkInB1}`, {
      headers: { Authorization: 'Bearer token-clinician-a' },
    });
    const unauthBody = (await unauthorized.json()) as { error: { code: string } };
    expect(unauthorized.status).toBe(404);
    expect(unauthBody.error.code).toBe('CHECK_IN_NOT_FOUND');

    const badUuid = await fetch(`${baseUrl}/api/v1/check-ins/not-a-uuid`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    expect(badUuid.status).toBe(400);

    const unauthenticated = await fetch(`${baseUrl}/api/v1/check-ins/${IDS.checkInA1}`);
    expect(unauthenticated.status).toBe(401);
  });
});

describe('Deterministic review-flagging utility', () => {
  it('flags elevated pain using default or configured threshold and derives initial review status', () => {
    const unflagged = evaluateCheckInReviewFlag({
      painScore: 6,
      woundObservations: ['clean and dry'],
      overallFeeling: 'same',
    });
    expect(unflagged.flagged).toBe(false);
    expect(unflagged.reasons).toEqual([]);
    expect(unflagged.evaluatedPainThreshold).toBe(7);
    expect(deriveInitialCheckInReviewStatus(unflagged)).toBe('not_required');

    const flaggedCustom = evaluateCheckInReviewFlag(
      {
        painScore: 5,
        woundObservations: ['no redness'],
        overallFeeling: 'tired_or_sore',
      },
      { elevatedPainThreshold: 5 },
    );
    expect(flaggedCustom.flagged).toBe(true);
    expect(flaggedCustom.evaluatedPainThreshold).toBe(5);
    expect(flaggedCustom.reasons.map((r) => r.code)).toEqual(['ELEVATED_PAIN']);
    expect(flaggedCustom.classification).toBe('administrative_triage_support');
    expect(flaggedCustom.note).toMatch(/not a diagnosis/i);
    expect(deriveInitialCheckInReviewStatus(flaggedCustom)).toBe('pending_review');
  });

  it('detects concerning wound observations while ignoring benign and negated phrases', () => {
    const matches = findConcerningWoundObservations([
      'none',
      'clean and dry',
      'no redness',
      'No drainage observed',
      'without swelling',
      'mild_oozing',
      'Foul smell',
    ]);
    expect(matches).toEqual(['mild_oozing', 'Foul smell']);
  });

  it('flags struggling overall feeling independently', () => {
    const result = evaluateCheckInReviewFlag({
      painScore: 2,
      woundObservations: ['healing well'],
      overallFeeling: 'struggling',
    });
    expect(result.flagged).toBe(true);
    expect(result.reasons.map((r) => r.code)).toEqual(['STRUGGLING_FEELING']);
  });
});
