import type { NextFunction, Request, Response } from 'express';
import {
  loginSchema,
  registerPatientSchema,
} from '../schemas/auth.schemas.js';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/ApiResponse.js';

export function createAuthController(authService: AuthService = defaultAuthService) {
  /**
   * POST /api/v1/auth/register
   * Public patient-only registration. Rejects clinician/caregiver roles with 403.
   */
  async function register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // Explicitly block any non-patient role claim early before validating other details.
      const rawRole =
        req.body && typeof req.body === 'object' ? (req.body as { role?: unknown }).role : undefined;
      if (rawRole !== undefined && (typeof rawRole !== 'string' || rawRole.trim().toLowerCase() !== 'patient')) {
        throw ApiError.forbidden(
          'Public self-registration is permitted for patients only. Clinician and caregiver accounts require authorized provisioning.',
          'SELF_REGISTRATION_ROLE_FORBIDDEN',
        );
      }

      const input = registerPatientSchema.parse(req.body);
      const result = await authService.registerPatient(input);

      sendSuccess(
        res,
        201,
        result,
        result.requiresEmailConfirmation
          ? 'Registration successful. Please confirm your email address before signing in.'
          : 'Patient account registered successfully.',
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/login
   * Authenticates via Supabase Auth without logging credentials or tokens.
   */
  async function login(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = loginSchema.parse(req.body);
      const result = await authService.loginUser(input);

      sendSuccess(res, 200, result, 'Signed in successfully.');
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/auth/logout
   * Revokes the current user's Supabase session.
   */
  async function logout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.supabase) {
        throw ApiError.unauthorized('Authentication is required.', 'MISSING_AUTH_TOKEN');
      }

      await authService.logoutUser(req.supabase);
      sendSuccess(res, 200, { signedOut: true }, 'Signed out successfully.');
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/auth/me
   * Returns the authenticated user's profile and database-verified role only.
   */
  function me(req: Request, res: Response, next: NextFunction): void {
    try {
      if (!req.authUser) {
        throw ApiError.unauthorized('Authentication is required.', 'MISSING_AUTH_TOKEN');
      }

      const profile = authService.getPublicProfileSummary(req.authUser);
      sendSuccess(res, 200, { user: profile }, 'Authenticated profile retrieved.');
    } catch (error) {
      next(error);
    }
  }

  return { register, login, logout, me };
}

export const defaultAuthController = createAuthController();
