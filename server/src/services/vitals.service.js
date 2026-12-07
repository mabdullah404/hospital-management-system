import { AuthorizationError, NotFoundError, ValidationError } from '../errors/AppError.js';
import { Appointment } from '../models/Appointment.js';
import { Patient } from '../models/Patient.js';
import { Vitals } from '../models/Vitals.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';
import { assertClinicalPatientAccess } from './patient.service.js';

function toVitalsDto(doc) {
  const recorder =
    doc.recordedBy && typeof doc.recordedBy === 'object' && doc.recordedBy._id
      ? { id: String(doc.recordedBy._id), fullName: doc.recordedBy.fullName, role: doc.recordedBy.role }
      : null;

  return {
    id: String(doc._id),
    patientId: String(doc.patientId),
    appointmentId: doc.appointmentId ? String(doc.appointmentId) : null,
    admissionId: doc.admissionId ? String(doc.admissionId) : null,
    systolicBp: doc.systolicBp ?? null,
    diastolicBp: doc.diastolicBp ?? null,
    heartRate: doc.heartRate ?? null,
    temperatureC: doc.temperatureC ?? null,
    respiratoryRate: doc.respiratoryRate ?? null,
    spo2: doc.spo2 ?? null,
    weightKg: doc.weightKg ?? null,
    heightCm: doc.heightCm ?? null,
    notes: doc.notes || '',
    recordedBy: recorder ? recorder.id : String(doc.recordedBy),
    recorder,
    recordedAt: doc.recordedAt,
    createdAt: doc.createdAt,
  };
}

/**
 * Record patient vital signs (`nurse` or `doctor` within clinical care scope).
 */
export async function recordVitals(payload, actor, ipAddress = null) {
  const patient = await Patient.findById(payload.patientId);
  if (!patient) {
    throw new NotFoundError('Patient not found');
  }
  if (!patient.isActive) {
    throw new ValidationError('Cannot record vitals for an inactive patient.');
  }

  await assertClinicalPatientAccess(actor, patient, ipAddress);

  if (payload.appointmentId) {
    const appointment = await Appointment.findById(payload.appointmentId).lean();
    if (!appointment) {
      throw new NotFoundError('Linked appointment not found');
    }
    if (String(appointment.patientId) !== String(patient._id)) {
      throw new ValidationError('Linked appointment does not belong to this patient.');
    }
  }

  const created = await Vitals.create({
    patientId: patient._id,
    appointmentId: payload.appointmentId || null,
    admissionId: payload.admissionId || null,
    systolicBp: payload.systolicBp,
    diastolicBp: payload.diastolicBp,
    heartRate: payload.heartRate,
    temperatureC: payload.temperatureC,
    respiratoryRate: payload.respiratoryRate,
    spo2: payload.spo2,
    weightKg: payload.weightKg,
    heightCm: payload.heightCm,
    notes: payload.notes?.trim() || '',
    recordedBy: actor.id,
    recordedAt: new Date(),
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'VITALS_RECORDED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Vitals',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      patientId: String(patient._id),
      appointmentId: created.appointmentId ? String(created.appointmentId) : null,
    },
    ipAddress,
  });

  const populated = await Vitals.findById(created._id)
    .populate('recordedBy', 'fullName role')
    .lean();

  return toVitalsDto(populated);
}

/**
 * List patient vitals sorted descending by recordedAt (`doctor`, `nurse`, or owning `patient`).
 */
export async function listPatientVitals(patientId, query = {}, actor, ipAddress = null) {
  const patient = await Patient.findById(patientId);
  if (!patient) {
    throw new NotFoundError('Patient not found');
  }

  if (actor.role === ROLES.PATIENT) {
    if (!patient.userId || String(patient.userId) !== String(actor.id)) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Vitals',
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_vitals_ownership_mismatch' },
        ipAddress,
      });
      throw new AuthorizationError('Patients may only view their own vital signs.');
    }
  } else {
    await assertClinicalPatientAccess(actor, patient, ipAddress);
  }

  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });

  const [vitals, total] = await Promise.all([
    Vitals.find({ patientId: patient._id })
      .populate('recordedBy', 'fullName role')
      .sort({ recordedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Vitals.countDocuments({ patientId: patient._id }),
  ]);

  return {
    vitals: vitals.map(toVitalsDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export { toVitalsDto };
