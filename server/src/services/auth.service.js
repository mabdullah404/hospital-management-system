import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { signAuthToken } from '../utils/jwt.js';
import { recordAuditEvent } from './audit.service.js';

function getSaltRounds() {
  return process.env.NODE_ENV === 'test' ? 6 : 12;
}

/**
 * Self-register a new Patient account (role is always hardcoded to 'patient').
 */
export async function registerPatient({ fullName, email, password, phone = null }, ipAddress = null) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail }).lean();

  if (existing) {
    throw new ConflictError('An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, getSaltRounds());

  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    role: ROLES.PATIENT,
    phone: phone ? phone.trim() : null,
    isActive: true,
    tokenVersion: 0,
  });

  await recordAuditEvent({
    actorId: user._id,
    actorRole: user.role,
    action: 'AUTH_REGISTER',
    domain: AUDIT_DOMAINS.AUTH,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    ipAddress,
  });

  const token = signAuthToken(user);
  return { user: user.toSafeProfile(), token };
}

/**
 * Authenticate a registered user and issue a fresh JWT session token.
 */
export async function loginUser({ email, password }, ipAddress = null) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    await recordAuditEvent({
      action: 'AUTH_LOGIN_FAILED',
      domain: AUDIT_DOMAINS.AUTH,
      outcome: AUDIT_OUTCOMES.FAILURE,
      metadata: { reason: 'unknown_email' },
      ipAddress,
    });
    throw new AuthenticationError('Invalid email or password');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    await recordAuditEvent({
      actorId: user._id,
      actorRole: user.role,
      action: 'AUTH_LOGIN_FAILED',
      domain: AUDIT_DOMAINS.AUTH,
      resourceType: 'User',
      resourceId: user._id,
      outcome: AUDIT_OUTCOMES.FAILURE,
      metadata: { reason: 'invalid_password' },
      ipAddress,
    });
    throw new AuthenticationError('Invalid email or password');
  }

  if (!user.isActive) {
    await recordAuditEvent({
      actorId: user._id,
      actorRole: user.role,
      action: 'AUTH_LOGIN_DENIED',
      domain: AUDIT_DOMAINS.AUTH,
      resourceType: 'User',
      resourceId: user._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'account_inactive' },
      ipAddress,
    });
    throw new AuthorizationError('Account is deactivated. Contact administrator.');
  }

  user.lastLoginAt = new Date();
  await user.save();

  await recordAuditEvent({
    actorId: user._id,
    actorRole: user.role,
    action: 'AUTH_LOGIN_SUCCESS',
    domain: AUDIT_DOMAINS.AUTH,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    ipAddress,
  });

  const token = signAuthToken(user);
  return { user: user.toSafeProfile(), token };
}

/**
 * Rotate password for an authenticated user and increment tokenVersion to invalidate old sessions.
 */
export async function changeUserPassword({ userId, currentPassword, newPassword }, ipAddress = null) {
  if (currentPassword === newPassword) {
    throw new ValidationError('New password must be different from current password');
  }

  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new NotFoundError('User not found');
  }

  const matches = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!matches) {
    throw new AuthenticationError('Current password is incorrect');
  }

  user.passwordHash = await bcrypt.hash(newPassword, getSaltRounds());
  user.tokenVersion += 1;
  await user.save();

  await recordAuditEvent({
    actorId: user._id,
    actorRole: user.role,
    action: 'AUTH_PASSWORD_CHANGED',
    domain: AUDIT_DOMAINS.AUTH,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    ipAddress,
  });

  const token = signAuthToken(user);
  return { user: user.toSafeProfile(), token };
}

/**
 * Update safe self-profile fields only (role/isActive cannot be mutated here).
 */
export async function updateOwnProfile({ userId, fullName, phone }) {
  const updates = {};
  if (fullName !== undefined) updates.fullName = fullName.trim();
  if (phone !== undefined) updates.phone = phone ? phone.trim() : null;

  const user = await User.findByIdAndUpdate(userId, updates, {
    new: true,
    runValidators: true,
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return user.toSafeProfile();
}
