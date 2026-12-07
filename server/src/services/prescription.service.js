import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { generateSequenceId } from '../models/Counter.js';
import { Encounter } from '../models/Encounter.js';
import { Patient } from '../models/Patient.js';
import { Prescription } from '../models/Prescription.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';
import { assertClinicalPatientAccess, getCareScopePatientIds } from './patient.service.js';

export function toPrescriptionDto(doc) {
  const patientObj =
    doc.patientId && typeof doc.patientId === 'object' && doc.patientId._id
      ? {
          id: String(doc.patientId._id),
          mrn: doc.patientId.mrn,
          fullName: `${doc.patientId.firstName || ''} ${doc.patientId.lastName || ''}`.trim(),
        }
      : null;

  const doctorObj =
    doc.doctorId && typeof doc.doctorId === 'object' && doc.doctorId._id
      ? { id: String(doc.doctorId._id), fullName: doc.doctorId.fullName }
      : null;

  const encounterObj =
    doc.encounterId && typeof doc.encounterId === 'object' && doc.encounterId._id
      ? {
          id: String(doc.encounterId._id),
          encounterNo: doc.encounterId.encounterNo,
          status: doc.encounterId.status,
        }
      : null;

  return {
    id: String(doc._id),
    prescriptionNo: doc.prescriptionNo,
    encounterId: encounterObj ? encounterObj.id : String(doc.encounterId),
    encounter: encounterObj,
    patientId: patientObj ? patientObj.id : String(doc.patientId),
    patient: patientObj,
    doctorId: doctorObj ? doctorObj.id : String(doc.doctorId),
    doctor: doctorObj,
    medications: (doc.medications || []).map((item) => ({
      medicationId: item.medicationId ? String(item.medicationId) : null,
      name: item.name,
      dosage: item.dosage,
      frequency: item.frequency,
      duration: item.duration,
      route: item.route,
      instructions: item.instructions || '',
      quantityPrescribed: item.quantityPrescribed ?? null,
      quantityDispensed: item.quantityDispensed ?? 0,
    })),
    notes: doc.notes || '',
    status: doc.status,
    dispenseStatus: doc.dispenseStatus,
    dispensedBy: doc.dispensedBy ? String(doc.dispensedBy) : null,
    dispensedAt: doc.dispensedAt || null,
    finalizedAt: doc.finalizedAt || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function normalizeMedicationsInput(medications) {
  return medications.map((item) => ({
    medicationId: item.medicationId || null,
    name: item.name.trim(),
    dosage: item.dosage.trim(),
    frequency: item.frequency.trim(),
    duration: item.duration.trim(),
    route: item.route.trim(),
    instructions: item.instructions?.trim() || '',
    quantityPrescribed: item.quantityPrescribed ?? null,
    quantityDispensed: 0,
  }));
}

async function fetchPopulatedPrescription(id) {
  return Prescription.findById(id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('doctorId', 'fullName')
    .populate('encounterId', 'encounterNo status')
    .lean();
}

/**
 * Create a new digital prescription (`doctor` only) linked to a Draft or Finalized
 * Encounter within the doctor's TD-02 clinical care scope.
 */
export async function createPrescription(payload, actor, ipAddress = null) {
  const encounter = await Encounter.findById(payload.encounterId).lean();
  if (!encounter) {
    throw new NotFoundError('Encounter not found');
  }

  const patient = await Patient.findById(encounter.patientId);
  if (!patient) {
    throw new NotFoundError('Patient not found');
  }
  if (!patient.isActive) {
    throw new ValidationError('Cannot create prescription for an inactive patient.');
  }

  await assertClinicalPatientAccess(actor, patient, ipAddress);

  if (encounter.status === 'Draft' && String(encounter.doctorId) !== String(actor.id)) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Encounter',
      resourceId: encounter._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'other_doctor_draft_encounter_prescription' },
      ipAddress,
    });
    throw new AuthorizationError('Cannot prescribe against another doctor’s Draft encounter.');
  }

  const shouldFinalize = Boolean(payload.finalize);
  const now = new Date();
  const prescriptionNo = await generateSequenceId('RX');

  const created = await Prescription.create({
    prescriptionNo,
    encounterId: encounter._id,
    patientId: patient._id,
    doctorId: actor.id,
    medications: normalizeMedicationsInput(payload.medications),
    notes: payload.notes?.trim() || '',
    status: shouldFinalize ? 'Finalized' : 'Draft',
    dispenseStatus: 'Pending',
    finalizedAt: shouldFinalize ? now : null,
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PRESCRIPTION_CREATED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Prescription',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      prescriptionNo: created.prescriptionNo,
      patientId: String(patient._id),
      encounterId: String(encounter._id),
      status: created.status,
      medicationCount: created.medications.length,
    },
    ipAddress,
  });

  if (shouldFinalize) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PRESCRIPTION_FINALIZED',
      domain: AUDIT_DOMAINS.CLINICAL,
      resourceType: 'Prescription',
      resourceId: created._id,
      outcome: AUDIT_OUTCOMES.SUCCESS,
      metadata: {
        prescriptionNo: created.prescriptionNo,
        patientId: String(patient._id),
        encounterId: String(encounter._id),
      },
      ipAddress,
    });
  }

  const populated = await fetchPopulatedPrescription(created._id);
  return toPrescriptionDto(populated);
}

/**
 * List prescriptions scoped strictly by caller role and TD-02 care scope.
 */
export async function listPrescriptions(query = {}, actor, ipAddress = null) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const filter = {};

  if (query.encounterId) {
    filter.encounterId = query.encounterId;
  }

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (query.patientId && (!patient || String(query.patientId) !== String(patient._id))) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Prescription',
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_cross_patient_prescription_query' },
        ipAddress,
      });
      throw new AuthorizationError('Patients may only view their own prescriptions.');
    }

    if (!patient || (query.status && query.status !== 'Finalized')) {
      return {
        prescriptions: [],
        meta: buildPaginationMeta({ page, limit, total: 0 }),
      };
    }

    filter.patientId = patient._id;
    filter.status = 'Finalized';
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
          prescriptions: [],
          meta: buildPaginationMeta({ page, limit, total: 0 }),
        };
      }
      filter.patientId = { $in: careScopeIds };
    }

    if (actor.role === ROLES.NURSE) {
      if (query.status && query.status !== 'Finalized') {
        return {
          prescriptions: [],
          meta: buildPaginationMeta({ page, limit, total: 0 }),
        };
      }
      filter.status = 'Finalized';
    } else {
      // Doctor: Finalized prescriptions in care scope OR own Draft prescriptions
      if (query.status === 'Draft') {
        filter.status = 'Draft';
        filter.doctorId = actor.id;
      } else if (query.status === 'Finalized') {
        filter.status = 'Finalized';
      } else if (query.status === 'Cancelled') {
        filter.status = 'Cancelled';
        filter.doctorId = actor.id;
      } else {
        filter.$or = [{ status: 'Finalized' }, { status: 'Draft', doctorId: actor.id }];
      }
    }
  }

  const [docs, total] = await Promise.all([
    Prescription.find(filter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('doctorId', 'fullName')
      .populate('encounterId', 'encounterNo status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Prescription.countDocuments(filter),
  ]);

  return {
    prescriptions: docs.map(toPrescriptionDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

/**
 * Retrieve a single prescription enforcing role, TD-02 care scope, and Draft privacy.
 */
export async function getPrescriptionById(prescriptionId, actor, ipAddress = null) {
  const doc = await Prescription.findById(prescriptionId)
    .populate('patientId', 'mrn firstName lastName userId assignedClinicianIds')
    .populate('doctorId', 'fullName')
    .populate('encounterId', 'encounterNo status')
    .lean();

  if (!doc) {
    throw new NotFoundError('Prescription not found');
  }

  if (actor.role === ROLES.PATIENT) {
    const ownerUserId = doc.patientId?.userId ? String(doc.patientId.userId) : null;
    if (!ownerUserId || ownerUserId !== String(actor.id) || doc.status !== 'Finalized') {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Prescription',
        resourceId: doc._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_prescription_access_denied' },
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

    if (actor.role === ROLES.NURSE && doc.status !== 'Finalized') {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Prescription',
        resourceId: doc._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'nurse_draft_prescription_denied' },
        ipAddress,
      });
      throw new AuthorizationError('Nurses may only view finalized prescriptions.');
    }

    const authorId = doc.doctorId?._id ? String(doc.doctorId._id) : String(doc.doctorId);
    if (actor.role === ROLES.DOCTOR && doc.status === 'Draft' && authorId !== String(actor.id)) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Prescription',
        resourceId: doc._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'other_doctor_draft_prescription_denied' },
        ipAddress,
      });
      throw new AuthorizationError('Only the authoring doctor may view a Draft prescription.');
    }
  }

  return toPrescriptionDto(doc);
}

/**
 * Update a Draft prescription (authoring doctor only; Finalized returns 409).
 */
export async function updateDraftPrescription(prescriptionId, payload, actor, ipAddress = null) {
  const prescription = await Prescription.findById(prescriptionId);
  if (!prescription) {
    throw new NotFoundError('Prescription not found');
  }

  if (String(prescription.doctorId) !== String(actor.id)) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Prescription',
      resourceId: prescription._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'non_author_prescription_update' },
      ipAddress,
    });
    throw new AuthorizationError('Only the authoring doctor can modify this prescription.');
  }

  if (prescription.status !== 'Draft') {
    throw new ConflictError('Finalized or cancelled prescriptions cannot be modified.');
  }

  if (payload.medications !== undefined) {
    prescription.medications = normalizeMedicationsInput(payload.medications);
  }
  if (payload.notes !== undefined) {
    prescription.notes = payload.notes.trim();
  }

  await prescription.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PRESCRIPTION_UPDATED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Prescription',
    resourceId: prescription._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      prescriptionNo: prescription.prescriptionNo,
      patientId: String(prescription.patientId),
      medicationCount: prescription.medications.length,
    },
    ipAddress,
  });

  const populated = await fetchPopulatedPrescription(prescription._id);
  return toPrescriptionDto(populated);
}

/**
 * Finalize a Draft prescription (authoring doctor only; immutable thereafter).
 */
export async function finalizePrescription(prescriptionId, actor, ipAddress = null) {
  const prescription = await Prescription.findById(prescriptionId);
  if (!prescription) {
    throw new NotFoundError('Prescription not found');
  }

  if (String(prescription.doctorId) !== String(actor.id)) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Prescription',
      resourceId: prescription._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'non_author_prescription_finalize' },
      ipAddress,
    });
    throw new AuthorizationError('Only the authoring doctor can finalize this prescription.');
  }

  if (prescription.status !== 'Draft') {
    throw new ConflictError('Prescription is already finalized or cancelled.');
  }

  prescription.status = 'Finalized';
  prescription.finalizedAt = new Date();
  await prescription.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PRESCRIPTION_FINALIZED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Prescription',
    resourceId: prescription._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      prescriptionNo: prescription.prescriptionNo,
      patientId: String(prescription.patientId),
      encounterId: String(prescription.encounterId),
    },
    ipAddress,
  });

  const populated = await fetchPopulatedPrescription(prescription._id);
  return toPrescriptionDto(populated);
}
