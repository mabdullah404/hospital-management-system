import { Router } from 'express';
import {
  changePassword,
  forgotPassword,
  getMe,
  getSession,
  login,
  logout,
  register,
  resetPassword,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middlewares/auth.js';
import { createAuthRateLimiter } from '../middlewares/rateLimiter.js';
import { validateRequest } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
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

  router.post(
    '/forgot-password',
    authLimiter,
    validateRequest({ body: forgotPasswordSchema }),
    asyncHandler(forgotPassword)
  );

  router.post(
    '/reset-password',
    authLimiter,
    validateRequest({ body: resetPasswordSchema }),
    asyncHandler(resetPassword)
  );

  router.post('/logout', asyncHandler(logout));

  router.get('/session', asyncHandler(getSession));

  router.get('/me', requireAuth, asyncHandler(getMe));

  router.patch(
    '/change-password',
    requireAuth,
    validateRequest({ body: changePasswordSchema }),
    asyncHandler(changePassword)
  );

  return router;
}
