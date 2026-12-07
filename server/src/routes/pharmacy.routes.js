import { Router } from 'express';
import {
  getDispenseQueue,
  getMedications,
  patchDispensePrescription,
  patchMedication,
  patchMedicationStock,
  postMedication,
} from '../controllers/pharmacy.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  adjustStockSchema,
  createMedicationSchema,
  dispensePrescriptionSchema,
  dispenseQueueQuerySchema,
  listMedicationsQuerySchema,
  medicationIdParamSchema,
  prescriptionIdParamSchema,
  updateMedicationSchema,
} from '../validators/pharmacy.validator.js';

export function createPharmacyRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/medications',
    requireRole(ROLES.SUPER_ADMIN, ROLES.DOCTOR, ROLES.NURSE, ROLES.ACCOUNTANT),
    validateRequest({ query: listMedicationsQuerySchema }),
    asyncHandler(getMedications)
  );

  router.post(
    '/medications',
    requireRole(ROLES.SUPER_ADMIN),
    validateRequest({ body: createMedicationSchema }),
    asyncHandler(postMedication)
  );

  router.patch(
    '/medications/:id',
    requireRole(ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT),
    validateRequest({ params: medicationIdParamSchema, body: updateMedicationSchema }),
    asyncHandler(patchMedication)
  );

  router.patch(
    '/medications/:id/stock',
    requireRole(ROLES.SUPER_ADMIN, ROLES.NURSE),
    validateRequest({ params: medicationIdParamSchema, body: adjustStockSchema }),
    asyncHandler(patchMedicationStock)
  );

  router.get(
    '/dispense-queue',
    requireRole(ROLES.NURSE, ROLES.DOCTOR),
    validateRequest({ query: dispenseQueueQuerySchema }),
    asyncHandler(getDispenseQueue)
  );

  router.patch(
    '/prescriptions/:id/dispense',
    requireRole(ROLES.NURSE, ROLES.DOCTOR),
    validateRequest({ params: prescriptionIdParamSchema, body: dispensePrescriptionSchema }),
    asyncHandler(patchDispensePrescription)
  );

  return router;
}
