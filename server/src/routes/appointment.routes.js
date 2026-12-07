import { Router } from 'express';
import {
  getAppointment,
  getAppointments,
  patchAppointment,
  patchAppointmentStatus,
  postAppointment,
} from '../controllers/appointment.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  appointmentIdParamSchema,
  createAppointmentSchema,
  listAppointmentsQuerySchema,
  rescheduleAppointmentSchema,
  transitionAppointmentStatusSchema,
} from '../validators/appointment.validator.js';

export function createAppointmentRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/',
    requireRole(
      ROLES.RECEPTIONIST,
      ROLES.DOCTOR,
      ROLES.NURSE,
      ROLES.PATIENT,
      ROLES.SUPER_ADMIN
    ),
    validateRequest({ query: listAppointmentsQuerySchema }),
    asyncHandler(getAppointments)
  );

  router.post(
    '/',
    requireRole(ROLES.RECEPTIONIST, ROLES.PATIENT),
    validateRequest({ body: createAppointmentSchema }),
    asyncHandler(postAppointment)
  );

  router.get(
    '/:id',
    requireRole(ROLES.RECEPTIONIST, ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ params: appointmentIdParamSchema }),
    asyncHandler(getAppointment)
  );

  router.patch(
    '/:id',
    requireRole(ROLES.RECEPTIONIST, ROLES.PATIENT),
    validateRequest({ params: appointmentIdParamSchema, body: rescheduleAppointmentSchema }),
    asyncHandler(patchAppointment)
  );

  router.patch(
    '/:id/status',
    requireRole(ROLES.RECEPTIONIST, ROLES.NURSE, ROLES.DOCTOR, ROLES.PATIENT),
    validateRequest({
      params: appointmentIdParamSchema,
      body: transitionAppointmentStatusSchema,
    }),
    asyncHandler(patchAppointmentStatus)
  );

  return router;
}
