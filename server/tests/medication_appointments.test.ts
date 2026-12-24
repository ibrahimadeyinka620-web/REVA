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
  AdherenceStatus,
  AppointmentStatus,
  AppointmentType,
  CaregiverPermissions,
  MedicationPlanStatus,
  UserRole,
} from '../src/types/database.types.js';

/**
 * NOTE: All tests in this suite use an in-memory mock SupabaseClientFactory and
 * non-clinical placeholder strings only (no real patient or medication records).
 * Passing results verify Express API logic, Zod validation, authorization rules,
 * and pagination only; they do NOT prove live PostgreSQL RLS enforcement or
 * database trigger execution.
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
  recoveryPlanA: 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
  recoveryPlanB: 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb',
  medPlanA: 'aaaa1111-1111-4111-8111-111111111111',
  medPlanB: 'bbbb1111-1111-4111-8111-111111111111',
  appointmentA: 'cccc1111-1111-4111-8111-111111111111',
  appointmentB: 'dddd1111-1111-4111-8111-111111111111',
} as const;

const FUTURE_ISO_1 = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
const FUTURE_ISO_2 = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
const PAST_ISO = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

interface MockMedicationPlanRow {
  id: string;
  patient_id: string;
  recovery_plan_id: string;
  medication_name: string;
  dosage_instructions: string;
  frequency: string;
  start_date: string;
  end_date: string | null;
  prescribing_clinician_id: string;
  status: MedicationPlanStatus;
  created_at: string;
  updated_at: string;
}

interface MockMedicationLogRow {
  id: string;
  patient_id: string;
  medication_plan_id: string;
  adherence_status: AdherenceStatus;
  recorded_at: string;
  note: string | null;
}

interface MockAppointmentRow {
  id: string;
  patient_id: string;
  clinician_id: string;
  scheduled_at: string;
  appointment_type: AppointmentType;
  status: AppointmentStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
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
  caregiver_consents: Array<{
    id: string;
    patient_id: string;
    caregiver_id: string;
    permissions: CaregiverPermissions;
    status: 'active' | 'revoked';
    revoked_at: string | null;
  }>;
  recovery_plans: Array<{ id: string; patient_id: string }>;
  medication_plans: MockMedicationPlanRow[];
  medication_logs: MockMedicationLogRow[];
  appointments: MockAppointmentRow[];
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
      { id: IDS.patientAUser, full_name: 'Placeholder Patient A', role: 'patient', avatar_url: null },
      { id: IDS.patientBUser, full_name: 'Placeholder Patient B', role: 'patient', avatar_url: null },
      { id: IDS.clinicianAUser, full_name: 'Placeholder Clinician A', role: 'clinician', avatar_url: null },
      { id: IDS.clinicianBUser, full_name: 'Placeholder Clinician B', role: 'clinician', avatar_url: null },
      { id: IDS.caregiverUser, full_name: 'Placeholder Caregiver', role: 'caregiver', avatar_url: null },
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
          view_appointments: true,
          view_checkins: true,
        },
        status: 'active',
        revoked_at: null,
      },
    ],
    recovery_plans: [
      { id: IDS.recoveryPlanA, patient_id: IDS.patientA },
      { id: IDS.recoveryPlanB, patient_id: IDS.patientB },
    ],
    medication_plans: [
      {
        id: IDS.medPlanA,
        patient_id: IDS.patientA,
        recovery_plan_id: IDS.recoveryPlanA,
        medication_name: 'Placeholder Item A (Non-Clinical Test)',
        dosage_instructions: 'Placeholder schedule text only — not medical advice.',
        frequency: 'Per test fixture',
        start_date: '2026-12-01',
        end_date: '2026-12-31',
        prescribing_clinician_id: IDS.clinicianA,
        status: 'active',
        created_at: '2026-12-01T09:00:00.000Z',
        updated_at: '2026-12-01T09:00:00.000Z',
      },
      {
        id: IDS.medPlanB,
        patient_id: IDS.patientB,
        recovery_plan_id: IDS.recoveryPlanB,
        medication_name: 'Placeholder Item B (Non-Clinical Test)',
        dosage_instructions: 'Placeholder schedule text B.',
        frequency: 'Per test fixture',
        start_date: '2026-12-02',
        end_date: null,
        prescribing_clinician_id: IDS.clinicianB,
        status: 'active',
        created_at: '2026-12-02T09:00:00.000Z',
        updated_at: '2026-12-02T09:00:00.000Z',
      },
    ],
    medication_logs: [
      {
        id: 'eeee1111-1111-4111-8111-111111111111',
        patient_id: IDS.patientA,
        medication_plan_id: IDS.medPlanA,
        adherence_status: 'taken',
        recorded_at: '2026-12-20T08:00:00.000Z',
        note: 'Private test note 1',
      },
      {
        id: 'eeee2222-2222-4111-8111-222222222222',
        patient_id: IDS.patientA,
        medication_plan_id: IDS.medPlanA,
        adherence_status: 'delayed',
        recorded_at: '2026-12-21T08:00:00.000Z',
        note: 'Private test note 2',
      },
      {
        id: 'eeee3333-3333-4111-8111-333333333333',
        patient_id: IDS.patientA,
        medication_plan_id: IDS.medPlanA,
        adherence_status: 'skipped',
        recorded_at: '2026-12-22T08:00:00.000Z',
        note: 'Private test note 3',
      },
    ],
    appointments: [
      {
        id: IDS.appointmentA,
        patient_id: IDS.patientA,
        clinician_id: IDS.clinicianA,
        scheduled_at: FUTURE_ISO_1,
        appointment_type: 'video',
        status: 'scheduled',
        notes: 'Clinician private test note A',
        created_at: '2026-12-10T09:00:00.000Z',
        updated_at: '2026-12-10T09:00:00.000Z',
      },
      {
        id: IDS.appointmentB,
        patient_id: IDS.patientB,
        clinician_id: IDS.clinicianB,
        scheduled_at: FUTURE_ISO_2,
        appointment_type: 'in_person',
        status: 'confirmed',
        notes: 'Clinician private test note B',
        created_at: '2026-12-10T10:00:00.000Z',
        updated_at: '2026-12-10T10:00:00.000Z',
      },
    ],
  };
}

function projectRow(row: Record<string, unknown>, columns: string | undefined): Record<string, unknown> {
  if (!columns || columns === '*') return { ...row };
  const projected: Record<string, unknown> = {};
  for (const key of columns.split(',').map((k) => k.trim()).filter(Boolean)) {
    if (key in row) projected[key] = row[key];
  }
  return projected;
}

function createMockHarness() {
  let db = createInitialDb();
  let nextUuidCounter = 1;

  const spies = {
    createAdminClient: vi.fn(),
  };

  function makeId(): string {
    return `ffffffff-1111-4000-8000-${String(nextUuidCounter++).padStart(12, '0')}`;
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
    let insertPayload: Record<string, unknown> | null = null;
    let updatePayload: Record<string, unknown> | null = null;

    const applyFilters = () => getTable(table).filter((row) => filters.every((fn) => fn(row)));

    const resolve = () => {
      if (insertPayload) {
        const now = new Date().toISOString();
        const row: Record<string, unknown> = {
          id: makeId(),
          ...(table === 'medication_logs'
            ? { recorded_at: now }
            : { created_at: now, updated_at: now }),
          ...insertPayload,
        };
        getTable(table).push(row);
        return { data: [projectRow(row, selectColumns)], error: null, count: null };
      }

      if (updatePayload) {
        const matching = applyFilters();
        for (const row of matching) {
          Object.assign(row, updatePayload, { updated_at: new Date().toISOString() });
        }
        return {
          data: matching.map((row) => projectRow(row, selectColumns)),
          error: null,
          count: null,
        };
      }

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
      return {
        data: rows.map((row) => projectRow(row, selectColumns)),
        error: null,
        count: wantCount ? total : null,
      };
    };

    const builder = {
      select(cols?: string, opts?: { count?: string }) {
        selectColumns = cols;
        if (opts?.count === 'exact') wantCount = true;
        return builder;
      },
      insert(payload: Record<string, unknown>) {
        insertPayload = payload;
        return builder;
      },
      update(payload: Record<string, unknown>) {
        updatePayload = payload;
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
        return { data: res.data[0] ?? null, error: res.error };
      },
      async single() {
        const res = resolve();
        if (!res.data[0]) return { data: null, error: { message: 'Row not found' } };
        return { data: res.data[0], error: res.error };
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
          if (!entry) return { data: { user: null }, error: { message: 'Invalid token' } };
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
    createUserClient: () => makeUserClient(),
    createAdminClient: () => {
      spies.createAdminClient();
      throw new Error('Admin client must never be called by medication or appointment routes.');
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

describe('Medication Plan API (mocked Supabase)', () => {
  it('allows a patient to view their own medication plans', async () => {
    const res = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    const body = (await res.json()) as {
      data: { medicationPlans: Array<{ id: string; patient_id: string }> };
    };

    expect(res.status).toBe(200);
    expect(body.data.medicationPlans).toHaveLength(1);
    expect(body.data.medicationPlans[0].id).toBe(IDS.medPlanA);
    expect(harness.spies.createAdminClient).not.toHaveBeenCalled();
  });

  it('denies a patient from viewing another patient medication plans (403 list, 404 single)', async () => {
    const listRes = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientB}/medication-plans`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    expect(listRes.status).toBe(403);

    const singleRes = await fetch(`${baseUrl}/api/v1/medication-plans/${IDS.medPlanB}`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    const singleBody = (await singleRes.json()) as { error: { code: string } };
    expect(singleRes.status).toBe(404);
    expect(singleBody.error.code).toBe('MEDICATION_PLAN_NOT_FOUND');
  });

  it('enforces clinician assignment for reading and creating medication plans', async () => {
    const assignedRead = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      headers: { Authorization: 'Bearer token-clinician-a' },
    });
    expect(assignedRead.status).toBe(200);

    const unassignedRead = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientB}/medication-plans`, {
      headers: { Authorization: 'Bearer token-clinician-a' },
    });
    expect(unassignedRead.status).toBe(403);

    const unassignedSingle = await fetch(`${baseUrl}/api/v1/medication-plans/${IDS.medPlanB}`, {
      headers: { Authorization: 'Bearer token-clinician-a' },
    });
    expect(unassignedSingle.status).toBe(404);

    const validCreate = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        recovery_plan_id: IDS.recoveryPlanA,
        medication_name: 'Placeholder Entry C',
        dosage_instructions: 'Non-clinical fixture entry.',
        frequency: 'Fixture schedule',
        start_date: '2026-12-24',
        end_date: '2027-01-10',
      }),
    });
    const createdBody = (await validCreate.json()) as {
      data: { medicationPlan: { prescribing_clinician_id: string; patient_id: string } };
    };
    expect(validCreate.status).toBe(201);
    expect(createdBody.data.medicationPlan.patient_id).toBe(IDS.patientA);
    expect(createdBody.data.medicationPlan.prescribing_clinician_id).toBe(IDS.clinicianA);

    const unassignedCreate = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-b',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        recovery_plan_id: IDS.recoveryPlanA,
        medication_name: 'Unauthorized Fixture',
        dosage_instructions: 'Should be rejected.',
        frequency: 'Fixture schedule',
        start_date: '2026-12-24',
      }),
    });
    expect(unassignedCreate.status).toBe(403);
  });

  it('blocks patient and caregiver plan creation and rejects spoofed IDs or foreign recovery plans', async () => {
    const payload = {
      recovery_plan_id: IDS.recoveryPlanA,
      medication_name: 'Fixture',
      dosage_instructions: 'Fixture text',
      frequency: 'Fixture schedule',
      start_date: '2026-12-24',
    };

    const patientTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    expect(patientTry.status).toBe(403);

    const caregiverTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-caregiver',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    expect(caregiverTry.status).toBe(403);

    const spoofClinician = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...payload, prescribing_clinician_id: IDS.clinicianB }),
    });
    expect(spoofClinician.status).toBe(403);

    const spoofPatient = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...payload, patient_id: IDS.patientB }),
    });
    expect(spoofPatient.status).toBe(403);

    const foreignRecoveryPlan = await fetch(
      `${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-clinician-a',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ...payload, recovery_plan_id: IDS.recoveryPlanB }),
      },
    );
    const foreignBody = (await foreignRecoveryPlan.json()) as { error: { code: string } };
    expect(foreignRecoveryPlan.status).toBe(400);
    expect(foreignBody.error.code).toBe('INVALID_RECOVERY_PLAN');
  });

  it('enforces active caregiver consent and view_medications permission', async () => {
    const allowed = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(allowed.status).toBe(200);

    harness.db.caregiver_consents[0].permissions.view_medications = false;
    const missingPerm = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(missingPerm.status).toBe(403);

    harness.db.caregiver_consents[0].permissions.view_medications = true;
    harness.db.caregiver_consents[0].status = 'revoked';
    harness.db.caregiver_consents[0].revoked_at = new Date().toISOString();
    const revoked = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-plans`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(revoked.status).toBe(403);
  });
});

describe('Medication Adherence Log API (mocked Supabase)', () => {
  it('allows owning patient to record adherence without altering medication plan', async () => {
    const beforePlan = { ...harness.db.medication_plans[0] };

    const res = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-logs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        medication_plan_id: IDS.medPlanA,
        adherence_status: 'taken',
        note: 'Fixture adherence log',
      }),
    });
    const body = (await res.json()) as {
      data: { medicationLog: { patient_id: string; adherence_status: string } };
    };

    expect(res.status).toBe(201);
    expect(body.data.medicationLog.patient_id).toBe(IDS.patientA);
    expect(body.data.medicationLog.adherence_status).toBe('taken');
    expect(harness.db.medication_plans[0]).toEqual(beforePlan);
  });

  it('rejects spoofed patient_id, foreign medication_plan_id, dosage tampering, and non-patient callers', async () => {
    const spoofPatient = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-logs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        patient_id: IDS.patientB,
        medication_plan_id: IDS.medPlanA,
        adherence_status: 'taken',
      }),
    });
    const spoofBody = (await spoofPatient.json()) as { error: { code: string } };
    expect(spoofPatient.status).toBe(403);
    expect(spoofBody.error.code).toBe('PATIENT_ID_SPOOFED');

    const foreignPlan = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-logs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        medication_plan_id: IDS.medPlanB,
        adherence_status: 'skipped',
      }),
    });
    const foreignBody = (await foreignPlan.json()) as { error: { code: string } };
    expect(foreignPlan.status).toBe(400);
    expect(foreignBody.error.code).toBe('INVALID_MEDICATION_PLAN');

    const tamperDosage = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-logs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        medication_plan_id: IDS.medPlanA,
        adherence_status: 'taken',
        dosage_instructions: 'Altered by patient',
      }),
    });
    const tamperBody = (await tamperDosage.json()) as { error: { code: string } };
    expect(tamperDosage.status).toBe(403);
    expect(tamperBody.error.code).toBe('PRESCRIPTION_IMMUTABLE');

    const otherRoute = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientB}/medication-logs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        medication_plan_id: IDS.medPlanB,
        adherence_status: 'taken',
      }),
    });
    expect(otherRoute.status).toBe(403);

    const clinicianTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-logs`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        medication_plan_id: IDS.medPlanA,
        adherence_status: 'taken',
      }),
    });
    expect(clinicianTry.status).toBe(403);
  });

  it('paginates medication logs newest-first and omits private notes for caregivers', async () => {
    const page1 = await fetch(
      `${baseUrl}/api/v1/patients/${IDS.patientA}/medication-logs?page=1&limit=2`,
      { headers: { Authorization: 'Bearer token-clinician-a' } },
    );
    const body = (await page1.json()) as {
      data: { medicationLogs: Array<{ adherence_status: string; note?: string }> };
      meta: {
        pagination: {
          page: number;
          limit: number;
          total: number;
          totalPages: number;
          hasNextPage: boolean;
        };
      };
    };

    expect(page1.status).toBe(200);
    expect(body.data.medicationLogs.map((l) => l.adherence_status)).toEqual(['skipped', 'delayed']);
    expect(body.data.medicationLogs[0].note).toBe('Private test note 3');
    expect(body.meta.pagination.total).toBe(3);
    expect(body.meta.pagination.hasNextPage).toBe(true);

    const caregiverRes = await fetch(
      `${baseUrl}/api/v1/patients/${IDS.patientA}/medication-logs?page=1&limit=2`,
      { headers: { Authorization: 'Bearer token-caregiver' } },
    );
    const caregiverBody = (await caregiverRes.json()) as {
      data: { medicationLogs: Array<Record<string, unknown>> };
    };
    expect(caregiverRes.status).toBe(200);
    expect('note' in caregiverBody.data.medicationLogs[0]).toBe(false);

    harness.db.caregiver_consents[0].permissions.view_medications = false;
    const denied = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/medication-logs`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(denied.status).toBe(403);
  });
});

describe('Appointments API (mocked Supabase)', () => {
  it('enforces read access and caregiver consent with private note omission', async () => {
    const patientRead = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/appointments`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    expect(patientRead.status).toBe(200);

    const caregiverRead = await fetch(`${baseUrl}/api/v1/appointments/${IDS.appointmentA}`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    const caregiverBody = (await caregiverRead.json()) as {
      data: { appointment: Record<string, unknown> };
    };
    expect(caregiverRead.status).toBe(200);
    expect('notes' in caregiverBody.data.appointment).toBe(false);

    const unauthSingle = await fetch(`${baseUrl}/api/v1/appointments/${IDS.appointmentB}`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    expect(unauthSingle.status).toBe(404);

    harness.db.caregiver_consents[0].permissions.view_appointments = false;
    const deniedCaregiver = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/appointments`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(deniedCaregiver.status).toBe(403);
  });

  it('enforces clinician assignment, future date validation, spoofing guards, and duplicate prevention on scheduling', async () => {
    const validSchedule = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/appointments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        scheduled_at: FUTURE_ISO_2,
        appointment_type: 'phone',
        status: 'scheduled',
        notes: 'Follow-up fixture',
      }),
    });
    const scheduledBody = (await validSchedule.json()) as {
      data: { appointment: { clinician_id: string; patient_id: string } };
    };
    expect(validSchedule.status).toBe(201);
    expect(scheduledBody.data.appointment.clinician_id).toBe(IDS.clinicianA);
    expect(scheduledBody.data.appointment.patient_id).toBe(IDS.patientA);

    const duplicateTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/appointments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        scheduled_at: FUTURE_ISO_2,
        appointment_type: 'phone',
      }),
    });
    const dupBody = (await duplicateTry.json()) as { error: { code: string } };
    expect(duplicateTry.status).toBe(409);
    expect(dupBody.error.code).toBe('DUPLICATE_APPOINTMENT');

    const pastTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/appointments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        scheduled_at: PAST_ISO,
        appointment_type: 'video',
      }),
    });
    const pastBody = (await pastTry.json()) as { error: { code: string } };
    expect(pastTry.status).toBe(400);
    expect(pastBody.error.code).toBe('INVALID_APPOINTMENT_DATE');

    const invalidDateTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/appointments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        scheduled_at: 'not-a-timestamp',
        appointment_type: 'video',
      }),
    });
    expect(invalidDateTry.status).toBe(400);

    const spoofClinician = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/appointments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        scheduled_at: FUTURE_ISO_2,
        appointment_type: 'video',
        clinician_id: IDS.clinicianB,
      }),
    });
    expect(spoofClinician.status).toBe(403);

    const patientTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/appointments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        scheduled_at: FUTURE_ISO_2,
        appointment_type: 'video',
      }),
    });
    expect(patientTry.status).toBe(403);

    const unassignedTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/appointments`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-b',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        scheduled_at: FUTURE_ISO_2,
        appointment_type: 'video',
      }),
    });
    expect(unassignedTry.status).toBe(403);
  });

  it('allows only the assigned clinician to update appointment status', async () => {
    const allowed = await fetch(`${baseUrl}/api/v1/appointments/${IDS.appointmentA}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'confirmed' }),
    });
    const allowedBody = (await allowed.json()) as {
      data: { appointment: { status: string } };
    };
    expect(allowed.status).toBe(200);
    expect(allowedBody.data.appointment.status).toBe('confirmed');

    const patientTry = await fetch(`${baseUrl}/api/v1/appointments/${IDS.appointmentA}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'cancelled' }),
    });
    const patientBody = (await patientTry.json()) as { error: { code: string } };
    expect(patientTry.status).toBe(403);
    expect(patientBody.error.code).toBe('APPOINTMENT_UPDATE_FORBIDDEN');

    const caregiverTry = await fetch(`${baseUrl}/api/v1/appointments/${IDS.appointmentA}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-caregiver',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'cancelled' }),
    });
    expect(caregiverTry.status).toBe(403);

    const unassignedTry = await fetch(`${baseUrl}/api/v1/appointments/${IDS.appointmentB}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'cancelled' }),
    });
    expect(unassignedTry.status).toBe(404);

    const badUuid = await fetch(`${baseUrl}/api/v1/appointments/not-a-uuid/status`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'confirmed' }),
    });
    expect(badUuid.status).toBe(400);

    const unauth = await fetch(`${baseUrl}/api/v1/appointments/${IDS.appointmentA}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'confirmed' }),
    });
    expect(unauth.status).toBe(401);
  });
});
