import { getEnv } from '../config/env.js';
import { User } from '../models/User.js';
import {
  changeUserPassword,
  loginUser,
  registerPatient,
  requestPasswordReset,
  resetUserPassword,
  updateOwnProfile,
  uploadUserAvatar,
} from '../services/auth.service.js';
import { AuditLog } from '../models/AuditLog.js';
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
    await User.updateOne({ _id: actor.id }, { $inc: { tokenVersion: 1 } });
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

export async function getSession(req, res) {
  const env = getEnv();
  const token = req.cookies?.[env.cookieName];
  if (!token) {
    return res.status(200).json({
      success: true,
      message: 'No active session',
      data: { authenticated: false, user: null },
    });
  }

  try {
    const decoded = verifyAuthToken(token);
    const user = await User.findById(decoded.sub).lean();
    if (
      !user ||
      !user.isActive ||
      (user.tokenVersion ?? 0) !== (decoded.tokenVersion ?? 0)
    ) {
      return res.status(200).json({
        success: true,
        message: 'Session expired or invalid',
        data: { authenticated: false, user: null },
      });
    }
    return res.status(200).json({
      success: true,
      message: 'Authenticated session verified',
      data: {
        authenticated: true,
        user: {
          id: String(user._id),
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          phone: user.phone ?? null,
          avatarUrl: user.avatarUrl ?? null,
          dateOfBirth: user.dateOfBirth ?? null,
          gender: user.gender ?? null,
          address: user.address ?? '',
          isActive: user.isActive,
          lastLoginAt: user.lastLoginAt ?? null,
          createdAt: user.createdAt ?? null,
          permissions: {
            canPublishLabResults: Boolean(user.permissions?.canPublishLabResults),
          },
        },
      },
    });
  } catch {
    return res.status(200).json({
      success: true,
      message: 'Session invalid',
      data: { authenticated: false, user: null },
    });
  }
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

export async function forgotPassword(req, res) {
  await requestPasswordReset({ email: req.body.email });
  res.status(202).json({
    success: true,
    message: 'অ্যাকাউন্ট থাকলে পাসওয়ার্ড পুনর্নির্ধারণের নির্দেশনা ইমেইলে পাঠানো হয়েছে।',
    data: null,
  });
}

export async function resetPassword(req, res) {
  await resetUserPassword({
    token: req.body.token,
    newPassword: req.body.newPassword,
  });
  res.status(200).json({
    success: true,
    message: 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে। আবার সাইন ইন করুন।',
    data: null,
  });
}

export async function updateMe(req, res) {
  const user = await updateOwnProfile({
    userId: req.user.id,
    fullName: req.body.fullName,
    phone: req.body.phone,
    dateOfBirth: req.body.dateOfBirth,
    gender: req.body.gender,
    address: req.body.address,
  });

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: { user },
  });
}

export async function uploadAvatar(req, res) {
  const user = await uploadUserAvatar(
    {
      userId: req.user.id,
      fileBuffer: req.file?.buffer,
      mimeType: req.file?.mimetype,
    },
    req.ip
  );

  res.status(200).json({
    success: true,
    message: 'Profile avatar uploaded successfully',
    data: { user },
  });
}

export async function getMyActivity(req, res) {
  const logs = await AuditLog.find({ actorId: req.user.id })
    .sort({ createdAt: -1 })
    .limit(5)
    .select('action domain outcome createdAt')
    .lean();

  res.status(200).json({
    success: true,
    data: {
      activities: logs.map((l) => ({
        id: String(l._id),
        action: l.action,
        domain: l.domain,
        outcome: l.outcome,
        createdAt: l.createdAt,
      })),
    },
  });
}
