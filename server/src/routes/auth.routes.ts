import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';

export function createAuthRouter(authService: AuthService = defaultAuthService): Router {
  const router = Router();
  const authController = createAuthController(authService);
  const { requireAuthenticated } = createAuthMiddleware(authService);

  router.post('/register', authController.register);
  router.post('/login', authController.login);
  router.post('/logout', requireAuthenticated, authController.logout);
  router.get('/me', requireAuthenticated, authController.me);

  return router;
}

const authRouter = createAuthRouter();

export default authRouter;
