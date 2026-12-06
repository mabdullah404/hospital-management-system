import rateLimit from 'express-rate-limit';
import { getEnv } from '../config/env.js';

/**
 * Rate limiter protecting authentication endpoints against brute-force attempts.
 */
export function createAuthRateLimiter() {
  const env = getEnv();
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.isTest ? 200 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'Too many authentication attempts. Please try again later.',
        },
        requestId: req.requestId,
      });
    },
  });
}
