import { Router } from 'express';
import { getPublicSettings, getSettings, patchSettings } from '../controllers/settings.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import { updateSettingsSchema } from '../validators/settings.validator.js';

export function createSettingsRouter() {
  const router = Router();

  router.get('/public', asyncHandler(getPublicSettings));

  router.use(requireAuth);

  router.get('/', asyncHandler(getSettings));

  router.patch(
    '/',
    requireRole(ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT),
    validateRequest({ body: updateSettingsSchema }),
    asyncHandler(patchSettings)
  );

  return router;
}
