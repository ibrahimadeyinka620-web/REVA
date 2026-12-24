import { Router } from 'express';
import { getById, updateStatus } from '../controllers/appointment.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';

export function createAppointmentRouter(
  authService: AuthService = defaultAuthService,
): Router {
  const router = Router();
  const { requireAuthenticated } = createAuthMiddleware(authService);

  router.get('/:appointmentId', requireAuthenticated, getById);
  router.patch('/:appointmentId/status', requireAuthenticated, updateStatus);

  return router;
}

const appointmentRouter = createAppointmentRouter();

export default appointmentRouter;
