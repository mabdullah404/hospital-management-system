import { Router } from 'express';
import {
  getDepartments,
  patchDepartment,
  postDepartment,
} from '../controllers/department.controller.js';
import { requireAuth, requireRole } from '../middlewares/auth.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ROLE_LIST, ROLES } from '../utils/constants.js';
import {
  createDepartmentSchema,
  departmentIdParamSchema,
  listDepartmentsQuerySchema,
  patchDepartmentSchema,
} from '../validators/department.validator.js';

export function createDepartmentRouter() {
  const router = Router();

  router.use(requireAuth);

  // All 6 canonical roles may read active departments (`includeInactive=true` guarded in service)
  router.get(
    '/',
    requireRole(...ROLE_LIST),
    validateRequest({ query: listDepartmentsQuerySchema }),
    asyncHandler(getDepartments)
  );

  // Super Admin only: create, update, archive/reactivate departments
  router.post(
    '/',
    requireRole(ROLES.SUPER_ADMIN),
    validateRequest({ body: createDepartmentSchema }),
    asyncHandler(postDepartment)
  );

  router.patch(
    '/:id',
    requireRole(ROLES.SUPER_ADMIN),
    validateRequest({ params: departmentIdParamSchema, body: patchDepartmentSchema }),
    asyncHandler(patchDepartment)
  );

  return router;
}
