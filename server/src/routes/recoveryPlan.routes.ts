import { Router } from 'express';
import {
  create,
  getById,
  updateItemCompletion,
} from '../controllers/recoveryPlan.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/authorize.middleware.js';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';

export function createRecoveryPlanRouter(
  authService: AuthService = defaultAuthService,
): Router {
  const router = Router();
  const { requireAuthenticated } = createAuthMiddleware(authService);

  router.post('/', requireAuthenticated, requireRole('clinician'), create);
  router.get('/:planId', requireAuthenticated, getById);
  router.patch(
    '/:planId/items/:itemId/completion',
    requireAuthenticated,
    updateItemCompletion,
  );

  return router;
}

const recoveryPlanRouter = createRecoveryPlanRouter();

export default recoveryPlanRouter;
