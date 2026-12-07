import fs from 'node:fs/promises';
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { generateSequenceId } from '../models/Counter.js';
import { Encounter } from '../models/Encounter.js';
import { LabOrder } from '../models/LabOrder.js';
import { Patient } from '../models/Patient.js';
import { ServiceCatalog } from '../models/ServiceCatalog.js';
import { StoredFile } from '../models/StoredFile.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';
import {
  resolveSafeStoragePath,
  saveValidatedLabAttachment,
  toStoredFileDto,
} from './fileStorage.service.js';
import { assertClinicalPatientAccess, getCareScopePatientIds } from './patient.service.js';

export function toLabOrderDto(doc) {
  const patientObj =
    doc.patientId && typeof doc.patientId === 'object' && doc.patientId._id
      ? {
          id: String(doc.patientId._id),
          mrn: doc.patientId.mrn,
          fullName: `${doc.patientId.firstName || ''} ${doc.patientId.lastName || ''}`.trim(),
        }
      : null;

  const orderedByObj =
    doc.orderedBy && typeof doc.orderedBy === 'object' && doc.orderedBy._id
      ? { id: String(doc.orderedBy._id), fullName: doc.orderedBy.fullName }
      : null;

  const collectedByObj =
    doc.sampleCollectedBy &&
    typeof doc.sampleCollectedBy === 'object' &&
    doc.sampleCollectedBy._id
      ? { id: String(doc.sampleCollectedBy._id), fullName: doc.sampleCollectedBy.fullName }
      : null;

  const publishedByObj =
    doc.publishedBy && typeof doc.publishedBy === 'object' && doc.publishedBy._id
      ? { id: String(doc.publishedBy._id), fullName: doc.publishedBy.fullName }
      : null;

  const attachments = Array.isArray(doc.attachmentFileIds)
    ? doc.attachmentFileIds
        .filter((f) => f && typeof f === 'object' && f._id)
        .map(toStoredFileDto)
    : [];

  return {
    id: String(doc._id),
    orderNo: doc.orderNo,
    patientId: patientObj ? patientObj.id : String(doc.patientId),
    patient: patientObj,
    encounterId: doc.encounterId ? String(doc.encounterId._id || doc.encounterId) : null,
    admissionId: doc.admissionId ? String(doc.admissionId) : null,
    orderedBy: orderedByObj ? orderedByObj.id : String(doc.orderedBy),
    orderedByDoctor: orderedByObj,
    serviceId: String(doc.serviceId?._id || doc.serviceId),
    testName: doc.testName,
    priority: doc.priority,
    clinicalIndication: doc.clinicalIndication || '',
    status: doc.status,
    sampleCollectedBy: collectedByObj
      ? collectedByObj.id
      : doc.sampleCollectedBy
        ? String(doc.sampleCollectedBy)
        : null,
    sampleCollector: collectedByObj,
    sampleCollectedAt: doc.sampleCollectedAt || null,
    results: (doc.results || []).map((r) => ({
      parameter: r.parameter,
      value: r.value,
      unit: r.unit || '',
      referenceRange: r.referenceRange || '',
      flag: r.flag || 'Normal',
    })),
    interpretation: doc.interpretation || '',
    attachmentFileIds: (doc.attachmentFileIds || []).map((f) => String(f._id || f)),
    attachments,
    publishedBy: publishedByObj
      ? publishedByObj.id
      : doc.publishedBy
        ? String(doc.publishedBy)
        : null,
    publisher: publishedByObj,
    publishedAt: doc.publishedAt || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function fetchPopulatedLabOrder(id) {
  return LabOrder.findById(id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('orderedBy', 'fullName')
    .populate('sampleCollectedBy', 'fullName')
    .populate('publishedBy', 'fullName')
    .populate('attachmentFileIds')
    .lean();
}

function assertCanPublishOrAttachLab(actor, ipAddress, resourceId) {
  if (actor.role === ROLES.DOCTOR) return;
  if (actor.role === ROLES.NURSE && actor.permissions?.canPublishLabResults === true) {
    return;
  }
  throw new AuthorizationError(
    'Only a Doctor or an explicitly authorized Nurse (canPublishLabResults) can perform this action.'
  );
}

/**
 * Create a new Laboratory Order (`doctor` only) from an active `laboratory` ServiceCatalog item.
 */
export async function createLabOrder(payload, actor, ipAddress = null) {
  const patient = await Patient.findById(payload.patientId);
  if (!patient) {
    throw new NotFoundError('Patient not found');
  }
  if (!patient.isActive) {
    throw new ValidationError('Cannot create lab order for an inactive patient.');
  }

  await assertClinicalPatientAccess(actor, patient, ipAddress);

  const service = await ServiceCatalog.findById(payload.serviceId).lean();
  if (!service) {
    throw new NotFoundError('Laboratory service catalog item not found');
  }
  if (!service.isActive || service.category !== 'laboratory') {
    throw new ValidationError('Selected service must be an active laboratory catalog item.');
  }

  if (payload.encounterId) {
    const encounter = await Encounter.findById(payload.encounterId).lean();
    if (!encounter) {
      throw new NotFoundError('Linked encounter not found');
    }
    if (String(encounter.patientId) !== String(patient._id)) {
      throw new ValidationError('Linked encounter does not belong to this patient.');
    }
    if (encounter.status === 'Draft' && String(encounter.doctorId) !== String(actor.id)) {
      throw new AuthorizationError('Cannot order labs against another doctor’s Draft encounter.');
    }
  }

  const orderNo = await generateSequenceId('LAB');
  const created = await LabOrder.create({
    orderNo,
    patientId: patient._id,
    encounterId: payload.encounterId || null,
    admissionId: payload.admissionId || null,
    orderedBy: actor.id,
    serviceId: service._id,
    testName: service.name,
    priority: payload.priority || 'Routine',
    clinicalIndication: payload.clinicalIndication?.trim() || '',
    status: 'Ordered',
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'LAB_ORDER_CREATED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'LabOrder',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      orderNo: created.orderNo,
      patientId: String(patient._id),
      serviceCode: service.code,
      priority: created.priority,
    },
    ipAddress,
  });

  const populated = await fetchPopulatedLabOrder(created._id);
  return toLabOrderDto(populated);
}

/**
 * List Laboratory Orders scoped by caller role and TD-02 care scope.
 */
export async function listLabOrders(query = {}, actor, ipAddress = null) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const filter = {};

  if (query.priority) {
    filter.priority = query.priority;
  }

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (query.patientId && (!patient || String(query.patientId) !== String(patient._id))) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'LabOrder',
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_cross_patient_lab_query' },
        ipAddress,
      });
      throw new AuthorizationError('Patients may only view their own published lab reports.');
    }
    if (!patient || (query.status && query.status !== 'Published')) {
      return {
        labOrders: [],
        meta: buildPaginationMeta({ page, limit, total: 0 }),
      };
    }
    filter.patientId = patient._id;
    filter.status = 'Published';
  } else {
    if (query.patientId) {
      const patient = await Patient.findById(query.patientId);
      if (!patient) {
        throw new NotFoundError('Patient not found');
      }
      await assertClinicalPatientAccess(actor, patient, ipAddress);
      filter.patientId = patient._id;
    } else {
      const careScopeIds = await getCareScopePatientIds(actor);
      if (careScopeIds.length === 0) {
        return {
          labOrders: [],
          meta: buildPaginationMeta({ page, limit, total: 0 }),
        };
      }
      filter.patientId = { $in: careScopeIds };
    }
    if (query.status) {
      filter.status = query.status;
    }
  }

  const [docs, total] = await Promise.all([
    LabOrder.find(filter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('orderedBy', 'fullName')
      .populate('sampleCollectedBy', 'fullName')
      .populate('publishedBy', 'fullName')
      .populate('attachmentFileIds')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabOrder.countDocuments(filter),
  ]);

  return {
    labOrders: docs.map(toLabOrderDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

/**
 * Retrieve a single LabOrder enforcing TD-02 care scope and patient Published-only rule.
 */
export async function getLabOrderById(labOrderId, actor, ipAddress = null) {
  const doc = await LabOrder.findById(labOrderId)
    .populate('patientId', 'mrn firstName lastName userId assignedClinicianIds')
    .populate('orderedBy', 'fullName')
    .populate('sampleCollectedBy', 'fullName')
    .populate('publishedBy', 'fullName')
    .populate('attachmentFileIds')
    .lean();

  if (!doc) {
    throw new NotFoundError('Laboratory order not found');
  }

  if (actor.role === ROLES.PATIENT) {
    const ownerUserId = doc.patientId?.userId ? String(doc.patientId.userId) : null;
    if (!ownerUserId || ownerUserId !== String(actor.id) || doc.status !== 'Published') {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'LabOrder',
        resourceId: doc._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_lab_access_denied' },
        ipAddress,
      });
      throw new AuthorizationError('Access denied.');
    }
  } else {
    const patient = await Patient.findById(doc.patientId?._id || doc.patientId);
    if (!patient) {
      throw new NotFoundError('Patient not found');
    }
    await assertClinicalPatientAccess(actor, patient, ipAddress);
  }

  return toLabOrderDto(doc);
}

/**
 * Transition LabOrder sample/processing/cancellation status.
 */
export async function updateLabOrderStatus(labOrderId, nextStatus, actor, ipAddress = null) {
  const lab = await LabOrder.findById(labOrderId);
  if (!lab) {
    throw new NotFoundError('Laboratory order not found');
  }

  const patient = await Patient.findById(lab.patientId);
  if (!patient) {
    throw new NotFoundError('Patient not found');
  }

  await assertClinicalPatientAccess(actor, patient, ipAddress);

  if (lab.status === 'Published' || lab.status === 'Cancelled') {
    throw new ConflictError(`Cannot update status once laboratory order is ${lab.status}.`);
  }

  const previousStatus = lab.status;

  if (nextStatus === 'Sample_Collected') {
    if (actor.role !== ROLES.NURSE) {
      throw new AuthorizationError('Only a Nurse can record sample collection.');
    }
    if (previousStatus !== 'Ordered') {
      throw new ConflictError('Sample collection is allowed only when status is Ordered.');
    }
    lab.status = 'Sample_Collected';
    lab.sampleCollectedBy = actor.id;
    lab.sampleCollectedAt = new Date();
  } else if (nextStatus === 'In_Progress') {
    if (previousStatus !== 'Sample_Collected') {
      throw new ConflictError('Processing can start only after Sample_Collected.');
    }
    lab.status = 'In_Progress';
  } else if (nextStatus === 'Cancelled') {
    if (actor.role !== ROLES.DOCTOR) {
      throw new AuthorizationError('Only a Doctor can cancel a laboratory order.');
    }
    lab.status = 'Cancelled';
  } else {
    throw new ValidationError('Invalid target lab order status.');
  }

  await lab.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'LAB_STATUS_UPDATED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'LabOrder',
    resourceId: lab._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      orderNo: lab.orderNo,
      previousStatus,
      newStatus: lab.status,
    },
    ipAddress,
  });

  const populated = await fetchPopulatedLabOrder(lab._id);
  return toLabOrderDto(populated);
}

/**
 * Enter structured lab results / interpretation and optionally publish (`Doctor` or
 * explicitly authorized `Nurse` with `canPublishLabResults === true`).
 */
export async function enterAndPublishLabResults(labOrderId, payload, actor, ipAddress = null) {
  try {
    assertCanPublishOrAttachLab(actor, ipAddress, labOrderId);
  } catch (err) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'LabOrder',
      resourceId: labOrderId,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'nurse_missing_canPublishLabResults' },
      ipAddress,
    });
    throw err;
  }

  const lab = await LabOrder.findById(labOrderId);
  if (!lab) {
    throw new NotFoundError('Laboratory order not found');
  }

  const patient = await Patient.findById(lab.patientId);
  if (!patient) {
    throw new NotFoundError('Patient not found');
  }

  await assertClinicalPatientAccess(actor, patient, ipAddress);

  if (lab.status === 'Published' || lab.status === 'Cancelled') {
    throw new ConflictError(`Laboratory order is ${lab.status} and cannot be modified.`);
  }

  if (payload.results !== undefined) {
    lab.results = payload.results.map((r) => ({
      parameter: r.parameter.trim(),
      value: r.value.trim(),
      unit: r.unit?.trim() || '',
      referenceRange: r.referenceRange?.trim() || '',
      flag: r.flag || 'Normal',
    }));
  }

  if (payload.interpretation !== undefined) {
    lab.interpretation = payload.interpretation.trim();
  }

  if (payload.publish === true) {
    const hasResults = Array.isArray(lab.results) && lab.results.length > 0;
    const hasAttachments =
      Array.isArray(lab.attachmentFileIds) && lab.attachmentFileIds.length > 0;
    if (!hasResults && !hasAttachments) {
      throw new ValidationError(
        'Cannot publish laboratory order without at least one result parameter or attachment.'
      );
    }

    lab.status = 'Published';
    lab.publishedBy = actor.id;
    lab.publishedAt = new Date();
  }

  await lab.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: payload.publish === true ? 'LAB_RESULT_PUBLISHED' : 'LAB_RESULT_SAVED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'LabOrder',
    resourceId: lab._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      orderNo: lab.orderNo,
      patientId: String(lab.patientId),
      resultCount: lab.results.length,
      attachmentCount: lab.attachmentFileIds.length,
    },
    ipAddress,
  });

  const populated = await fetchPopulatedLabOrder(lab._id);
  return toLabOrderDto(populated);
}

/**
 * Attach a validated PDF/PNG/JPEG report file to a non-Cancelled, non-Published LabOrder.
 */
export async function attachFileToLabOrder(labOrderId, file, actor, ipAddress = null) {
  try {
    assertCanPublishOrAttachLab(actor, ipAddress, labOrderId);
  } catch (err) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'LabOrder',
      resourceId: labOrderId,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'nurse_missing_canPublishLabResults_upload' },
      ipAddress,
    });
    throw err;
  }

  const lab = await LabOrder.findById(labOrderId);
  if (!lab) {
    throw new NotFoundError('Laboratory order not found');
  }

  const patient = await Patient.findById(lab.patientId);
  if (!patient) {
    throw new NotFoundError('Patient not found');
  }

  await assertClinicalPatientAccess(actor, patient, ipAddress);

  if (lab.status === 'Cancelled' || lab.status === 'Published') {
    throw new ConflictError(`Cannot attach files to a ${lab.status} laboratory order.`);
  }

  const storedFile = await saveValidatedLabAttachment({
    file,
    labOrder: lab,
    actor,
    ipAddress,
  });

  try {
    lab.attachmentFileIds.push(storedFile._id);
    await lab.save();
  } catch (err) {
    await StoredFile.deleteOne({ _id: storedFile._id }).catch(() => {});
    await fs.unlink(resolveSafeStoragePath(storedFile.storageKey)).catch(() => {});
    throw err;
  }

  const populated = await fetchPopulatedLabOrder(lab._id);
  return {
    file: {
      id: String(storedFile._id),
      originalName: storedFile.originalName,
      mimeType: storedFile.mimeType,
      sizeBytes: storedFile.sizeBytes,
      linkedResourceType: storedFile.linkedResourceType,
      linkedResourceId: String(storedFile.linkedResourceId),
      patientId: storedFile.patientId ? String(storedFile.patientId) : null,
      uploadedBy: String(storedFile.uploadedBy),
      createdAt: storedFile.createdAt,
    },
    labOrder: toLabOrderDto(populated),
  };
}
