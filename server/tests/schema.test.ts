import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Database } from '../src/types/database.types.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(currentDir, '../supabase/migrations');

const schemaSql = fs.readFileSync(
  path.join(migrationsDir, '20261224000100_init_reva_schema.sql'),
  'utf8',
);
const rlsSql = fs.readFileSync(
  path.join(migrationsDir, '20261224000200_enable_rls_and_policies.sql'),
  'utf8',
);

const REQUIRED_TABLES: Array<keyof Database['public']['Tables']> = [
  'profiles',
  'patients',
  'clinicians',
  'caregivers',
  'care_team_assignments',
  'caregiver_consents',
  'recovery_plans',
  'recovery_plan_items',
  'daily_checkins',
  'medication_plans',
  'medication_logs',
  'appointments',
  'clinical_reviews',
  'patient_clinician_messages',
  'audit_logs',
];

describe('REVA Stage 2 SQL migrations (static validation only — not live DB)', () => {
  it('defines all 15 required tables in the initial schema migration', () => {
    for (const table of REQUIRED_TABLES) {
      expect(schemaSql).toMatch(new RegExp(`CREATE TABLE public\\.${table}\\b`));
    }
  });

  it('enables Row Level Security on all 15 tables', () => {
    for (const table of REQUIRED_TABLES) {
      expect(rlsSql).toMatch(
        new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`),
      );
    }
  });

  it('enforces core database safety constraints and prevents fake users/passwords', () => {
    // Profiles references auth.users and contains no password column
    expect(schemaSql).toMatch(/id uuid PRIMARY KEY REFERENCES auth\.users\(id\)/);
    expect(schemaSql).not.toMatch(/\bpassword\b/i);
    expect(schemaSql).not.toMatch(/INSERT INTO auth\.users/i);

    // Pain score constrained 0..10
    expect(schemaSql).toMatch(/CHECK \(pain_score >= 0 AND pain_score <= 10\)/);

    // Duplicate active care team assignments prevented
    expect(schemaSql).toMatch(
      /CREATE UNIQUE INDEX uq_care_team_assignments_active_pair[\s\S]*?WHERE status = 'active'/,
    );

    // Revocable caregiver consent invariant
    expect(schemaSql).toMatch(/status = 'revoked' AND revoked_at IS NOT NULL/);

    // No hardcoded Supabase keys or secrets
    const combined = `${schemaSql}\n${rlsSql}`;
    expect(combined).not.toMatch(/eyJ[a-zA-Z0-9_-]{10,}/);
    expect(combined).not.toMatch(/service_role.*=/i);
  });

  it('locks search_path on every SECURITY DEFINER helper and protects roles & audit logs', () => {
    const rlsSqlWithoutComments = rlsSql.replace(/--.*$/gm, '');
    const securityDefinerBlocks = rlsSqlWithoutComments.split('SECURITY DEFINER').slice(1);
    expect(securityDefinerBlocks.length).toBe(8);
    for (const block of securityDefinerBlocks) {
      const header = block.slice(0, 120);
      expect(header).toMatch(/SET search_path\s*=/i);
    }

    // Role escalation prevention
    expect(rlsSql).toMatch(/profiles_insert_patient_self_only/);
    expect(rlsSql).toMatch(/trg_profiles_prevent_role_change/);

    // Instruction and prescription protection
    expect(rlsSql).toMatch(/trg_recovery_plan_items_protect_instructions/);
    expect(rlsSql).toMatch(/trg_messages_protect_immutability/);

    // Append-only audit logs
    expect(rlsSql).toMatch(/trg_audit_logs_append_only/);
    expect(rlsSql).toMatch(
      /REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON TABLE public\.audit_logs FROM authenticated;/,
    );
  });

  it('has balanced BEGIN/COMMIT transactions in both migration files', () => {
    for (const sql of [schemaSql, rlsSql]) {
      expect(sql).toMatch(/^[\s\S]*\bBEGIN;/);
      expect(sql).toMatch(/\bCOMMIT;\s*$/);
    }
  });
});
