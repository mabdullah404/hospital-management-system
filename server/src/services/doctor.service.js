import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { ACTIVE_APPOINTMENT_STATUSES, Appointment } from '../models/Appointment.js';
import { Department } from '../models/Department.js';
import { DoctorProfile } from '../models/DoctorProfile.js';
import { User } from '../models/User.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import {
  facilityLocalToUtcDate,
  getFacilityTimeZone,
  hhmmToMinutes,
  minutesToHHmm,
  parseStrictDateString,
} from '../utils/timezone.js';
import { recordAuditEvent } from './audit.service.js';

function toDepartmentSummary(dept) {
  if (!dept) {
    return null;
  }
  return {
    id: String(dept._id),
    code: dept.code,
    name: dept.name,
  };
}

function toWeeklyScheduleDto(slots) {
  if (!Array.isArray(slots)) {
    return [];
  }
  return [...slots]
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map((slot) => ({
      dayOfWeek: slot.dayOfWeek,
      startTime: slot.startTime,
      endTime: slot.endTime,
      isAvailable: Boolean(slot.isAvailable),
    }));
}

/**
 * Strict whitelist DTO for unauthenticated public doctor directory responses.
 * Never exposes email, phone, passwordHash, tokenVersion, lastLoginAt,
 * createdBy, role, User._id, licenseNumber, or internal account metadata.
 */
export function toPublicDoctorDto(doc) {
  return {
    id: String(doc._id),
    fullName: doc.userId?.fullName || '',
    avatarUrl: doc.userId?.avatarUrl ?? null,
    department: toDepartmentSummary(doc.departmentId),
    specialization: doc.specialization,
    qualification: doc.qualification || '',
    bio: doc.bio || '',
    slotDurationMinutes: doc.slotDurationMinutes,
    weeklySchedule: toWeeklyScheduleDto(doc.weeklySchedule),
  };
}

/**
 * Authenticated/admin DTO for DoctorProfile.
 */
function toDoctorDto(doc) {
  const userObj = doc.userId && typeof doc.userId === 'object' && doc.userId._id ? doc.userId : null;
  const deptObj =
    doc.departmentId && typeof doc.departmentId === 'object' && doc.departmentId._id
      ? doc.departmentId
      : null;

  return {
    id: String(doc._id),
    userId: userObj ? String(userObj._id) : String(doc.userId),
    user: userObj
      ? {
          id: String(userObj._id),
          fullName: userObj.fullName,
          email: userObj.email,
          isActive: Boolean(userObj.isActive),
        }
      : null,
    fullName: userObj?.fullName || '',
    departmentId: deptObj ? String(deptObj._id) : String(doc.departmentId),
    department: toDepartmentSummary(deptObj),
    specialization: doc.specialization,
    licenseNumber: doc.licenseNumber,
    qualification: doc.qualification || '',
    consultationServiceId: doc.consultationServiceId ? String(doc.consultationServiceId) : null,
    slotDurationMinutes: doc.slotDurationMinutes,
    weeklySchedule: toWeeklyScheduleDto(doc.weeklySchedule),
    bio: doc.bio || '',
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function validateActiveDoctorUser(userId) {
  const user = await User.findById(userId).select('fullName email role isActive');
  if (!user) {
    throw new NotFoundError('Doctor user account not found');
  }
  if (user.role !== ROLES.DOCTOR) {
    throw new ValidationError('Linked user account must have the doctor role');
  }
  if (!user.isActive) {
    throw new ValidationError('Linked doctor user account is inactive');
  }
  return user;
}

async function validateActiveDepartment(departmentId) {
  const department = await Department.findById(departmentId).select('code name isActive');
  if (!department) {
    throw new NotFoundError('Department not found');
  }
  if (!department.isActive) {
    throw new ValidationError('Cannot assign doctor to an inactive department');
  }
  return department;
}

async function buildActiveDirectoryFilter(query, { includeLicenseSearch = false } = {}) {
  const [activeUserIds, activeDeptIds] = await Promise.all([
    User.find({ role: ROLES.DOCTOR, isActive: true }).distinct('_id'),
    Department.find({ isActive: true }).distinct('_id'),
  ]);

  const filter = {
    isActive: true,
    userId: { $in: activeUserIds },
    departmentId: { $in: activeDeptIds },
  };

  if (query.departmentId) {
    const isActiveDept = activeDeptIds.some((id) => String(id) === String(query.departmentId));
    if (!isActiveDept) {
      return { impossible: true, filter };
    }
    filter.departmentId = query.departmentId;
  }

  if (query.specialization) {
    filter.specialization = new RegExp(escapeRegex(query.specialization), 'i');
  }

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    const matchedUserIds = await User.find({
      _id: { $in: activeUserIds },
      fullName: searchRegex,
    }).distinct('_id');

    const orConditions = [{ specialization: searchRegex }, { userId: { $in: matchedUserIds } }];
    if (includeLicenseSearch) {
      orConditions.push({ licenseNumber: searchRegex });
    }
    filter.$or = orConditions;
  }

  return { impossible: false, filter };
}

/**
 * List active doctors for the unauthenticated public directory.
 */
export async function listPublicDoctors(query = {}) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const { impossible, filter } = await buildActiveDirectoryFilter(query, {
    includeLicenseSearch: false,
  });

  if (impossible) {
    return {
      doctors: [],
      meta: buildPaginationMeta({ page, limit, total: 0 }),
    };
  }

  const [doctors, total] = await Promise.all([
    DoctorProfile.find(filter)
      .populate('userId', 'fullName avatarUrl isActive')
      .populate('departmentId', 'code name isActive')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    DoctorProfile.countDocuments(filter),
  ]);

  return {
    doctors: doctors.map(toPublicDoctorDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

/**
 * Retrieve a single active public doctor profile without authentication.
 */
export async function getPublicDoctorById(doctorId) {
  const doc = await DoctorProfile.findOne({ _id: doctorId, isActive: true })
    .populate('userId', 'fullName avatarUrl isActive')
    .populate('departmentId', 'code name isActive')
    .lean();

  if (!doc || !doc.userId?.isActive || !doc.departmentId?.isActive) {
    throw new NotFoundError('Doctor profile not found');
  }

  return toPublicDoctorDto(doc);
}

/**
 * List doctors for authenticated users.
 * Active-only results exclude inactive DoctorProfile, inactive User, and inactive Department.
 * `includeInactive=true` is restricted strictly to `super_admin`.
 */
export async function listDoctors(query = {}, actor, ipAddress = null) {
  const wantsInactive = query.includeInactive === 'true';

  if (wantsInactive && actor.role !== ROLES.SUPER_ADMIN) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'DoctorProfile',
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: {
        reason: 'includeInactive_requires_super_admin',
      },
      ipAddress,
    });
    throw new AuthorizationError('Only Super Admin may view inactive doctor profiles.');
  }

  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });

  let filter = {};
  let impossible = false;

  if (!wantsInactive) {
    const activeFilter = await buildActiveDirectoryFilter(query, {
      includeLicenseSearch: true,
    });
    filter = activeFilter.filter;
    impossible = activeFilter.impossible;
  } else {
    if (query.departmentId) {
      filter.departmentId = query.departmentId;
    }
    if (query.specialization) {
      filter.specialization = new RegExp(escapeRegex(query.specialization), 'i');
    }
    if (query.search) {
      const searchRegex = new RegExp(escapeRegex(query.search), 'i');
      const matchedUserIds = await User.find({
        role: ROLES.DOCTOR,
        fullName: searchRegex,
      }).distinct('_id');
      filter.$or = [
        { specialization: searchRegex },
        { licenseNumber: searchRegex },
        { userId: { $in: matchedUserIds } },
      ];
    }
  }

  const [doctors, total, activeCount, inactiveCount] = await Promise.all([
    impossible
      ? Promise.resolve([])
      : DoctorProfile.find(filter)
          .populate('userId', 'fullName email isActive')
          .populate('departmentId', 'code name isActive')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
    impossible ? Promise.resolve(0) : DoctorProfile.countDocuments(filter),
    DoctorProfile.countDocuments({ isActive: true }),
    actor.role === ROLES.SUPER_ADMIN
      ? DoctorProfile.countDocuments({ isActive: false })
      : Promise.resolve(0),
  ]);

  return {
    doctors: doctors.map(toDoctorDto),
    meta: {
      ...buildPaginationMeta({ page, limit, total }),
      activeCount,
      ...(actor.role === ROLES.SUPER_ADMIN ? { inactiveCount } : {}),
    },
  };
}

/**
 * Retrieve a single doctor profile by ID (authenticated roles).
 */
export async function getDoctorById(doctorId, actor) {
  const doctor = await DoctorProfile.findById(doctorId)
    .populate('userId', 'fullName email isActive')
    .populate('departmentId', 'code name isActive')
    .lean();

  if (!doctor) {
    throw new NotFoundError('Doctor profile not found');
  }

  const isFullyActive =
    Boolean(doctor.isActive) &&
    Boolean(doctor.userId?.isActive) &&
    Boolean(doctor.departmentId?.isActive);

  if (!isFullyActive && actor.role !== ROLES.SUPER_ADMIN) {
    throw new NotFoundError('Doctor profile not found');
  }

  return toDoctorDto(doctor);
}

/**
 * Create a new DoctorProfile linked to an active doctor User and active Department (`super_admin` only).
 */
export async function createDoctor(payload, actor, ipAddress = null) {
  await validateActiveDoctorUser(payload.userId);
  await validateActiveDepartment(payload.departmentId);

  const normalizedLicense = payload.licenseNumber.trim();
  const [existingByUser, existingByLicense] = await Promise.all([
    DoctorProfile.findOne({ userId: payload.userId }).lean(),
    DoctorProfile.findOne({
      licenseNumber: new RegExp(`^${escapeRegex(normalizedLicense)}$`, 'i'),
    }).lean(),
  ]);

  if (existingByUser) {
    throw new ConflictError('A doctor profile already exists for this user account.');
  }
  if (existingByLicense) {
    throw new ConflictError(`License number "${normalizedLicense}" is already registered.`);
  }

  let created;
  try {
    created = await DoctorProfile.create({
      userId: payload.userId,
      departmentId: payload.departmentId,
      specialization: payload.specialization.trim(),
      licenseNumber: normalizedLicense,
      qualification: payload.qualification?.trim() || '',
      consultationServiceId: payload.consultationServiceId || null,
      slotDurationMinutes: payload.slotDurationMinutes ?? 20,
      weeklySchedule: payload.weeklySchedule || [],
      bio: payload.bio?.trim() || '',
      isActive: payload.isActive ?? true,
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new ConflictError('A doctor profile with this userId or licenseNumber already exists.');
    }
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'DOCTOR_CREATED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'DoctorProfile',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      linkedUserId: String(created.userId),
      departmentId: String(created.departmentId),
      specialization: created.specialization,
      isActive: created.isActive,
    },
    ipAddress,
  });

  const populated = await DoctorProfile.findById(created._id)
    .populate('userId', 'fullName email isActive')
    .populate('departmentId', 'code name isActive')
    .lean();

  return toDoctorDto(populated);
}

/**
 * Update a DoctorProfile or activate/deactivate it (`super_admin` only).
 */
export async function updateDoctor(doctorId, payload, actor, ipAddress = null) {
  const doctor = await DoctorProfile.findById(doctorId);
  if (!doctor) {
    throw new NotFoundError('Doctor profile not found');
  }

  if (payload.departmentId !== undefined) {
    await validateActiveDepartment(payload.departmentId);
    doctor.departmentId = payload.departmentId;
  }

  if (payload.licenseNumber !== undefined) {
    const normalizedLicense = payload.licenseNumber.trim();
    const duplicateLicense = await DoctorProfile.findOne({
      licenseNumber: new RegExp(`^${escapeRegex(normalizedLicense)}$`, 'i'),
      _id: { $ne: doctor._id },
    }).lean();

    if (duplicateLicense) {
      throw new ConflictError(`License number "${normalizedLicense}" is already registered.`);
    }
    doctor.licenseNumber = normalizedLicense;
  }

  if (payload.specialization !== undefined) {
    doctor.specialization = payload.specialization.trim();
  }
  if (payload.qualification !== undefined) {
    doctor.qualification = payload.qualification.trim();
  }
  if (payload.consultationServiceId !== undefined) {
    doctor.consultationServiceId = payload.consultationServiceId;
  }
  if (payload.slotDurationMinutes !== undefined) {
    doctor.slotDurationMinutes = payload.slotDurationMinutes;
  }
  if (payload.bio !== undefined) {
    doctor.bio = payload.bio.trim();
  }

  const wasActive = Boolean(doctor.isActive);
  const willActivate = !wasActive && payload.isActive === true;
  const willDeactivate = wasActive && payload.isActive === false;

  if (willActivate) {
    await validateActiveDoctorUser(doctor.userId);
    await validateActiveDepartment(doctor.departmentId);
  }

  if (payload.isActive !== undefined) {
    doctor.isActive = payload.isActive;
  }

  try {
    await doctor.save();
  } catch (err) {
    if (err?.code === 11000) {
      throw new ConflictError('License number is already registered.');
    }
    throw err;
  }

  const action = willDeactivate
    ? 'DOCTOR_DEACTIVATED'
    : willActivate
      ? 'DOCTOR_ACTIVATED'
      : 'DOCTOR_UPDATED';

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action,
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'DoctorProfile',
    resourceId: doctor._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      updatedFields: Object.keys(payload),
      isActive: doctor.isActive,
      departmentId: String(doctor.departmentId),
    },
    ipAddress,
  });

  const populated = await DoctorProfile.findById(doctor._id)
    .populate('userId', 'fullName email isActive')
    .populate('departmentId', 'code name isActive')
    .lean();

  return toDoctorDto(populated);
}

/**
 * Update a doctor's weekly schedule, slot duration, and optional bio.
 * Allowed for `super_admin` or the owning `doctor` (`profile.userId === actor.id`).
 */
export async function updateDoctorSchedule(doctorId, payload, actor, ipAddress = null) {
  const doctor = await DoctorProfile.findById(doctorId);
  if (!doctor) {
    throw new NotFoundError('Doctor profile not found');
  }

  if (actor.role === ROLES.DOCTOR && String(doctor.userId) !== String(actor.id)) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'DoctorProfile',
      resourceId: doctor._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: {
        reason: 'doctor_schedule_ownership_mismatch',
      },
      ipAddress,
    });
    throw new AuthorizationError('Doctors may only update their own schedule.');
  }

  doctor.slotDurationMinutes = payload.slotDurationMinutes;
  doctor.weeklySchedule = payload.weeklySchedule;
  if (payload.bio !== undefined) {
    doctor.bio = payload.bio.trim();
  }

  await doctor.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'DOCTOR_SCHEDULE_UPDATED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'DoctorProfile',
    resourceId: doctor._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      slotDurationMinutes: doctor.slotDurationMinutes,
      scheduleDaysCount: doctor.weeklySchedule.length,
    },
    ipAddress,
  });

  const populated = await DoctorProfile.findById(doctor._id)
    .populate('userId', 'fullName email isActive')
    .populate('departmentId', 'code name isActive')
    .lean();

  return toDoctorDto(populated);
}

/**
 * Compute fixed available appointment slots for an active DoctorProfile on a strict
 * YYYY-MM-DD facility calendar date, converted to UTC and excluding past or booked slots.
 */
export async function getDoctorAvailability(
  doctorProfileId,
  dateStr,
  { excludeAppointmentId = null, timeZone = getFacilityTimeZone() } = {}
) {
  const { dateStr: normalizedDate, dayOfWeek } = parseStrictDateString(dateStr);

  const profile = await DoctorProfile.findById(doctorProfileId)
    .populate('userId', 'fullName role isActive')
    .populate('departmentId', 'code name isActive')
    .lean();

  if (
    !profile ||
    !profile.isActive ||
    !profile.userId?.isActive ||
    profile.userId?.role !== ROLES.DOCTOR ||
    !profile.departmentId?.isActive
  ) {
    throw new NotFoundError('Active doctor profile not found');
  }

  const slotDurationMinutes = Number(profile.slotDurationMinutes || 20);
  const daySchedule = (profile.weeklySchedule || []).find(
    (slot) => slot.dayOfWeek === dayOfWeek && slot.isAvailable
  );

  if (!daySchedule) {
    return {
      doctorProfileId: String(profile._id),
      doctorId: String(profile.userId._id),
      departmentId: String(profile.departmentId._id),
      date: normalizedDate,
      timeZone,
      slotDurationMinutes,
      availableSlots: [],
    };
  }

  const startMin = hhmmToMinutes(daySchedule.startTime);
  const endMin = hhmmToMinutes(daySchedule.endTime);

  const candidateSlots = [];
  for (let current = startMin; current + slotDurationMinutes <= endMin; current += slotDurationMinutes) {
    const localStart = minutesToHHmm(current);
    const localEnd = minutesToHHmm(current + slotDurationMinutes);
    const startUtc = facilityLocalToUtcDate(normalizedDate, localStart, timeZone);
    const endUtc = facilityLocalToUtcDate(normalizedDate, localEnd, timeZone);
    candidateSlots.push({ localStart, localEnd, startUtc, endUtc });
  }

  if (candidateSlots.length === 0) {
    return {
      doctorProfileId: String(profile._id),
      doctorId: String(profile.userId._id),
      departmentId: String(profile.departmentId._id),
      date: normalizedDate,
      timeZone,
      slotDurationMinutes,
      availableSlots: [],
    };
  }

  const windowStartUtc = candidateSlots[0].startUtc;
  const windowEndUtc = candidateSlots[candidateSlots.length - 1].endUtc;

  const activeBookingsFilter = {
    doctorId: profile.userId._id,
    status: { $in: [...ACTIVE_APPOINTMENT_STATUSES] },
    scheduledStart: { $lt: windowEndUtc },
    scheduledEnd: { $gt: windowStartUtc },
  };
  if (excludeAppointmentId) {
    activeBookingsFilter._id = { $ne: excludeAppointmentId };
  }

  const activeBookings = await Appointment.find(activeBookingsFilter)
    .select('scheduledStart scheduledEnd')
    .lean();

  const nowMs = Date.now();
  const availableSlots = candidateSlots
    .filter((slot) => {
      if (slot.startUtc.getTime() <= nowMs) {
        return false;
      }
      const hasOverlap = activeBookings.some(
        (booking) =>
          booking.scheduledStart < slot.endUtc && booking.scheduledEnd > slot.startUtc
      );
      return !hasOverlap;
    })
    .map((slot) => ({
      slotId: slot.startUtc.toISOString(),
      start: slot.startUtc.toISOString(),
      end: slot.endUtc.toISOString(),
      localStart: slot.localStart,
      localEnd: slot.localEnd,
    }));

  return {
    doctorProfileId: String(profile._id),
    doctorId: String(profile.userId._id),
    departmentId: String(profile.departmentId._id),
    date: normalizedDate,
    timeZone,
    slotDurationMinutes,
    availableSlots,
  };
}
