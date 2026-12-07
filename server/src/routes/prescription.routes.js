import { Router } from 'express';
import {
  getPrescription,
  getPrescriptions,
  patchFinalizePrescription,
  patchPrescription,
  postPrescription,
} from '../controllers/prescription.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  createPrescriptionSchema,
  listPrescriptionsQuerySchema,
  patchPrescriptionSchema,
  prescriptionIdParamSchema,
} from '../validators/prescription.validator.js';

export function createPrescriptionRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/',
    requireRole(ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ query: listPrescriptionsQuerySchema }),
    asyncHandler(getPrescriptions)
  );

  router.post(
    '/',
    requireRole(ROLES.DOCTOR),
    validateRequest({ body: createPrescriptionSchema }),
    asyncHandler(postPrescription)
  );

  router.get(
    '/:id',
    requireRole(ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ params: prescriptionIdParamSchema }),
    asyncHandler(getPrescription)
  );

  router.patch(
    '/:id',
    requireRole(ROLES.DOCTOR),
    validateRequest({ params: prescriptionIdParamSchema, body: patchPrescriptionSchema }),
    asyncHandler(patchPrescription)
  );

  router.patch(
    '/:id/finalize',
    requireRole(ROLES.DOCTOR),
    validateRequest({ params: prescriptionIdParamSchema }),
    asyncHandler(patchFinalizePrescription)
  );

  return router;
}
