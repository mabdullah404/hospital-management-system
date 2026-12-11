import { Router } from 'express';
import multer from 'multer';
import { getMe, getMyActivity, updateMe, uploadAvatar } from '../controllers/auth.controller.js';
import {
  deleteUser,
  getUser,
  getUsers,
  patchUser,
  patchUserPermissions,
  patchUserRole,
  patchUserStatus,
  postUser,
} from '../controllers/user.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLES } from '../utils/constants.js';
import { updateProfileSchema } from '../validators/auth.validator.js';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserPermissionsSchema,
  updateUserRoleSchema,
  updateUserSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from '../validators/user.validator.js';

export function createUserRouter() {
  const router = Router();
  const avatarUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024 },
  });

  router.use(requireAuth);

  // Self-service safe profile endpoints (all authenticated roles)
  router.get('/me', asyncHandler(getMe));
  router.get('/me/activity', asyncHandler(getMyActivity));
  router.patch(
    '/me',
    validateRequest({ body: updateProfileSchema }),
    asyncHandler(updateMe)
  );
  router.post(
    '/me/avatar',
    avatarUpload.single('avatar'),
    asyncHandler(uploadAvatar)
  );

  // Super Admin User & Staff Management CRUD
  router.use(requireRole(ROLES.SUPER_ADMIN));

  router.get(
    '/',
    validateRequest({ query: listUsersQuerySchema }),
    asyncHandler(getUsers)
  );

  router.post(
    '/',
    validateRequest({ body: createUserSchema }),
    asyncHandler(postUser)
  );

  router.get(
    '/:id',
    validateRequest({ params: userIdParamSchema }),
    asyncHandler(getUser)
  );

  router.patch(
    '/:id',
    validateRequest({ params: userIdParamSchema, body: updateUserSchema }),
    asyncHandler(patchUser)
  );

  router.patch(
    '/:id/role',
    validateRequest({ params: userIdParamSchema, body: updateUserRoleSchema }),
    asyncHandler(patchUserRole)
  );

  router.patch(
    '/:id/status',
    validateRequest({ params: userIdParamSchema, body: updateUserStatusSchema }),
    asyncHandler(patchUserStatus)
  );

  router.patch(
    '/:id/permissions',
    validateRequest({ params: userIdParamSchema, body: updateUserPermissionsSchema }),
    asyncHandler(patchUserPermissions)
  );

  router.delete(
    '/:id',
    validateRequest({ params: userIdParamSchema }),
    asyncHandler(deleteUser)
  );

  return router;
}
