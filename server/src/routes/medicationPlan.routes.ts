import { Router } from 'express';
import { getPlanById } from '../controllers/medication.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';

export function createMedicationPlanRouter(
  authService: AuthService = defaultAuthService,
): Router {
  const router = Router();
  const { requireAuthenticated } = createAuthMiddleware(authService);

  router.get('/:medicationPlanId', requireAuthenticated, getPlanById);

  return router;
}

const medicationPlanRouter = createMedicationPlanRouter();

export default medicationPlanRouter;
