import { Router } from 'express';
import {
  changePassword,
  getMe,
  login,
  logout,
  register,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middlewares/auth.js';
import { createAuthRateLimiter } from '../middlewares/rateLimiter.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
} from '../validators/auth.validator.js';

export function createAuthRouter() {
  const router = Router();
  const authLimiter = createAuthRateLimiter();

  router.post(
    '/register',
    authLimiter,
    validateRequest({ body: registerSchema }),
    asyncHandler(register)
  );

  router.post(
    '/login',
    authLimiter,
    validateRequest({ body: loginSchema }),
    asyncHandler(login)
  );

  router.post('/logout', asyncHandler(logout));

  router.get('/me', requireAuth, asyncHandler(getMe));

  router.patch(
    '/change-password',
    requireAuth,
    validateRequest({ body: changePasswordSchema }),
    asyncHandler(changePassword)
  );

  return router;
}
