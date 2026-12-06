import { getEnv } from '../config/env.js';
import {
  changeUserPassword,
  loginUser,
  registerPatient,
  updateOwnProfile,
} from '../services/auth.service.js';
import { recordAuditEvent } from '../services/audit.service.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES } from '../utils/constants.js';
import { getAuthCookieOptions, getClearCookieOptions, verifyAuthToken } from '../utils/jwt.js';

export async function register(req, res) {
  const env = getEnv();
  const { user, token } = await registerPatient(req.body, req.ip);

  res.cookie(env.cookieName, token, getAuthCookieOptions());
  res.status(201).json({
    success: true,
    message: 'Patient account registered successfully',
    data: { user },
  });
}

export async function login(req, res) {
  const env = getEnv();
  const { user, token } = await loginUser(req.body, req.ip);

  res.cookie(env.cookieName, token, getAuthCookieOptions());
  res.status(200).json({
    success: true,
    message: 'Logged in successfully',
    data: { user },
  });
}

export async function logout(req, res) {
  const env = getEnv();
  const token = req.cookies?.[env.cookieName];
  let actor = req.user || null;

  if (!actor && token) {
    try {
      const decoded = verifyAuthToken(token);
      actor = { id: decoded.sub, role: decoded.role };
    } catch {
      actor = null;
    }
  }

  res.clearCookie(env.cookieName, getClearCookieOptions());

  if (actor?.id) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role || 'anonymous',
      action: 'AUTH_LOGOUT',
      domain: AUDIT_DOMAINS.AUTH,
      outcome: AUDIT_OUTCOMES.SUCCESS,
      ipAddress: req.ip,
    });
  }

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
    data: null,
  });
}

export async function getMe(req, res) {
  res.status(200).json({
    success: true,
    message: 'Authenticated session verified',
    data: { user: req.user },
  });
}

export async function changePassword(req, res) {
  const env = getEnv();
  const { user, token } = await changeUserPassword(
    {
      userId: req.user.id,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
    },
    req.ip
  );

  res.cookie(env.cookieName, token, getAuthCookieOptions());
  res.status(200).json({
    success: true,
    message: 'Password updated successfully',
    data: { user },
  });
}

export async function updateMe(req, res) {
  const user = await updateOwnProfile({
    userId: req.user.id,
    fullName: req.body.fullName,
    phone: req.body.phone,
  });

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: { user },
  });
}
