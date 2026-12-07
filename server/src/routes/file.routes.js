import { Router } from 'express';
import { downloadFile } from '../controllers/file.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import { fileIdParamSchema } from '../validators/file.validator.js';

export function createFileRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/:fileId',
    requireRole(ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ params: fileIdParamSchema }),
    asyncHandler(downloadFile)
  );

  return router;
}
