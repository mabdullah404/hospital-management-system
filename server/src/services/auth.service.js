import bcrypt from 'bcryptjs';
import { generateSequenceId } from '../models/Counter.js';
import { Patient } from '../models/Patient.js';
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
