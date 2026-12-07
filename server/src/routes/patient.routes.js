import { Router } from 'express';
import {
  getMyPatientRecord,
  getPatient,
  getPatientEmr,
  getPatients,
  patchMyPatientRecord,
  patchPatient,
  postPatient,
} from '../controllers/patient.controller.js';
import { getPatientVitals } from '../controllers/vitals.controller.js';
import { listVitalsQuerySchema, vitalsPatientIdParamSchema } from '../validators/vitals.validator.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  createPatientSchema,
  listPatientsQuerySchema,
  patchPatientSchema,
  patientIdParamSchema,
  updateSelfPatientSchema,
} from '../validators/patient.validator.js';

export function createPatientRouter() {
  const router = Router();

  router.use(requireAuth);

  // Patient self-service endpoints must be declared before '/:id'
  router.get('/me', requireRole(ROLES.PATIENT), asyncHandler(getMyPatientRecord));
  router.patch(
    '/me',
    requireRole(ROLES.PATIENT),
    validateRequest({ body: updateSelfPatientSchema }),
    asyncHandler(patchMyPatientRecord)
  );

  // Facility Patient Directory & Search
  router.get(
    '/',
    requireRole(
      ROLES.RECEPTIONIST,
      ROLES.DOCTOR,
      ROLES.NURSE,
      ROLES.ACCOUNTANT,
      ROLES.SUPER_ADMIN
    ),
    validateRequest({ query: listPatientsQuerySchema }),
    asyncHandler(getPatients)
  );

  // Patient Registration (with optional portal account provisioning)
  router.post(
    '/',
    requireRole(ROLES.RECEPTIONIST, ROLES.SUPER_ADMIN),
    validateRequest({ body: createPatientSchema }),
    asyncHandler(postPatient)
  );

  // Clinical Vitals History & Consolidated EMR (TD-03)
  router.get(
    '/:patientId/vitals',
    requireRole(ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ params: vitalsPatientIdParamSchema, query: listVitalsQuerySchema }),
    asyncHandler(getPatientVitals)
  );

  router.get(
    '/:id/emr',
    requireRole(ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ params: patientIdParamSchema }),
    asyncHandler(getPatientEmr)
  );

  // Patient Details (role-projected & ownership/assignment-scoped; per 07-api-documentation §3.4)
  router.get(
    '/:id',
    requireRole(
      ROLES.RECEPTIONIST,
      ROLES.DOCTOR,
      ROLES.NURSE,
      ROLES.ACCOUNTANT,
      ROLES.PATIENT
    ),
    validateRequest({ params: patientIdParamSchema }),
    asyncHandler(getPatient)
  );

  // Update Patient Demographics (Receptionist) or Clinical Bg (Doctor/Nurse) per 07 §3.5
  router.patch(
    '/:id',
    requireRole(ROLES.RECEPTIONIST, ROLES.DOCTOR, ROLES.NURSE),
    validateRequest({ params: patientIdParamSchema, body: patchPatientSchema }),
    asyncHandler(patchPatient)
  );

  return router;
}
