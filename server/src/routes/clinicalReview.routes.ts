import { Router } from 'express';
import { getById, updateById } from '../controllers/clinicalReview.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';

export function createClinicalReviewRouter(
  authService: AuthService = defaultAuthService,
): Router {
  const router = Router();
  const { requireAuthenticated } = createAuthMiddleware(authService);

  router.get('/:reviewId', requireAuthenticated, getById);
  router.patch('/:reviewId', requireAuthenticated, updateById);

  return router;
}

const clinicalReviewRouter = createClinicalReviewRouter();

export default clinicalReviewRouter;
