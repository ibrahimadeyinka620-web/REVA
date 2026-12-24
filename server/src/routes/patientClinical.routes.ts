import { Router } from 'express';
import {
  createForPatient as createAppointmentForPatient,
  listByPatient as listAppointmentsByPatient,
} from '../controllers/appointment.controller.js';
import {
  createForPatient as createCheckInForPatient,
  listByPatient as listCheckInsByPatient,
} from '../controllers/checkIn.controller.js';
import {
  createForPatient as createClinicalReviewForPatient,
  listByPatient as listClinicalReviewsByPatient,
} from '../controllers/clinicalReview.controller.js';
import {
  listByPatient as listMessagesByPatient,
  sendForPatient as sendMessageForPatient,
} from '../controllers/message.controller.js';
import {
  createLogForPatient as createMedicationLogForPatient,
  createPlanForPatient as createMedicationPlanForPatient,
  listLogsByPatient as listMedicationLogsByPatient,
  listPlansByPatient as listMedicationPlansByPatient,
} from '../controllers/medication.controller.js';
import { listByPatient as listRecoveryPlansByPatient } from '../controllers/recoveryPlan.controller.js';
import { createAuthMiddleware } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/authorize.middleware.js';
import {
  defaultAuthService,
  type AuthService,
} from '../services/auth.service.js';

export function createPatientClinicalRouter(
  authService: AuthService = defaultAuthService,
): Router {
  const router = Router();
  const { requireAuthenticated } = createAuthMiddleware(authService);

  router.get('/:patientId/recovery-plans', requireAuthenticated, listRecoveryPlansByPatient);
  router.post('/:patientId/check-ins', requireAuthenticated, createCheckInForPatient);
  router.get('/:patientId/check-ins', requireAuthenticated, listCheckInsByPatient);

  router.get('/:patientId/medication-plans', requireAuthenticated, listMedicationPlansByPatient);
  router.post(
    '/:patientId/medication-plans',
    requireAuthenticated,
    requireRole('clinician'),
    createMedicationPlanForPatient,
  );
  router.post('/:patientId/medication-logs', requireAuthenticated, createMedicationLogForPatient);
  router.get('/:patientId/medication-logs', requireAuthenticated, listMedicationLogsByPatient);

  router.get('/:patientId/appointments', requireAuthenticated, listAppointmentsByPatient);
  router.post(
    '/:patientId/appointments',
    requireAuthenticated,
    requireRole('clinician'),
    createAppointmentForPatient,
  );

  router.get('/:patientId/clinical-reviews', requireAuthenticated, listClinicalReviewsByPatient);
  router.post(
    '/:patientId/clinical-reviews',
    requireAuthenticated,
    requireRole('clinician'),
    createClinicalReviewForPatient,
  );

  router.get('/:patientId/messages', requireAuthenticated, listMessagesByPatient);
  router.post('/:patientId/messages', requireAuthenticated, sendMessageForPatient);

  return router;
}

const patientClinicalRouter = createPatientClinicalRouter();

export default patientClinicalRouter;
