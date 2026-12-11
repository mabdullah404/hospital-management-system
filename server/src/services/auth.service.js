import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { getEnv } from '../config/env.js';
import { generateSequenceId } from '../models/Counter.js';
import { Patient } from '../models/Patient.js';
import { User } from '../models/User.js';
import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  ExternalServiceError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { signAuthToken } from '../utils/jwt.js';
import { recordAuditEvent } from './audit.service.js';
import { sendPasswordResetEmail } from './email.service.js';
import { executeWithOptionalTransaction } from './patient.service.js';

function getSaltRounds() {
  return process.env.NODE_ENV === 'test' ? 6 : 12;
}

/**
 * Self-register a new Patient account (role is always hardcoded to 'patient')
 * along with a linked provisional Patient MRN record so /patients/me and
 * appointment booking work immediately without orphan User records.
 */
export async function registerPatient({ fullName, email, password, phone = null }, ipAddress = null) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail }).lean();

  if (existing) {
    throw new ConflictError('An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(password, getSaltRounds());
  const trimmedFullName = fullName.trim();
  const nameParts = trimmedFullName.split(/\s+/).filter(Boolean);
  const firstName = (nameParts[0] || 'Patient').slice(0, 60);
  const lastName = (nameParts.length > 1 ? nameParts.slice(1).join(' ') : 'Patient').slice(0, 60);
  const normalizedPhone = phone ? phone.trim() : '';
  const patientPhone = normalizedPhone.length >= 6 ? normalizedPhone : 'Not provided';

  async function persistPortalPatient(session = null) {
    let createdUser;
    try {
      const [userDoc] = await User.create(
        [
          {
            fullName: trimmedFullName,
            email: normalizedEmail,
            passwordHash,
            role: ROLES.PATIENT,
            phone: normalizedPhone || null,
            isActive: true,
            tokenVersion: 0,
          },
        ],
        session ? { session } : undefined
      );
      createdUser = userDoc;
    } catch (err) {
      if (err?.code === 11000) {
        throw new ConflictError('An account with this email already exists.');
      }
      throw err;
    }

    const mrn = await generateSequenceId('MRN', { session });
    const [createdPatient] = await Patient.create(
      [
        {
          mrn,
          userId: createdUser._id,
          firstName,
          lastName,
          dateOfBirth: new Date('1900-01-01T00:00:00.000Z'),
          gender: 'prefer_not_to_say',
          bloodGroup: 'Unknown',
          phone: patientPhone,
          email: normalizedEmail,
          registeredBy: createdUser._id,
          isActive: true,
        },
      ],
      session ? { session } : undefined
    );

    return { user: createdUser, patient: createdPatient };
  }

  async function persistWithCompensatingRollback() {
    let createdUser = null;
    try {
      const [userDoc] = await User.create([
        {
          fullName: trimmedFullName,
          email: normalizedEmail,
          passwordHash,
          role: ROLES.PATIENT,
          phone: normalizedPhone || null,
          isActive: true,
          tokenVersion: 0,
        },
      ]);
      createdUser = userDoc;
    } catch (err) {
      if (err?.code === 11000) {
        throw new ConflictError('An account with this email already exists.');
      }
      throw err;
    }

    try {
      const mrn = await generateSequenceId('MRN');
      const createdPatient = await Patient.create({
        mrn,
        userId: createdUser._id,
        firstName,
        lastName,
        dateOfBirth: new Date('1900-01-01T00:00:00.000Z'),
        gender: 'prefer_not_to_say',
        bloodGroup: 'Unknown',
        phone: patientPhone,
        email: normalizedEmail,
        registeredBy: createdUser._id,
        isActive: true,
      });
      return { user: createdUser, patient: createdPatient };
    } catch (err) {
      await User.deleteOne({ _id: createdUser._id }).catch(() => {});
      throw err;
    }
  }

  const { user, patient } = await executeWithOptionalTransaction(
    persistPortalPatient,
    persistWithCompensatingRollback
  );

  await recordAuditEvent({
    actorId: user._id,
    actorRole: user.role,
    action: 'AUTH_REGISTER',
    domain: AUDIT_DOMAINS.AUTH,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { patientId: String(patient._id), mrn: patient.mrn },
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

export async function requestPasswordReset({ email }, sendEmail = sendPasswordResetEmail) {
  const env = getEnv();
  if (!env.passwordResetEmailEnabled) {
    throw new ExternalServiceError('স্বয়ংক্রিয় পাসওয়ার্ড পুনর্নির্ধারণ চালু নেই। সহায়তার জন্য প্রশাসকের সঙ্গে যোগাযোগ করুন।');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail, isActive: true });
  if (!user) {
    return { requested: true };
  }

  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  user.passwordResetTokenHash = tokenHash;
  user.passwordResetExpiresAt = expiresAt;
  await user.save();

  const resetUrl = new URL('/reset-password', env.clientUrl);
  resetUrl.searchParams.set('token', token);
  try {
    await sendEmail({ to: normalizedEmail, resetUrl: resetUrl.toString() });
  } catch {
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    await user.save();
    throw new ExternalServiceError('পাসওয়ার্ড পুনর্নির্ধারণের ইমেইল পাঠানো যায়নি। পরে আবার চেষ্টা করুন।');
  }

  return { requested: true };
}

export async function resetUserPassword({ token, newPassword }) {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
    isActive: true,
  }).select('+passwordHash +passwordResetTokenHash +passwordResetExpiresAt');

  if (!user) {
    throw new AuthenticationError('পুনর্নির্ধারণ লিংকটি অকার্যকর বা মেয়াদোত্তীর্ণ।');
  }

  user.passwordHash = await bcrypt.hash(newPassword, getSaltRounds());
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  user.tokenVersion += 1;
  await user.save();

  await recordAuditEvent({
    actorId: user._id,
    actorRole: user.role,
    action: 'AUTH_PASSWORD_RESET',
    domain: AUDIT_DOMAINS.AUTH,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
  });
  return { reset: true };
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
export async function updateOwnProfile({ userId, fullName, phone, dateOfBirth, gender, address }) {
  const updates = {};
  if (fullName !== undefined) updates.fullName = fullName.trim();
  if (phone !== undefined) updates.phone = phone ? phone.trim() : null;
  if (dateOfBirth !== undefined) updates.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : null;
  if (gender !== undefined) updates.gender = gender || null;
  if (address !== undefined) updates.address = address ? address.trim() : '';

  const user = await User.findByIdAndUpdate(userId, updates, {
    new: true,
    runValidators: true,
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return user.toSafeProfile();
}

const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

/**
 * Upload a user avatar image to ImgBB (server-side API key) and persist avatarUrl on User.
 */
export async function uploadUserAvatar({ userId, fileBuffer, mimeType }, ipAddress = null) {
  if (!fileBuffer || !Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
    throw new ValidationError('Avatar image file is required.');
  }
  if (!ALLOWED_AVATAR_MIMES.has(mimeType)) {
    throw new ValidationError('Only JPG, PNG, or WebP images are allowed.');
  }
  if (fileBuffer.length > MAX_AVATAR_BYTES) {
    throw new ValidationError('Avatar image size cannot exceed 2MB.');
  }

  const env = getEnv();
  if (!env.imgbbApiKey) {
    throw new ExternalServiceError('ImgBB upload service is not configured.');
  }

  const formBody = new URLSearchParams();
  formBody.append('key', env.imgbbApiKey);
  formBody.append('image', fileBuffer.toString('base64'));

  let imgbbJson;
  try {
    const resp = await fetch('https://api.imgbb.com/1/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
    });
    imgbbJson = await resp.json();
    if (!resp.ok || !imgbbJson?.success || !imgbbJson?.data?.display_url) {
      throw new ExternalServiceError('Failed to upload image to ImgBB.');
    }
  } catch (err) {
    if (err instanceof ExternalServiceError) throw err;
    throw new ExternalServiceError('Image hosting service unavailable.');
  }

  const avatarUrl = imgbbJson.data.display_url;
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { avatarUrl } },
    { new: true, runValidators: true }
  );
  if (!user) {
    throw new NotFoundError('User not found');
  }

  await recordAuditEvent({
    actorId: user._id,
    actorRole: user.role,
    action: 'USER_AVATAR_UPDATED',
    domain: AUDIT_DOMAINS.AUTH,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    ipAddress,
  });

  return user.toSafeProfile();
}
