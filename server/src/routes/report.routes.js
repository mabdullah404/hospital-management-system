import { Router } from 'express';
import {
  getAdminOverviewReport,
  getAppointmentUtilizationReport,
  getFinancialSummaryReport,
  getSecurityAuditLogsReport,
} from '../controllers/report.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  appointmentReportQuerySchema,
  auditLogsQuerySchema,
  financialReportQuerySchema,
} from '../validators/report.validator.js';

export function createReportRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/admin-overview',
    requireRole(ROLES.SUPER_ADMIN),
    asyncHandler(getAdminOverviewReport)
  );

  router.get(
    '/financial',
    requireRole(ROLES.ACCOUNTANT, ROLES.SUPER_ADMIN),
    validateRequest({ query: financialReportQuerySchema }),
    asyncHandler(getFinancialSummaryReport)
  );

  router.get(
    '/appointments',
    requireRole(ROLES.SUPER_ADMIN, ROLES.RECEPTIONIST, ROLES.DOCTOR),
    validateRequest({ query: appointmentReportQuerySchema }),
    asyncHandler(getAppointmentUtilizationReport)
  );

  router.get(
    '/audit-logs',
    requireRole(ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT),
    validateRequest({ query: auditLogsQuerySchema }),
    asyncHandler(getSecurityAuditLogsReport)
  );

  return router;
}
