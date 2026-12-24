import { Router } from 'express';
import { getById } from '../controllers/checkIn.controller.js';
import { updateCheckInStatus } from '../controllers/clinicalReview.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';

export function createCheckInRouter(
  authService: AuthService = defaultAuthService,
): Router {
  const router = Router();
  const { requireAuthenticated } = createAuthMiddleware(authService);

  router.get('/:checkInId', requireAuthenticated, getById);
  router.patch('/:checkInId/review-status', requireAuthenticated, updateCheckInStatus);

  return router;
}

const checkInRouter = createCheckInRouter();

export default checkInRouter;
