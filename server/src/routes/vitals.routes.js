import { Router } from 'express';
import { postVitals } from '../controllers/vitals.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import { createVitalsSchema } from '../validators/vitals.validator.js';

export function createVitalsRouter() {
  const router = Router();

  router.use(requireAuth);

  router.post(
    '/',
    requireRole(ROLES.NURSE, ROLES.DOCTOR),
    validateRequest({ body: createVitalsSchema }),
    asyncHandler(postVitals)
  );

  return router;
}
