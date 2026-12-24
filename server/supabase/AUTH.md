# REVA Authentication & Authorization Architecture (Stage 3)

> **Status:** Foundation implemented with dependency-injectable Supabase clients and verified via **mocked unit/integration tests only**. Live Supabase authentication has **not** been tested yet.

## 1. Supabase Client Isolation

Defined in `server/src/config/supabase.ts`:

| Factory | Key Used | RLS Behavior | Permitted Use |
| --- | --- | --- | --- |
| `createPublicSupabaseClient()` | `SUPABASE_ANON_KEY` | Enforced | Stateless `signUp` and `signInWithPassword` calls |
| `createUserSupabaseClient(accessToken)` | `SUPABASE_ANON_KEY` + caller `Authorization: Bearer <JWT>` | Enforced under caller identity | Token verification (`auth.getUser`), logout, profile/role lookup, and **all routine user data reads/writes** |
| `createAdminSupabaseClient()` | `SUPABASE_SERVICE_ROLE_KEY` | **Bypassed** | Strictly isolated server-side administrative workflows (initial profile provisioning when email confirmation withholds a session JWT, compensating rollback on failed registration, trusted clinician/caregiver onboarding, and `audit_logs`) |

- `SUPABASE_SERVICE_ROLE_KEY` is never exposed to frontend code or `VITE_*` variables.
- All three clients disable persistent sessions and automatic token refresh (`persistSession: false`, `autoRefreshToken: false`, `detectSessionInUrl: false`) for stateless Express request handling.

---

## 2. Authentication Flow & Endpoints

| Method & Path | Auth | Behavior |
| --- | --- | --- |
| `POST /api/v1/auth/register` | Public | **Patient-only** self-registration. Validates input with strict Zod schema. Explicitly rejects non-`patient` `role` claims with `403 SELF_REGISTRATION_ROLE_FORBIDDEN` before calling Supabase Auth. Hardcodes `role = 'patient'`. Handles email-confirmation-enabled projects (`requiresEmailConfirmation: true`, `session: null`). |
| `POST /api/v1/auth/login` | Public | Authenticates with Supabase Auth (`signInWithPassword`), loads trusted `profiles` row + role sub-profile ID via user-scoped client, and returns consistent user + session summary without logging passwords or tokens. |
| `POST /api/v1/auth/logout` | Bearer JWT | Revokes the caller's current Supabase session via `userClient.auth.signOut({ scope: 'local' })`. |
| `GET /api/v1/auth/me` | Bearer JWT | Returns safe profile details and database-verified role (`id`, `email`, `fullName`, `role`, `avatarUrl`, `emailConfirmed`, and `patientId` / `clinicianId` / `caregiverId`). Never returns tokens or administrative fields. |

---

## 3. Patient Profile Provisioning Strategy

REVA uses **controlled backend provisioning with compensating rollback** (rather than trusting client-supplied metadata):

1. `auth.signUp()` creates the `auth.users` account without putting any privileged role into `user_metadata` or `app_metadata`.
2. If Supabase returns a session JWT immediately (email confirmation disabled), the backend creates `public.profiles` (`role = 'patient'`) and `public.patients` using the **user-scoped client** so PostgreSQL RLS policies (`profiles_insert_patient_self_only` and `patients_insert_self`) enforce patient-only creation.
3. If Supabase requires email confirmation (`session === null`), the backend provisions `public.profiles` (`role = 'patient'`) and `public.patients` using the restricted admin client so the confirmed user has a ready profile on first sign-in.
4. If either `profiles` or `patients` creation fails, a compensating rollback deletes any partial `profiles` row and calls `auth.admin.deleteUser(userId)` via the admin client to prevent orphaned Auth accounts.

### Why Clinician & Caregiver Accounts Are Excluded
- **Clinicians:** Must be created through a trusted administrative/hospital-verification workflow using server-side `service_role` credentials (never public registration).
- **Caregivers:** Must be provisioned/linked through a verified patient-consent invitation workflow; read access depends strictly on an active, non-revoked `caregiver_consents` row with matching permission flags.

---

## 4. Reusable Authorization Middleware

Defined in `server/src/middleware/auth.middleware.ts` and `server/src/middleware/authorize.middleware.ts`:

- `requireAuthenticated`: Extracts `Authorization: Bearer <token>`, verifies via `auth.getUser(token)` (never trusts local decoding or `req.body` IDs/roles), maps expired tokens (`401 TOKEN_EXPIRED`) vs invalid tokens (`401 INVALID_TOKEN`), loads `profiles` + sub-profile ID under the user-scoped client, and attaches `req.authUser`, `req.accessToken`, and `req.supabase`.
- `requireRole(...allowedRoles)`: Verifies `req.authUser.role` from the database matches an allowed role (`403 INSUFFICIENT_ROLE`).
- `requirePatientOwnership(getPatientId?)`: Validates patient UUID, confirms `role === 'patient'`, and queries `public.patients` (`id` + `profile_id = req.authUser.id`) under the caller's user-scoped client.
- `requireActiveClinicianAssignment(getPatientId?)`: Validates patient UUID, confirms `role === 'clinician'`, and queries `public.care_team_assignments` for `status = 'active'` and `ended_at IS NULL`.
- `requireActiveCaregiverConsent({ getPatientId?, requiredPermission? })`: Validates patient UUID, confirms `role === 'caregiver'`, and queries `public.caregiver_consents` for `status = 'active'`, `revoked_at IS NULL`, and (when specified) `permissions[requiredPermission] === true`.

---

## 5. Known Limitations Before Production
- Mocked Vitest tests verify middleware, routing, validation, and rollback logic only; they do **not** verify live Supabase JWT signing, email confirmation delivery, or PostgreSQL RLS enforcement.
- Rate limiting (e.g., on `/auth/login` and `/auth/register`) and CAPTCHA/bot protection should be added before public exposure.
- Consider adding a dedicated PostgreSQL `SECURITY DEFINER` RPC or Auth hook in a future migration if atomic `auth.users` + `profiles` + `patients` creation inside a single database transaction is desired.
- Refresh token rotation/endpoint (`POST /api/v1/auth/refresh`) and password reset flows are not implemented yet.
- Clinician onboarding and caregiver invitation endpoints are intentionally deferred until Stage 4+.
