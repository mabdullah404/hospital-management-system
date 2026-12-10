import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ConflictError, NotFoundError, ValidationError } from '../errors/AppError.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import { PRIMARY_SUPER_ADMIN_EMAIL } from '../utils/primarySuperAdmin.js';
import { recordAuditEvent } from './audit.service.js';

function getSaltRounds() {
  return process.env.NODE_ENV === 'test' ? 6 : 12;
}

/**
 * Prevent deactivating or demoting the sole remaining active Super Admin account.
 */
async function assertNotLastActiveSuperAdmin(user) {
  if (user.role !== ROLES.SUPER_ADMIN || !user.isActive) {
    return;
  }

  const activeSuperAdminCount = await User.countDocuments({
    role: ROLES.SUPER_ADMIN,
    isActive: true,
  });

  if (activeSuperAdminCount <= 1) {
    throw new ConflictError('Cannot deactivate or demote the last active Super Admin');
  }
}

/**
 * List users with optional role, active status, search, and pagination.
 */
export async function listUsers(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const filter = {};

  if (query.role) {
    filter.role = query.role;
  }
  if (query.isActive === 'true') {
    filter.isActive = true;
  } else if (query.isActive === 'false') {
    filter.isActive = false;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ fullName: regex }, { email: regex }];
  }

  const [users, total, activeCount] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
    User.countDocuments({ ...filter, isActive: true }),
  ]);

  return {
    users: users.map((user) => user.toSafeProfile()),
    meta: {
      ...buildPaginationMeta({ page, limit, total }),
      activeCount,
    },
  };
}

/**
 * Retrieve a single user by ObjectId without exposing credentials.
 */
export async function getUserById(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }
  return user.toSafeProfile();
}

/**
 * Provision a new staff or patient account (Super Admin only).
 */
export async function createUser(payload, actorId, ipAddress = null) {
  const normalizedEmail = payload.email.trim().toLowerCase();
  if (payload.role === ROLES.SUPER_ADMIN) {
    throw new ConflictError('The primary Super Admin account is provisioned separately.');
  }
  const existing = await User.findOne({ email: normalizedEmail }).lean();

  if (existing) {
    throw new ConflictError('An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(payload.password, getSaltRounds());

  const user = await User.create({
    fullName: payload.fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    role: payload.role,
    phone: payload.phone ? payload.phone.trim() : null,
    isActive: payload.isActive ?? true,
    tokenVersion: 0,
    createdBy: actorId,
  });

  await recordAuditEvent({
    actorId,
    actorRole: ROLES.SUPER_ADMIN,
    action: 'USER_CREATED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { assignedRole: user.role },
    ipAddress,
  });

  return user.toSafeProfile();
}

/**
 * Update safe staff/user contact fields (name, email, phone).
 */
export async function updateUser(userId, payload, actorId, ipAddress = null) {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (payload.email !== undefined) {
    const normalizedEmail = payload.email.trim().toLowerCase();
    if (user.email === PRIMARY_SUPER_ADMIN_EMAIL && normalizedEmail !== PRIMARY_SUPER_ADMIN_EMAIL) {
      throw new ConflictError('The primary Super Admin email cannot be changed.');
    }
    if (normalizedEmail !== user.email) {
      const duplicate = await User.findOne({ email: normalizedEmail, _id: { $ne: user._id } }).lean();
      if (duplicate) {
        throw new ConflictError('An account with this email already exists.');
      }
      user.email = normalizedEmail;
    }
  }

  if (payload.fullName !== undefined) {
    user.fullName = payload.fullName.trim();
  }
  if (payload.phone !== undefined) {
    user.phone = payload.phone ? payload.phone.trim() : null;
  }

  await user.save();

  await recordAuditEvent({
    actorId,
    actorRole: ROLES.SUPER_ADMIN,
    action: 'USER_UPDATED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    ipAddress,
  });

  return user.toSafeProfile();
}

/**
 * Assign a new canonical role to a user and invalidate existing sessions immediately.
 */
export async function changeUserRole(userId, newRole, actorId, ipAddress = null) {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  const previousRole = user.role;
  if (newRole === ROLES.SUPER_ADMIN && user.email !== PRIMARY_SUPER_ADMIN_EMAIL) {
    throw new ConflictError('Only the configured primary account can hold the Super Admin role.');
  }
  if (user.email === PRIMARY_SUPER_ADMIN_EMAIL && newRole !== ROLES.SUPER_ADMIN) {
    throw new ConflictError('The primary account must retain the Super Admin role.');
  }
  if (previousRole === newRole) {
    return user.toSafeProfile();
  }

  if (previousRole === ROLES.SUPER_ADMIN && newRole !== ROLES.SUPER_ADMIN) {
    await assertNotLastActiveSuperAdmin(user);
  }

  user.role = newRole;
  if (newRole !== ROLES.NURSE) {
    user.permissions = {
      ...(user.permissions || {}),
      canPublishLabResults: false,
    };
  }
  user.tokenVersion += 1;
  await user.save();

  await recordAuditEvent({
    actorId,
    actorRole: ROLES.SUPER_ADMIN,
    action: 'USER_ROLE_CHANGED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { previousRole, newRole },
    ipAddress,
  });

  return user.toSafeProfile();
}

/**
 * Activate or deactivate a user account; deactivation immediately revokes active tokens.
 */
export async function changeUserStatus(userId, nextIsActive, actorId, ipAddress = null) {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  const previousStatus = user.isActive;
  if (user.email === PRIMARY_SUPER_ADMIN_EMAIL && !nextIsActive) {
    throw new ConflictError('The primary Super Admin account cannot be deactivated.');
  }
  if (previousStatus === nextIsActive) {
    return user.toSafeProfile();
  }

  if (!nextIsActive) {
    await assertNotLastActiveSuperAdmin(user);
    user.tokenVersion += 1;
  }

  user.isActive = nextIsActive;
  await user.save();

  await recordAuditEvent({
    actorId,
    actorRole: ROLES.SUPER_ADMIN,
    action: 'USER_STATUS_CHANGED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { previousStatus, newStatus: nextIsActive },
    ipAddress,
  });

  return user.toSafeProfile();
}

/**
 * Grant or revoke `canPublishLabResults` for a Nurse account (`super_admin` only).
 */
export async function updateUserPermissions(
  userId,
  canPublishLabResults,
  actorId,
  ipAddress = null
) {
  const user = await User.findById(userId);
  if (!user) {
    throw new NotFoundError('User not found');
  }

  if (user.role !== ROLES.NURSE) {
    throw new ValidationError('Lab result publishing permission applies only to Nurse accounts.');
  }

  const previousValue = Boolean(user.permissions?.canPublishLabResults);
  const nextValue = Boolean(canPublishLabResults);
  user.permissions = {
    ...(user.permissions || {}),
    canPublishLabResults: nextValue,
  };
  await user.save();

  await recordAuditEvent({
    actorId,
    actorRole: ROLES.SUPER_ADMIN,
    action: 'USER_PERMISSION_CHANGED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'User',
    resourceId: user._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      permission: 'canPublishLabResults',
      previousValue,
      newValue: nextValue,
    },
    ipAddress,
  });

  return user.toSafeProfile();
}
