import { Router } from 'express';
import {
  postAppointmentAssistant,
  postHospitalAnalytics,
  postNotesSummary,
  postPrescriptionExplanation,
  postReportSummary,
} from '../controllers/ai.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { createAiRateLimiter } from '../middlewares/rateLimiter.js';
import { validateRequest } from '../middlewares/validate.js';
import { ROLES } from '../utils/constants.js';
import {
  appointmentAssistantBodySchema,
  hospitalAnalyticsBodySchema,
  notesSummaryBodySchema,
  prescriptionExplanationBodySchema,
  reportSummaryBodySchema,
} from '../validators/ai.validator.js';

export function createAiRouter() {
  const router = Router();
  const aiRateLimiter = createAiRateLimiter();

  router.use(requireAuth);
  router.use(aiRateLimiter);

  router.post(
    '/report-summary',
    requireRole(ROLES.DOCTOR),
    validateRequest({ body: reportSummaryBodySchema }),
    postReportSummary
  );

  router.post(
    '/notes-summary',
    requireRole(ROLES.DOCTOR),
    validateRequest({ body: notesSummaryBodySchema }),
    postNotesSummary
  );

  router.post(
    '/prescription-explanation',
    requireRole(ROLES.DOCTOR, ROLES.PATIENT),
    validateRequest({ body: prescriptionExplanationBodySchema }),
    postPrescriptionExplanation
  );

  router.post(
    '/appointment-assistant',
    requireRole(ROLES.PATIENT, ROLES.RECEPTIONIST),
    validateRequest({ body: appointmentAssistantBodySchema }),
    postAppointmentAssistant
  );

  router.post(
    '/hospital-analytics',
    requireRole(ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT),
    validateRequest({ body: hospitalAnalyticsBodySchema }),
    postHospitalAnalytics
  );

  return router;
}
