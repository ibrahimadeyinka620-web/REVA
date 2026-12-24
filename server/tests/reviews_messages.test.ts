import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
  ClinicalReviewStatus,
  UserRole,
} from '../src/types/database.types.js';

/**
 * NOTE: All API tests in this suite use an in-memory mock SupabaseClientFactory
 * and non-clinical placeholder strings only. Passing results verify Express API
 * behavior, validation, and authorization logic only; they do NOT prove live
 * PostgreSQL RLS enforcement or live migration execution.
 */

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const migrationPath = path.resolve(
  currentDir,
  '../supabase/migrations/20261224000300_allow_caregiver_view_clinical_reviews.sql',
);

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
  checkInA: 'cccc1111-1111-4111-8111-111111111111',
  checkInB: 'cccc2222-1111-4111-8111-222222222222',
  reviewA: 'aaaa1111-1111-4111-8111-111111111111',
  reviewB: 'aaaa2222-1111-4111-8111-222222222222',
  messageFromClinicianA: 'dddd1111-1111-4111-8111-111111111111',
  messageFromPatientA: 'dddd2222-1111-4111-8111-222222222222',
  messageOtherThread: 'dddd3333-1111-4111-8111-333333333333',
} as const;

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
  daily_checkins: Array<{
    id: string;
    patient_id: string;
    pain_score: number;
    patient_note: string | null;
    review_status: CheckinReviewStatus;
  }>;
  clinical_reviews: Array<{
    id: string;
    patient_id: string;
    clinician_id: string;
    daily_checkin_id: string | null;
    review_notes: string;
    review_status: ClinicalReviewStatus;
    reviewed_at: string | null;
    created_at: string;
  }>;
  patient_clinician_messages: Array<{
    id: string;
    patient_id: string;
    clinician_id: string;
    sender_profile_id: string;
    message_content: string;
    sent_at: string;
    read_at: string | null;
  }>;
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
      {
        id: '10000000-0000-4000-8000-000000000002',
        patient_id: IDS.patientB,
        clinician_id: IDS.clinicianB,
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
          // view_clinical_reviews intentionally omitted by default (opt-in only).
        },
        status: 'active',
        revoked_at: null,
      },
    ],
    daily_checkins: [
      {
        id: IDS.checkInA,
        patient_id: IDS.patientA,
        pain_score: 7,
        patient_note: 'Placeholder patient check-in note A',
        review_status: 'pending_review',
      },
      {
        id: IDS.checkInB,
        patient_id: IDS.patientB,
        pain_score: 4,
        patient_note: 'Placeholder patient check-in note B',
        review_status: 'pending_review',
      },
    ],
    clinical_reviews: [
      {
        id: IDS.reviewA,
        patient_id: IDS.patientA,
        clinician_id: IDS.clinicianA,
        daily_checkin_id: IDS.checkInA,
        review_notes: 'Placeholder clinician review note A.',
        review_status: 'in_progress',
        reviewed_at: null,
        created_at: '2026-12-22T10:00:00.000Z',
      },
      {
        id: IDS.reviewB,
        patient_id: IDS.patientB,
        clinician_id: IDS.clinicianB,
        daily_checkin_id: IDS.checkInB,
        review_notes: 'Placeholder clinician review note B.',
        review_status: 'reviewed',
        reviewed_at: '2026-12-22T12:00:00.000Z',
        created_at: '2026-12-22T11:00:00.000Z',
      },
    ],
    patient_clinician_messages: [
      {
        id: IDS.messageFromClinicianA,
        patient_id: IDS.patientA,
        clinician_id: IDS.clinicianA,
        sender_profile_id: IDS.clinicianAUser,
        message_content: 'Placeholder message from clinician A.',
        sent_at: '2026-12-23T09:00:00.000Z',
        read_at: null,
      },
      {
        id: IDS.messageFromPatientA,
        patient_id: IDS.patientA,
        clinician_id: IDS.clinicianA,
        sender_profile_id: IDS.patientAUser,
        message_content: 'Placeholder reply from patient A.',
        sent_at: '2026-12-23T10:00:00.000Z',
        read_at: null,
      },
      {
        id: IDS.messageOtherThread,
        patient_id: IDS.patientB,
        clinician_id: IDS.clinicianB,
        sender_profile_id: IDS.clinicianBUser,
        message_content: 'Placeholder message in patient B thread.',
        sent_at: '2026-12-23T11:00:00.000Z',
        read_at: null,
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
  let nextCounter = 1;
  const spies = { createAdminClient: vi.fn() };

  function makeId(): string {
    return `ffffffff-2222-4000-8000-${String(nextCounter++).padStart(12, '0')}`;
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
          ...(table === 'patient_clinician_messages'
            ? { sent_at: now, read_at: null }
            : { created_at: now }),
          ...insertPayload,
        };
        getTable(table).push(row);
        return { data: [projectRow(row, selectColumns)], error: null, count: null };
      }

      if (updatePayload) {
        const matching = applyFilters();
        for (const row of matching) Object.assign(row, updatePayload);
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
      throw new Error('Admin client must never be called by reviews or messaging routes.');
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
      nextCounter = 1;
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

describe('Stage 4.3 forward migration: opt-in caregiver clinical review read access', () => {
  it('grants SELECT only via view_clinical_reviews and adds no caregiver write policy', () => {
    const sql = fs.readFileSync(migrationPath, 'utf8');
    const executableSql = sql.replace(/--.*$/gm, '');
    expect(executableSql).toMatch(/caregiver_has_permission\(patient_id,\s*'view_clinical_reviews'\)/);
    expect(executableSql).toMatch(/FOR SELECT/i);
    expect(executableSql).not.toMatch(/FOR INSERT/i);
    expect(executableSql).not.toMatch(/FOR UPDATE/i);
    expect(executableSql).not.toMatch(/FOR DELETE/i);
    expect(executableSql).not.toMatch(/patient_clinician_messages/i);
  });
});

describe('Clinical Reviews API (mocked Supabase)', () => {
  it('allows patient and assigned clinician to read reviews, and denies other patients/unassigned clinicians', async () => {
    const patientRes = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    expect(patientRes.status).toBe(200);

    const otherPatientList = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientB}/clinical-reviews`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    expect(otherPatientList.status).toBe(403);

    const otherPatientSingle = await fetch(`${baseUrl}/api/v1/clinical-reviews/${IDS.reviewB}`, {
      headers: { Authorization: 'Bearer token-patient-a' },
    });
    expect(otherPatientSingle.status).toBe(404);

    const unassignedClinician = await fetch(`${baseUrl}/api/v1/clinical-reviews/${IDS.reviewB}`, {
      headers: { Authorization: 'Bearer token-clinician-a' },
    });
    expect(unassignedClinician.status).toBe(404);
  });

  it('denies caregivers by default and allows read-only access when patient grants view_clinical_reviews', async () => {
    // Default consent omits view_clinical_reviews -> denied.
    const defaultList = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(defaultList.status).toBe(403);

    const defaultSingle = await fetch(`${baseUrl}/api/v1/clinical-reviews/${IDS.reviewA}`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(defaultSingle.status).toBe(404);

    // Patient explicitly grants view_clinical_reviews -> allowed read-only.
    harness.db.caregiver_consents[0].permissions.view_clinical_reviews = true;

    const grantedList = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(grantedList.status).toBe(200);

    const grantedSingle = await fetch(`${baseUrl}/api/v1/clinical-reviews/${IDS.reviewA}`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(grantedSingle.status).toBe(200);

    // Caregiver still cannot create or update reviews.
    const caregiverCreate = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-caregiver',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        review_notes: 'Unauthorized caregiver review',
        review_status: 'reviewed',
      }),
    });
    expect(caregiverCreate.status).toBe(403);

    const caregiverPatch = await fetch(`${baseUrl}/api/v1/clinical-reviews/${IDS.reviewA}`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-caregiver',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ review_status: 'reviewed' }),
    });
    expect(caregiverPatch.status).toBe(403);

    // Revoking consent removes read access immediately.
    harness.db.caregiver_consents[0].status = 'revoked';
    harness.db.caregiver_consents[0].revoked_at = new Date().toISOString();

    const revokedList = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    expect(revokedList.status).toBe(403);
  });

  it('lets assigned clinician create a review, sets reviewed_at, and syncs linked check-in status', async () => {
    const res = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        daily_checkin_id: IDS.checkInA,
        review_notes: 'Reviewed submitted check-in notes.',
        review_status: 'reviewed',
      }),
    });
    const body = (await res.json()) as {
      data: {
        clinicalReview: {
          clinician_id: string;
          reviewed_at: string | null;
          review_status: string;
        };
      };
    };

    expect(res.status).toBe(201);
    expect(body.data.clinicalReview.clinician_id).toBe(IDS.clinicianA);
    expect(body.data.clinicalReview.review_status).toBe('reviewed');
    expect(body.data.clinicalReview.reviewed_at).toBeTruthy();
    expect(harness.db.daily_checkins[0].review_status).toBe('reviewed');
    expect(harness.db.daily_checkins[0].patient_note).toBe('Placeholder patient check-in note A');
    expect(harness.spies.createAdminClient).not.toHaveBeenCalled();
  });

  it('blocks unauthorized review creation, spoofed IDs, and foreign daily_checkin_id', async () => {
    const patientCreate = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ review_notes: 'Self review' }),
    });
    expect(patientCreate.status).toBe(403);

    const unassignedCreate = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-b',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ review_notes: 'Unassigned review' }),
    });
    expect(unassignedCreate.status).toBe(403);

    const spoofClinician = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        review_notes: 'Spoofed clinician',
        clinician_id: IDS.clinicianB,
      }),
    });
    expect(spoofClinician.status).toBe(403);

    const foreignCheckIn = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/clinical-reviews`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        daily_checkin_id: IDS.checkInB,
        review_notes: 'Cross-patient check-in ref',
      }),
    });
    const foreignBody = (await foreignCheckIn.json()) as { error: { code: string } };
    expect(foreignCheckIn.status).toBe(400);
    expect(foreignBody.error.code).toBe('INVALID_CHECK_IN');
  });

  it('restricts review edits to the authoring assigned clinician and supports direct check-in review-status updates', async () => {
    const patchOk = await fetch(`${baseUrl}/api/v1/clinical-reviews/${IDS.reviewA}`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ review_status: 'reviewed' }),
    });
    expect(patchOk.status).toBe(200);
    expect(harness.db.daily_checkins[0].review_status).toBe('reviewed');

    const otherAuthor = await fetch(`${baseUrl}/api/v1/clinical-reviews/${IDS.reviewA}`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-clinician-b',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ review_notes: 'Tampered' }),
    });
    expect(otherAuthor.status).toBe(404);

    const statusUpdate = await fetch(`${baseUrl}/api/v1/check-ins/${IDS.checkInA}/review-status`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ review_status: 'in_review' }),
    });
    expect(statusUpdate.status).toBe(200);
    expect(harness.db.daily_checkins[0].review_status).toBe('in_review');

    const patientStatusTry = await fetch(`${baseUrl}/api/v1/check-ins/${IDS.checkInA}/review-status`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ review_status: 'reviewed' }),
    });
    expect(patientStatusTry.status).toBe(403);
  });
});

describe('Patient-Clinician Messaging API (mocked Supabase)', () => {
  it('allows patient and assigned clinician to exchange messages and keeps threads isolated', async () => {
    const patientSend = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/messages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        clinician_id: IDS.clinicianA,
        message_content: 'Placeholder patient question.',
      }),
    });
    const patientSendBody = (await patientSend.json()) as {
      data: { message: { sender_profile_id: string; clinician_id: string } };
    };
    expect(patientSend.status).toBe(201);
    expect(patientSendBody.data.message.sender_profile_id).toBe(IDS.patientAUser);
    expect(patientSendBody.data.message.clinician_id).toBe(IDS.clinicianA);

    const clinicianSend = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/messages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message_content: 'Placeholder clinician response.',
      }),
    });
    const clinicianSendBody = (await clinicianSend.json()) as {
      data: { message: { sender_profile_id: string; clinician_id: string } };
    };
    expect(clinicianSend.status).toBe(201);
    expect(clinicianSendBody.data.message.sender_profile_id).toBe(IDS.clinicianAUser);
    expect(clinicianSendBody.data.message.clinician_id).toBe(IDS.clinicianA);

    const listPage1 = await fetch(
      `${baseUrl}/api/v1/patients/${IDS.patientA}/messages?page=1&limit=2`,
      { headers: { Authorization: 'Bearer token-clinician-a' } },
    );
    const listBody = (await listPage1.json()) as {
      data: { messages: Array<{ patient_id: string; clinician_id: string }> };
      meta: { pagination: { total: number; hasNextPage: boolean } };
    };
    expect(listPage1.status).toBe(200);
    expect(listBody.data.messages.every((m) => m.patient_id === IDS.patientA)).toBe(true);
    expect(listBody.data.messages.every((m) => m.clinician_id === IDS.clinicianA)).toBe(true);
    expect(listBody.meta.pagination.total).toBe(4);
    expect(listBody.meta.pagination.hasNextPage).toBe(true);
  });

  it('excludes caregivers even when view_clinical_reviews consent is enabled', async () => {
    harness.db.caregiver_consents[0].permissions.view_clinical_reviews = true;

    const listTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/messages`, {
      headers: { Authorization: 'Bearer token-caregiver' },
    });
    const listBody = (await listTry.json()) as { error: { code: string } };
    expect(listTry.status).toBe(403);
    expect(listBody.error.code).toBe('CAREGIVER_MESSAGING_FORBIDDEN');

    const sendTry = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/messages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-caregiver',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        clinician_id: IDS.clinicianA,
        message_content: 'Caregiver attempt',
      }),
    });
    expect(sendTry.status).toBe(403);

    const readTry = await fetch(
      `${baseUrl}/api/v1/messages/${IDS.messageFromClinicianA}/read`,
      {
        method: 'PATCH',
        headers: { Authorization: 'Bearer token-caregiver' },
      },
    );
    expect(readTry.status).toBe(403);
  });

  it('blocks unassigned clinician messaging and spoofed sender/patient/clinician IDs', async () => {
    const patientToUnassigned = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/messages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        clinician_id: IDS.clinicianB,
        message_content: 'Hello unassigned clinician',
      }),
    });
    expect(patientToUnassigned.status).toBe(403);

    const unassignedToPatient = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/messages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-b',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message_content: 'Hello unassigned patient',
      }),
    });
    expect(unassignedToPatient.status).toBe(403);

    const spoofSender = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/messages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-patient-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        clinician_id: IDS.clinicianA,
        sender_profile_id: IDS.clinicianAUser,
        message_content: 'Spoofed sender',
      }),
    });
    expect(spoofSender.status).toBe(403);

    const clinicianSpoofId = await fetch(`${baseUrl}/api/v1/patients/${IDS.patientA}/messages`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-clinician-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        clinician_id: IDS.clinicianB,
        message_content: 'Spoofed clinician id',
      }),
    });
    expect(clinicianSpoofId.status).toBe(403);
  });

  it('allows only the recipient to mark a message read and is idempotent', async () => {
    const senderTriesOwn = await fetch(
      `${baseUrl}/api/v1/messages/${IDS.messageFromClinicianA}/read`,
      {
        method: 'PATCH',
        headers: { Authorization: 'Bearer token-clinician-a' },
      },
    );
    expect(senderTriesOwn.status).toBe(404);

    const recipientMarks = await fetch(
      `${baseUrl}/api/v1/messages/${IDS.messageFromClinicianA}/read`,
      {
        method: 'PATCH',
        headers: { Authorization: 'Bearer token-patient-a' },
      },
    );
    const firstBody = (await recipientMarks.json()) as {
      data: { message: { read_at: string | null } };
    };
    expect(recipientMarks.status).toBe(200);
    expect(firstBody.data.message.read_at).toBeTruthy();

    const secondCall = await fetch(
      `${baseUrl}/api/v1/messages/${IDS.messageFromClinicianA}/read`,
      {
        method: 'PATCH',
        headers: { Authorization: 'Bearer token-patient-a' },
      },
    );
    const secondBody = (await secondCall.json()) as {
      data: { message: { read_at: string | null } };
    };
    expect(secondCall.status).toBe(200);
    expect(secondBody.data.message.read_at).toBe(firstBody.data.message.read_at);

    const otherThreadTry = await fetch(
      `${baseUrl}/api/v1/messages/${IDS.messageOtherThread}/read`,
      {
        method: 'PATCH',
        headers: { Authorization: 'Bearer token-patient-a' },
      },
    );
    expect(otherThreadTry.status).toBe(404);
  });
});
