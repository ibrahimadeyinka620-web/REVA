import { Router } from 'express';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';
import { createAppointmentRouter } from './appointment.routes.js';
import { createAuthRouter } from './auth.routes.js';
import { createCheckInRouter } from './checkIn.routes.js';
import { createClinicalReviewRouter } from './clinicalReview.routes.js';
import healthRouter from './health.routes.js';
import { createMedicationPlanRouter } from './medicationPlan.routes.js';
import { createMessageRouter } from './message.routes.js';
import { createPatientClinicalRouter } from './patientClinical.routes.js';
import { createRecoveryPlanRouter } from './recoveryPlan.routes.js';

export function createApiRouter(authService: AuthService = defaultAuthService): Router {
  const router = Router();

  router.use('/health', healthRouter);
  router.use('/auth', createAuthRouter(authService));
  router.use('/patients', createPatientClinicalRouter(authService));
  router.use('/recovery-plans', createRecoveryPlanRouter(authService));
  router.use('/check-ins', createCheckInRouter(authService));
  router.use('/medication-plans', createMedicationPlanRouter(authService));
  router.use('/appointments', createAppointmentRouter(authService));
  router.use('/clinical-reviews', createClinicalReviewRouter(authService));
  router.use('/messages', createMessageRouter(authService));

  return router;
}

const apiRouter = createApiRouter();

export default apiRouter;
