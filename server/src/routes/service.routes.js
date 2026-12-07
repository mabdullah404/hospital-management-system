import { Router } from 'express';
import { getServices, patchService, postService } from '../controllers/service.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  createServiceSchema,
  listServicesQuerySchema,
  serviceIdParamSchema,
  updateServiceSchema,
} from '../validators/service.validator.js';

export function createServiceRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/',
    requireRole(
      ROLES.SUPER_ADMIN,
      ROLES.ACCOUNTANT,
      ROLES.RECEPTIONIST,
      ROLES.DOCTOR,
      ROLES.NURSE
    ),
    validateRequest({ query: listServicesQuerySchema }),
    asyncHandler(getServices)
  );

  router.post(
    '/',
    requireRole(ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT),
    validateRequest({ body: createServiceSchema }),
    asyncHandler(postService)
  );

  router.patch(
    '/:id',
    requireRole(ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT),
    validateRequest({ params: serviceIdParamSchema, body: updateServiceSchema }),
    asyncHandler(patchService)
  );

  return router;
}
