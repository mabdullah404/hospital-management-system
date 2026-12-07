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

/**
 * Per-user rate limiter for Gemini AI endpoints (20 requests / 15 minutes in production/dev,
 * 200 in automated tests).
 */
export function createAiRateLimiter() {
  const env = getEnv();
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.isTest ? 200 : 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => (req.user?.id ? `user:${req.user.id}` : req.ip),
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: 'AI request rate limit exceeded. Please try again later.',
        },
        requestId: req.requestId,
      });
    },
  });
}
