import { Router } from 'express';
import {
  getEncounter,
  getEncounters,
  patchEncounter,
  patchFinalizeEncounter,
  postEncounter,
  postEncounterAddendum,
} from '../controllers/encounter.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  addAddendumSchema,
  createEncounterSchema,
  encounterIdParamSchema,
  finalizeEncounterSchema,
  listEncountersQuerySchema,
  patchEncounterSchema,
} from '../validators/encounter.validator.js';

export function createEncounterRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/',
    requireRole(ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ query: listEncountersQuerySchema }),
    asyncHandler(getEncounters)
  );

  router.post(
    '/',
    requireRole(ROLES.DOCTOR),
    validateRequest({ body: createEncounterSchema }),
    asyncHandler(postEncounter)
  );

  router.get(
    '/:id',
    requireRole(ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ params: encounterIdParamSchema }),
    asyncHandler(getEncounter)
  );

  router.patch(
    '/:id',
    requireRole(ROLES.DOCTOR),
    validateRequest({ params: encounterIdParamSchema, body: patchEncounterSchema }),
    asyncHandler(patchEncounter)
  );

  router.patch(
    '/:id/finalize',
    requireRole(ROLES.DOCTOR),
    validateRequest({ params: encounterIdParamSchema, body: finalizeEncounterSchema }),
    asyncHandler(patchFinalizeEncounter)
  );

  router.post(
    '/:id/addendums',
    requireRole(ROLES.DOCTOR),
    validateRequest({ params: encounterIdParamSchema, body: addAddendumSchema }),
    asyncHandler(postEncounterAddendum)
  );

  return router;
}
