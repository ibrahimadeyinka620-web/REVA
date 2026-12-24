import type { NextFunction, Request, Response } from 'express';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Extracts a Bearer JWT strictly from the Authorization header.
 * Rejects missing, empty, or malformed headers without exposing raw token values.
 */
export function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader) {
    throw ApiError.unauthorized('Authorization Bearer token is required.', 'MISSING_AUTH_TOKEN');
  }

  const parts = authorizationHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    throw ApiError.unauthorized(
      'Authorization header must use the format: Bearer <token>.',
      'INVALID_AUTH_HEADER',
    );
  }

  return parts[1];
}

export function createAuthMiddleware(authService: AuthService = defaultAuthService) {
  /**
   * Verifies the Bearer JWT via Supabase Auth and attaches the trusted user identity
   * and user-scoped Supabase client to req. Never trusts roles or user IDs in req.body.
   */
  async function requireAuthenticated(
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const token = extractBearerToken(req.header('Authorization'));
      const { authUser, supabase } = await authService.resolveAuthenticatedUser(token);

      req.authUser = authUser;
      req.accessToken = token;
      req.supabase = supabase;
      next();
    } catch (error) {
      next(error);
    }
  }

  return { requireAuthenticated };
}

export const { requireAuthenticated } = createAuthMiddleware();
