import { Router } from 'express';
import {
  getAdmission,
  getAdmissions,
  patchAdmitPatient,
  patchBillingClear,
  patchCancelAdmission,
  patchFinalizeDischarge,
  patchInitiateDischarge,
  patchNursingClear,
  patchStartCare,
  patchTransferBed,
  postAdmission,
} from '../controllers/admission.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  admissionIdParamSchema,
  admitPatientSchema,
  createAdmissionSchema,
  dischargeInitiateSchema,
  listAdmissionsQuerySchema,
  transferBedSchema,
} from '../validators/admission.validator.js';

export function createAdmissionRouter() {
  const router = Router();

  router.use(requireAuth);

  // Decision #5: super_admin denied (403) on all Admission APIs
  router.get(
    '/',
    requireRole(
      ROLES.DOCTOR,
      ROLES.NURSE,
      ROLES.RECEPTIONIST,
      ROLES.ACCOUNTANT,
      ROLES.PATIENT
    ),
    validateRequest({ query: listAdmissionsQuerySchema }),
    asyncHandler(getAdmissions)
  );

  router.post(
    '/',
    requireRole(ROLES.DOCTOR),
    validateRequest({ body: createAdmissionSchema }),
    asyncHandler(postAdmission)
  );

  router.get(
    '/:id',
    requireRole(
      ROLES.DOCTOR,
      ROLES.NURSE,
      ROLES.RECEPTIONIST,
      ROLES.ACCOUNTANT,
      ROLES.PATIENT
    ),
    validateRequest({ params: admissionIdParamSchema }),
    asyncHandler(getAdmission)
  );

  router.patch(
    '/:id/cancel',
    requireRole(ROLES.DOCTOR),
    validateRequest({ params: admissionIdParamSchema }),
    asyncHandler(patchCancelAdmission)
  );

  router.patch(
    '/:id/admit',
    requireRole(ROLES.RECEPTIONIST, ROLES.NURSE),
    validateRequest({ params: admissionIdParamSchema, body: admitPatientSchema }),
    asyncHandler(patchAdmitPatient)
  );

  router.patch(
    '/:id/start-care',
    requireRole(ROLES.NURSE, ROLES.DOCTOR),
    validateRequest({ params: admissionIdParamSchema }),
    asyncHandler(patchStartCare)
  );

  router.patch(
    '/:id/transfer-bed',
    requireRole(ROLES.NURSE, ROLES.RECEPTIONIST),
    validateRequest({ params: admissionIdParamSchema, body: transferBedSchema }),
    asyncHandler(patchTransferBed)
  );

  router.patch(
    '/:id/discharge-initiate',
    requireRole(ROLES.DOCTOR),
    validateRequest({ params: admissionIdParamSchema, body: dischargeInitiateSchema }),
    asyncHandler(patchInitiateDischarge)
  );

  router.patch(
    '/:id/nursing-clear',
    requireRole(ROLES.NURSE),
    validateRequest({ params: admissionIdParamSchema }),
    asyncHandler(patchNursingClear)
  );

  router.patch(
    '/:id/billing-clear',
    requireRole(ROLES.ACCOUNTANT),
    validateRequest({ params: admissionIdParamSchema }),
    asyncHandler(patchBillingClear)
  );

  router.patch(
    '/:id/discharge',
    requireRole(ROLES.RECEPTIONIST, ROLES.NURSE),
    validateRequest({ params: admissionIdParamSchema }),
    asyncHandler(patchFinalizeDischarge)
  );

  return router;
}
