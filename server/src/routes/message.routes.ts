import { Router } from 'express';
import { markRead } from '../controllers/message.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';

export function createMessageRouter(
  authService: AuthService = defaultAuthService,
): Router {
  const router = Router();
  const { requireAuthenticated } = createAuthMiddleware(authService);

  router.patch('/:messageId/read', requireAuthenticated, markRead);

  return router;
}

const messageRouter = createMessageRouter();

export default messageRouter;
