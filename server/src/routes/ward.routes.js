import { Router } from 'express';
import {
  getWardsAndBeds,
  patchBedStatus,
  patchWard,
  postBed,
  postWard,
} from '../controllers/ward.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  bedIdParamSchema,
  createBedSchema,
  createWardSchema,
  listWardBedsQuerySchema,
  updateBedStatusSchema,
  updateWardSchema,
  wardIdParamSchema,
} from '../validators/ward.validator.js';

export function createWardRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/beds',
    requireRole(
      ROLES.SUPER_ADMIN,
      ROLES.DOCTOR,
      ROLES.NURSE,
      ROLES.RECEPTIONIST,
      ROLES.ACCOUNTANT
    ),
    validateRequest({ query: listWardBedsQuerySchema }),
    asyncHandler(getWardsAndBeds)
  );

  router.post(
    '/',
    requireRole(ROLES.SUPER_ADMIN),
    validateRequest({ body: createWardSchema }),
    asyncHandler(postWard)
  );

  router.patch(
    '/:id',
    requireRole(ROLES.SUPER_ADMIN),
    validateRequest({ params: wardIdParamSchema, body: updateWardSchema }),
    asyncHandler(patchWard)
  );

  router.post(
    '/:id/beds',
    requireRole(ROLES.SUPER_ADMIN),
    validateRequest({ params: wardIdParamSchema, body: createBedSchema }),
    asyncHandler(postBed)
  );

  router.patch(
    '/beds/:bedId/status',
    requireRole(ROLES.SUPER_ADMIN, ROLES.NURSE),
    validateRequest({ params: bedIdParamSchema, body: updateBedStatusSchema }),
    asyncHandler(patchBedStatus)
  );

  return router;
}
