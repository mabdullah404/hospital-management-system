import mongoose from 'mongoose';
import { AuthorizationError, ConflictError, NotFoundError } from '../errors/AppError.js';
import { Department } from '../models/Department.js';
import { User } from '../models/User.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';

function toDepartmentDto(doc) {
  return {
    id: String(doc._id),
    code: doc.code,
    name: doc.name,
    description: doc.description || '',
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * List departments with optional search and active/inactive filtering.
 * Active departments are readable by all authenticated roles; `includeInactive=true`
 * is restricted strictly to `super_admin`.
 */
export async function listDepartments(query = {}, actor, ipAddress = null) {
  const wantsInactive = query.includeInactive === 'true';

  if (wantsInactive && actor.role !== ROLES.SUPER_ADMIN) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Department',
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: {
        reason: 'includeInactive_requires_super_admin',
      },
      ipAddress,
    });
    throw new AuthorizationError('Only Super Admin may view inactive departments.');
  }

  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50 });
  const filter = {};

  if (!wantsInactive) {
    filter.isActive = true;
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: regex }, { code: regex }];
  }

  const [departments, total, activeCount, inactiveCount] = await Promise.all([
    Department.find(filter).sort({ name: 1 }).skip(skip).limit(limit),
    Department.countDocuments(filter),
    Department.countDocuments({ isActive: true }),
    actor.role === ROLES.SUPER_ADMIN
      ? Department.countDocuments({ isActive: false })
      : Promise.resolve(0),
  ]);

  return {
    departments: departments.map(toDepartmentDto),
    meta: {
      ...buildPaginationMeta({ page, limit, total }),
      activeCount,
      ...(actor.role === ROLES.SUPER_ADMIN ? { inactiveCount } : {}),
    },
  };
}

/**
 * Create a new hospital department (`super_admin` only), enforcing unique uppercase code
 * and case-insensitive unique name.
 */
export async function createDepartment(payload, actor, ipAddress = null) {
  const normalizedCode = payload.code.trim().toUpperCase();
  const trimmedName = payload.name.trim();
  const nameRegex = new RegExp(`^${escapeRegex(trimmedName)}$`, 'i');

  const [existingCode, existingName] = await Promise.all([
    Department.findOne({ code: normalizedCode }).lean(),
    Department.findOne({ name: nameRegex }).lean(),
  ]);

  if (existingCode) {
    throw new ConflictError(`Department code "${normalizedCode}" already exists.`);
  }
  if (existingName) {
    throw new ConflictError(`Department name "${trimmedName}" already exists.`);
  }

  let department;
  try {
    department = await Department.create({
      code: normalizedCode,
      name: trimmedName,
      description: payload.description ? payload.description.trim() : '',
      isActive: true,
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new ConflictError('A department with this code or name already exists.');
    }
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'DEPARTMENT_CREATED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'Department',
    resourceId: department._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      code: department.code,
      name: department.name,
    },
    ipAddress,
  });

  return toDepartmentDto(department);
}

/**
 * Guard against archiving/deactivating a department that still has active assigned doctors.
 * Looks up `mongoose.models.DoctorProfile` at runtime (Sprint 4+) without creating or
 * importing DoctorProfile in Sprint 3 to avoid circular dependencies or premature code.
 */
export async function assertDepartmentCanBeArchived(department, actor, ipAddress = null) {
  const DoctorProfile = mongoose.models.DoctorProfile;
  if (!DoctorProfile) {
    return;
  }

  const assignedProfiles = await DoctorProfile.find({
    departmentId: department._id,
    isActive: { $ne: false },
  })
    .select('userId')
    .lean();

  if (assignedProfiles.length === 0) {
    return;
  }

  const doctorUserIds = assignedProfiles.map((p) => p.userId).filter(Boolean);
  const activeDoctorCount =
    doctorUserIds.length > 0
      ? await User.countDocuments({
          _id: { $in: doctorUserIds },
          role: ROLES.DOCTOR,
          isActive: true,
        })
      : 0;

  if (activeDoctorCount > 0) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'DEPARTMENT_ARCHIVE_DENIED',
      domain: AUDIT_DOMAINS.ADMIN,
      resourceType: 'Department',
      resourceId: department._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: {
        code: department.code,
        activeDoctorCount,
      },
      ipAddress,
    });
    throw new ConflictError(
      'Cannot archive department while active doctors remain assigned.'
    );
  }
}

/**
 * Update department name, description, or active status (`super_admin` only).
 * Enforces unique case-insensitive name and blocks deactivation if active doctors exist.
 */
export async function updateDepartment(departmentId, payload, actor, ipAddress = null) {
  const department = await Department.findById(departmentId);
  if (!department) {
    throw new NotFoundError('Department not found');
  }

  if (payload.name !== undefined) {
    const trimmedName = payload.name.trim();
    const duplicateName = await Department.findOne({
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
      _id: { $ne: department._id },
    }).lean();

    if (duplicateName) {
      throw new ConflictError(`Department name "${trimmedName}" already exists.`);
    }
    department.name = trimmedName;
  }

  if (payload.description !== undefined) {
    department.description = payload.description.trim();
  }

  const wasActive = Boolean(department.isActive);
  const willArchive = wasActive && payload.isActive === false;
  const willReactivate = !wasActive && payload.isActive === true;

  if (willArchive) {
    await assertDepartmentCanBeArchived(department, actor, ipAddress);
  }

  if (payload.isActive !== undefined) {
    department.isActive = payload.isActive;
  }

  try {
    await department.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw new ConflictError('A department with this name already exists.');
    }
    throw err;
  }

  const action = willArchive
    ? 'DEPARTMENT_ARCHIVED'
    : willReactivate
      ? 'DEPARTMENT_REACTIVATED'
      : 'DEPARTMENT_UPDATED';

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action,
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'Department',
    resourceId: department._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      code: department.code,
      updatedFields: Object.keys(payload),
      isActive: department.isActive,
    },
    ipAddress,
  });

  return toDepartmentDto(department);
}
