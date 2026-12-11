import { Router } from 'express';
import {
  getDoctor,
  getDoctorAvailabilityHandler,
  getDoctors,
  getPublicDoctor,
  getPublicDoctors,
  patchDoctor,
  postDoctor,
  putDoctorSchedule,
} from '../controllers/doctor.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLE_LIST, ROLES } from '../utils/constants.js';
import {
  createDoctorSchema,
  doctorAvailabilityQuerySchema,
  doctorIdParamSchema,
  listDoctorsQuerySchema,
  listPublicDoctorsQuerySchema,
  patchDoctorSchema,
  updateDoctorScheduleSchema,
} from '../validators/doctor.validator.js';

export function createDoctorRouter() {
  const router = Router();

  // Public Doctor Directory (must precede requireAuth)
  router.get(
    '/public',
    validateRequest({ query: listPublicDoctorsQuerySchema }),
    asyncHandler(getPublicDoctors)
  );

  router.get(
    '/public/:id',
    validateRequest({ params: doctorIdParamSchema }),
    asyncHandler(getPublicDoctor)
  );

  // Authenticated Doctor routes
  router.use(requireAuth);

  router.get(
    '/',
    requireRole(...ROLE_LIST),
    validateRequest({ query: listDoctorsQuerySchema }),
    asyncHandler(getDoctors)
  );

  router.get(
    '/:id/availability',
    requireRole(...ROLE_LIST),
    validateRequest({ params: doctorIdParamSchema, query: doctorAvailabilityQuerySchema }),
    asyncHandler(getDoctorAvailabilityHandler)
  );

  router.get(
    '/:id',
    requireRole(...ROLE_LIST),
    validateRequest({ params: doctorIdParamSchema }),
    asyncHandler(getDoctor)
  );

  router.post(
    '/',
    requireRole(ROLES.SUPER_ADMIN),
    validateRequest({ body: createDoctorSchema }),
    asyncHandler(postDoctor)
  );

  router.patch(
    '/:id',
    requireRole(ROLES.SUPER_ADMIN),
    validateRequest({ params: doctorIdParamSchema, body: patchDoctorSchema }),
    asyncHandler(patchDoctor)
  );

  router.put(
    '/:id/schedule',
    requireRole(ROLES.SUPER_ADMIN, ROLES.DOCTOR),
    validateRequest({ params: doctorIdParamSchema, body: updateDoctorScheduleSchema }),
    asyncHandler(putDoctorSchedule)
  );

  return router;
}
