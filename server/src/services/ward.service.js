import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { Bed } from '../models/Bed.js';
import { Department } from '../models/Department.js';
import { ServiceCatalog } from '../models/ServiceCatalog.js';
import { Ward } from '../models/Ward.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { recordAuditEvent } from './audit.service.js';

function toWardDto(doc) {
  const dept = doc.departmentId && typeof doc.departmentId === 'object' ? doc.departmentId : null;
  const svc =
    doc.dailyRateServiceId && typeof doc.dailyRateServiceId === 'object'
      ? doc.dailyRateServiceId
      : null;

  return {
    id: String(doc._id),
    code: doc.code,
    name: doc.name,
    wardType: doc.wardType,
    department: dept
      ? { id: String(dept._id), code: dept.code, name: dept.name }
      : doc.departmentId
        ? { id: String(doc.departmentId) }
        : null,
    floor: doc.floor || '',
    dailyRateService: svc
      ? {
          id: String(svc._id),
          code: svc.code,
          name: svc.name,
          unitPrice: svc.unitPrice,
        }
      : { id: String(doc.dailyRateServiceId) },
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toBedDto(doc) {
  return {
    id: String(doc._id),
    wardId: String(doc.wardId),
    bedNumber: doc.bedNumber,
    status: doc.status,
    currentAdmissionId: doc.currentAdmissionId ? String(doc.currentAdmissionId) : null,
    isActive: Boolean(doc.isActive),
  };
}

export async function listWardsAndBeds(query = {}, actor) {
  const includeInactive =
    query.includeInactive === 'true' && actor.role === ROLES.SUPER_ADMIN;

  const wardFilter = {};
  if (query.wardType) wardFilter.wardType = query.wardType;
  if (!includeInactive) wardFilter.isActive = true;

  const wards = await Ward.find(wardFilter)
    .populate('departmentId', 'code name')
    .populate('dailyRateServiceId', 'code name unitPrice')
    .sort({ wardType: 1, name: 1 })
    .lean();

  const wardIds = wards.map((w) => w._id);
  const bedFilter = { wardId: { $in: wardIds } };
  if (!includeInactive) bedFilter.isActive = true;
  if (query.status) bedFilter.status = query.status;

  const beds = await Bed.find(bedFilter).sort({ bedNumber: 1 }).lean();
  const bedsByWard = new Map();
  for (const bed of beds) {
    const key = String(bed.wardId);
    if (!bedsByWard.has(key)) bedsByWard.set(key, []);
    bedsByWard.get(key).push(toBedDto(bed));
  }

  return {
    wards: wards.map((w) => ({
      ...toWardDto(w),
      beds: bedsByWard.get(String(w._id)) || [],
    })),
  };
}

async function assertDailyRateService(serviceId) {
  const svc = await ServiceCatalog.findById(serviceId).lean();
  if (!svc) {
    throw new NotFoundError('dailyRateServiceId ServiceCatalog item not found.');
  }
  if (!svc.isActive) {
    throw new ConflictError(`Service "${svc.code}" is inactive.`);
  }
  if (svc.category !== 'bed_charge') {
    throw new ValidationError(
      `dailyRateServiceId must reference a ServiceCatalog item with category "bed_charge".`
    );
  }
  return svc;
}

export async function createWard(payload, actor, ipAddress = null) {
  const normalizedCode = payload.code.trim().toUpperCase();
  const normalizedName = payload.name.trim();

  const dup = await Ward.findOne({
    $or: [{ code: normalizedCode }, { name: normalizedName }],
  }).lean();
  if (dup) {
    throw new ConflictError('Ward code or name already exists.');
  }

  if (payload.departmentId) {
    const dept = await Department.findById(payload.departmentId).select('_id').lean();
    if (!dept) throw new NotFoundError('Department not found.');
  }

  await assertDailyRateService(payload.dailyRateServiceId);

  const created = await Ward.create({
    code: normalizedCode,
    name: normalizedName,
    wardType: payload.wardType,
    departmentId: payload.departmentId || null,
    floor: payload.floor?.trim() || '',
    dailyRateServiceId: payload.dailyRateServiceId,
    isActive: payload.isActive ?? true,
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'WARD_CREATED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Ward',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { code: created.code, wardType: created.wardType },
    ipAddress,
  });

  const populated = await Ward.findById(created._id)
    .populate('departmentId', 'code name')
    .populate('dailyRateServiceId', 'code name unitPrice')
    .lean();
  return toWardDto(populated);
}

export async function updateWard(id, payload, actor, ipAddress = null) {
  const ward = await Ward.findById(id);
  if (!ward) {
    throw new NotFoundError('Ward not found.');
  }

  if (payload.name !== undefined) {
    const normalizedName = payload.name.trim();
    const dup = await Ward.findOne({ name: normalizedName, _id: { $ne: id } }).lean();
    if (dup) throw new ConflictError(`Ward name "${normalizedName}" already exists.`);
    ward.name = normalizedName;
  }

  if (payload.departmentId !== undefined) {
    if (payload.departmentId) {
      const dept = await Department.findById(payload.departmentId).select('_id').lean();
      if (!dept) throw new NotFoundError('Department not found.');
    }
    ward.departmentId = payload.departmentId || null;
  }

  if (payload.dailyRateServiceId !== undefined) {
    await assertDailyRateService(payload.dailyRateServiceId);
    ward.dailyRateServiceId = payload.dailyRateServiceId;
  }

  if (payload.wardType !== undefined) ward.wardType = payload.wardType;
  if (payload.floor !== undefined) ward.floor = payload.floor.trim();
  if (payload.isActive !== undefined) ward.isActive = payload.isActive;

  await ward.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'WARD_UPDATED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Ward',
    resourceId: ward._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { code: ward.code, updatedFields: Object.keys(payload) },
    ipAddress,
  });

  const populated = await Ward.findById(ward._id)
    .populate('departmentId', 'code name')
    .populate('dailyRateServiceId', 'code name unitPrice')
    .lean();
  return toWardDto(populated);
}

export async function createBed(wardId, payload, actor, ipAddress = null) {
  const ward = await Ward.findById(wardId).lean();
  if (!ward) {
    throw new NotFoundError('Ward not found.');
  }

  const normalizedNumber = payload.bedNumber.trim();
  const dup = await Bed.findOne({ wardId, bedNumber: normalizedNumber }).lean();
  if (dup) {
    throw new ConflictError(`Bed "${normalizedNumber}" already exists in ward ${ward.code}.`);
  }

  const created = await Bed.create({
    wardId,
    bedNumber: normalizedNumber,
    status: 'Available',
    currentAdmissionId: null,
    isActive: payload.isActive ?? true,
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'BED_CREATED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Bed',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { wardCode: ward.code, bedNumber: created.bedNumber },
    ipAddress,
  });

  return toBedDto(created);
}

export async function updateBedStatus(bedId, payload, actor, ipAddress = null) {
  const bed = await Bed.findById(bedId);
  if (!bed) {
    throw new NotFoundError('Bed not found.');
  }

  // Decision #1: Occupied status can ONLY be changed by Admission workflow
  if (bed.status === 'Occupied') {
    throw new ConflictError('Occupied beds can only be released through the Admission workflow.');
  }

  const nextStatus = payload.status;
  const allowed =
    (bed.status === 'Cleaning' && nextStatus === 'Available') ||
    (bed.status === 'Maintenance' && nextStatus === 'Available') ||
    (bed.status === 'Available' && nextStatus === 'Maintenance');

  if (!allowed) {
    throw new ConflictError(
      `Invalid bed status transition from "${bed.status}" to "${nextStatus}".`
    );
  }

  const previousStatus = bed.status;
  bed.status = nextStatus;
  await bed.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'BED_STATUS_UPDATED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Bed',
    resourceId: bed._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      bedNumber: bed.bedNumber,
      previousStatus,
      newStatus: nextStatus,
    },
    ipAddress,
  });

  return toBedDto(bed);
}
