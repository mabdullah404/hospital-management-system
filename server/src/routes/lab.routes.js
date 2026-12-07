import { Router } from 'express';
import {
  getLab,
  getLabs,
  patchLabResults,
  patchLabStatus,
  postLab,
  postLabAttachment,
} from '../controllers/lab.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { uploadLabAttachmentMiddleware } from '../services/fileStorage.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import {
  createLabOrderSchema,
  labIdParamSchema,
  listLabsQuerySchema,
  updateLabResultsSchema,
  updateLabStatusSchema,
} from '../validators/lab.validator.js';

export function createLabRouter() {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/',
    requireRole(ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ query: listLabsQuerySchema }),
    asyncHandler(getLabs)
  );

  router.post(
    '/',
    requireRole(ROLES.DOCTOR),
    validateRequest({ body: createLabOrderSchema }),
    asyncHandler(postLab)
  );

  router.get(
    '/:id',
    requireRole(ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT),
    validateRequest({ params: labIdParamSchema }),
    asyncHandler(getLab)
  );

  router.patch(
    '/:id/status',
    requireRole(ROLES.DOCTOR, ROLES.NURSE),
    validateRequest({ params: labIdParamSchema, body: updateLabStatusSchema }),
    asyncHandler(patchLabStatus)
  );

  router.patch(
    '/:id/results',
    requireRole(ROLES.DOCTOR, ROLES.NURSE),
    validateRequest({ params: labIdParamSchema, body: updateLabResultsSchema }),
    asyncHandler(patchLabResults)
  );

  router.post(
    '/:id/attachments',
    requireRole(ROLES.DOCTOR, ROLES.NURSE),
    validateRequest({ params: labIdParamSchema }),
    uploadLabAttachmentMiddleware,
    asyncHandler(postLabAttachment)
  );

  return router;
}
