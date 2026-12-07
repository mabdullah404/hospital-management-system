import { AuthorizationError, NotFoundError } from '../errors/AppError.js';
import { Encounter } from '../models/Encounter.js';
import { LabOrder } from '../models/LabOrder.js';
import { Patient } from '../models/Patient.js';
import { Prescription } from '../models/Prescription.js';
import { Vitals } from '../models/Vitals.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { recordAuditEvent } from './audit.service.js';
import { toEncounterDto } from './encounter.service.js';
import { toLabOrderDto } from './lab.service.js';
import { assertClinicalPatientAccess } from './patient.service.js';
import { toPrescriptionDto } from './prescription.service.js';
import { toVitalsDto } from './vitals.service.js';

/**
 * Consolidated Patient EMR aggregation (TD-03):
 * Returns patient clinical header, recent vitals, and encounters (`Finalized` only for
 * patient/nurse; `Finalized` + own `Draft`s for doctor).
 */
export async function getConsolidatedPatientEmr(patientId, actor, ipAddress = null) {
  const patient = await Patient.findById(patientId).lean();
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
        resourceType: 'Patient',
        resourceId: patient._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_emr_ownership_mismatch' },
        ipAddress,
      });
      throw new AuthorizationError('Patients may only view their own EMR.');
    }
  } else {
    await assertClinicalPatientAccess(actor, patient, ipAddress);
  }

  const encounterFilter = { patientId: patient._id };
  const prescriptionFilter = { patientId: patient._id };
  const labFilter = { patientId: patient._id };
  if (actor.role === ROLES.PATIENT) {
    encounterFilter.status = 'Finalized';
    prescriptionFilter.status = 'Finalized';
    labFilter.status = 'Published';
  } else if (actor.role === ROLES.NURSE) {
    encounterFilter.status = 'Finalized';
    prescriptionFilter.status = 'Finalized';
    labFilter.status = { $ne: 'Cancelled' };
  } else {
    encounterFilter.$or = [{ status: 'Finalized' }, { doctorId: actor.id }];
    prescriptionFilter.$or = [{ status: 'Finalized' }, { status: 'Draft', doctorId: actor.id }];
    labFilter.status = { $ne: 'Cancelled' };
  }

  const [recentVitals, encounters, prescriptions, labOrders] = await Promise.all([
    Vitals.find({ patientId: patient._id })
      .populate('recordedBy', 'fullName role')
      .sort({ recordedAt: -1 })
      .limit(20)
      .lean(),
    Encounter.find(encounterFilter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('doctorId', 'fullName')
      .populate('addendums.addedBy', 'fullName')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Prescription.find(prescriptionFilter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('doctorId', 'fullName')
      .populate('encounterId', 'encounterNo status')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    LabOrder.find(labFilter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('orderedBy', 'fullName')
      .populate('sampleCollectedBy', 'fullName')
      .populate('publishedBy', 'fullName')
      .populate('attachmentFileIds')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
  ]);

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'EMR_VIEWED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Patient',
    resourceId: patient._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      mrn: patient.mrn,
    },
    ipAddress,
  });

  return {
    patient: {
      id: String(patient._id),
      mrn: patient.mrn,
      fullName: `${patient.firstName} ${patient.lastName}`.trim(),
      dateOfBirth: patient.dateOfBirth,
      gender: patient.gender,
      bloodGroup: patient.bloodGroup,
      allergies: patient.allergies || [],
      chronicConditions: patient.chronicConditions || [],
      isActive: Boolean(patient.isActive),
    },
    recentVitals: recentVitals.map(toVitalsDto),
    encounters: encounters.map(toEncounterDto),
    prescriptions: prescriptions.map(toPrescriptionDto),
    labOrders: labOrders.map(toLabOrderDto),
  };
}
