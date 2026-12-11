import mongoose from 'mongoose';
import { getEnv } from '../config/env.js';
import { AuthenticationError, AuthorizationError } from '../errors/AppError.js';
import { User } from '../models/User.js';
import { recordAuditEvent } from '../services/audit.service.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES } from '../utils/constants.js';
import { verifyAuthToken } from '../utils/jwt.js';

/**
 * Authenticate requests via HttpOnly JWT cookie, verifying DB active status
 * and tokenVersion so deactivated or role-changed sessions fail immediately.
 */
export async function requireAuth(req, _res, next) {
  try {
    const env = getEnv();
    const token = req.cookies?.[env.cookieName];

    if (!token) {
      return next(new AuthenticationError('Authentication required'));
    }

    let decoded;
    try {
      decoded = verifyAuthToken(token);
    } catch {
      return next(new AuthenticationError('Invalid or expired session token'));
    }

    if (!decoded?.sub || !mongoose.isValidObjectId(decoded.sub)) {
      return next(new AuthenticationError('Invalid session subject'));
    }

    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      return next(new AuthenticationError('Session is no longer active'));
    }

    if (user.tokenVersion !== decoded.tokenVersion || user.role !== decoded.role) {
      return next(new AuthenticationError('Session has been invalidated. Please log in again.'));
    }

    req.user = {
      id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      phone: user.phone,
      avatarUrl: user.avatarUrl ?? null,
      dateOfBirth: user.dateOfBirth ?? null,
      gender: user.gender ?? null,
      address: user.address ?? '',
      isActive: user.isActive,
      permissions: {
        canPublishLabResults: Boolean(user.permissions?.canPublishLabResults),
      },
      tokenVersion: user.tokenVersion,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Enforce least-privilege Role-Based Access Control (deny by default).
 * @param {...string} allowedRoles
 */
export function requireRole(...allowedRoles) {
  return async (req, _res, next) => {
    if (!req.user) {
      return next(new AuthenticationError('Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      await recordAuditEvent({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: {
          method: req.method,
          path: req.originalUrl,
          requiredRoles: allowedRoles,
        },
        ipAddress: req.ip,
      });
      return next(new AuthorizationError('You do not have permission to access this resource.'));
    }

    return next();
  };
}
