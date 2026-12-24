import 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, UserRole } from './database.types.js';

export interface AuthenticatedUser {
  id: string;
  email: string | null;
  fullName: string;
  role: UserRole;
  avatarUrl: string | null;
  emailConfirmed: boolean;
  patientId?: string;
  clinicianId?: string;
  caregiverId?: string;
}

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      authUser?: AuthenticatedUser;
      accessToken?: string;
      supabase?: SupabaseClient<Database>;
    }
  }
}
