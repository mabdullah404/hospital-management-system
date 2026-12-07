import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { Appointment } from '../models/Appointment.js';
import { generateSequenceId } from '../models/Counter.js';
import { Encounter } from '../models/Encounter.js';
import { Patient } from '../models/Patient.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';
import {
  assertClinicalPatientAccess,
  executeWithOptionalTransaction,
  getCareScopePatientIds,
} from './patient.service.js';

const COMPLETABLE_APPOINTMENT_STATUSES = new Set(['Ready_For_Doctor', 'In_Consultation']);

export function toEncounterDto(doc) {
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

  return {
    id: String(doc._id),
    encounterNo: doc.encounterNo,
    patientId: patientObj ? patientObj.id : String(doc.patientId),
    patient: patientObj,
    doctorId: doctorObj ? doctorObj.id : String(doc.doctorId),
    doctor: doctorObj,
    appointmentId: doc.appointmentId ? String(doc.appointmentId) : null,
    admissionId: doc.admissionId ? String(doc.admissionId) : null,
    encounterType: doc.encounterType,
    chiefComplaint: doc.chiefComplaint,
    clinicalNotes: doc.clinicalNotes,
    diagnosis: doc.diagnosis || '',
    careInstructions: doc.careInstructions || '',
    status: doc.status,
    finalizedAt: doc.finalizedAt || null,
    finalizedBy: doc.finalizedBy ? String(doc.finalizedBy) : null,
    addendums: (doc.addendums || []).map((a) => ({
      note: a.note,
      addedBy: a.addedBy?._id ? String(a.addedBy._id) : String(a.addedBy),
      addedByName: a.addedBy?.fullName || null,
      addedAt: a.addedAt,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

/**
 * List clinical encounters scoped strictly by role and care-team authorization:
 * - `patient`: own Finalized encounters only (never Drafts)
 * - `doctor`: own encounters + Finalized historical encounters for patients in care scope
 * - `nurse`: Finalized encounters for patients in nurse care scope
 */
export async function listEncounters(query = {}, actor, ipAddress = null) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const filter = {};

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (!patient) {
      return {
        encounters: [],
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
      if (actor.role === ROLES.NURSE) {
        filter.status = 'Finalized';
      } else if (query.status) {
        if (query.status === 'Draft') {
          filter.doctorId = actor.id;
        }
        filter.status = query.status;
      } else {
        filter.$or = [{ status: 'Finalized' }, { doctorId: actor.id }];
      }
    } else {
      const carePatientIds = await getCareScopePatientIds(actor);
      if (actor.role === ROLES.NURSE) {
        filter.patientId = { $in: carePatientIds };
        filter.status = 'Finalized';
      } else {
        // Doctor without patientId filter
        if (query.status === 'Draft') {
          filter.doctorId = actor.id;
          filter.status = 'Draft';
        } else if (query.status === 'Finalized') {
          filter.status = 'Finalized';
          filter.$or = [{ doctorId: actor.id }, { patientId: { $in: carePatientIds } }];
        } else {
          filter.$or = [
            { doctorId: actor.id },
            { patientId: { $in: carePatientIds }, status: 'Finalized' },
          ];
        }
      }
    }
  }

  const [encounters, total] = await Promise.all([
    Encounter.find(filter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('doctorId', 'fullName')
      .populate('addendums.addedBy', 'fullName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Encounter.countDocuments(filter),
  ]);

  return {
    encounters: encounters.map(toEncounterDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

/**
 * Create a new Draft clinical encounter (`doctor` only, doctorId bound to actor.id).
 */
export async function createEncounter(payload, actor, ipAddress = null) {
  const patient = await Patient.findById(payload.patientId);
  if (!patient) {
    throw new NotFoundError('Patient not found');
  }
  if (!patient.isActive) {
    throw new ValidationError('Cannot create an encounter for an inactive patient.');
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
    if (String(appointment.doctorId) !== String(actor.id)) {
      throw new AuthorizationError('Linked appointment belongs to another doctor.');
    }
    if (['Cancelled', 'No_Show'].includes(appointment.status)) {
      throw new ConflictError('Cannot link encounter to a Cancelled or No_Show appointment.');
    }
  }

  const encounterNo = await generateSequenceId('ENC');
  const created = await Encounter.create({
    encounterNo,
    patientId: patient._id,
    doctorId: actor.id,
    appointmentId: payload.appointmentId || null,
    admissionId: payload.admissionId || null,
    encounterType: payload.encounterType,
    chiefComplaint: payload.chiefComplaint.trim(),
    clinicalNotes: payload.clinicalNotes.trim(),
    diagnosis: payload.diagnosis?.trim() || '',
    careInstructions: payload.careInstructions?.trim() || '',
    status: 'Draft',
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ENCOUNTER_CREATED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Encounter',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      encounterNo: created.encounterNo,
      patientId: String(patient._id),
      encounterType: created.encounterType,
    },
    ipAddress,
  });

  const populated = await Encounter.findById(created._id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('doctorId', 'fullName')
    .lean();

  return toEncounterDto(populated);
}

/**
 * Retrieve a single clinical encounter with strict Draft/Finalized and care-scope rules.
 */
export async function getEncounterById(encounterId, actor, ipAddress = null) {
  const encounter = await Encounter.findById(encounterId)
    .populate('patientId', 'mrn firstName lastName userId assignedClinicianIds')
    .populate('doctorId', 'fullName')
    .populate('addendums.addedBy', 'fullName')
    .lean();

  if (!encounter) {
    throw new NotFoundError('Encounter not found');
  }

  if (actor.role === ROLES.PATIENT) {
    const ownerUserId = encounter.patientId?.userId ? String(encounter.patientId.userId) : null;
    if (!ownerUserId || ownerUserId !== String(actor.id) || encounter.status !== 'Finalized') {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Encounter',
        resourceId: encounter._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_encounter_access_denied' },
        ipAddress,
      });
      throw new AuthorizationError('You do not have permission to view this encounter.');
    }
    return toEncounterDto(encounter);
  }

  const isAuthor = String(encounter.doctorId?._id || encounter.doctorId) === String(actor.id);

  if (encounter.status === 'Draft' && !isAuthor) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Encounter',
      resourceId: encounter._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'draft_encounter_author_only' },
      ipAddress,
    });
    throw new AuthorizationError('Only the authoring doctor may view a Draft encounter.');
  }

  if (!isAuthor) {
    await assertClinicalPatientAccess(actor, encounter.patientId, ipAddress);
  }

  return toEncounterDto(encounter);
}

/**
 * Update an unfinalized Draft encounter (`doctor` author only).
 */
export async function updateDraftEncounter(encounterId, payload, actor, ipAddress = null) {
  const encounter = await Encounter.findById(encounterId);
  if (!encounter) {
    throw new NotFoundError('Encounter not found');
  }

  if (String(encounter.doctorId) !== String(actor.id)) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Encounter',
      resourceId: encounter._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'encounter_update_author_only' },
      ipAddress,
    });
    throw new AuthorizationError('Only the authoring doctor may update this encounter.');
  }

  if (encounter.status === 'Finalized') {
    throw new ConflictError('Finalized encounters cannot be modified; submit an addendum instead.');
  }

  if (payload.chiefComplaint !== undefined) {
    encounter.chiefComplaint = payload.chiefComplaint.trim();
  }
  if (payload.clinicalNotes !== undefined) {
    encounter.clinicalNotes = payload.clinicalNotes.trim();
  }
  if (payload.diagnosis !== undefined) {
    encounter.diagnosis = payload.diagnosis.trim();
  }
  if (payload.careInstructions !== undefined) {
    encounter.careInstructions = payload.careInstructions.trim();
  }

  await encounter.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ENCOUNTER_UPDATED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Encounter',
    resourceId: encounter._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      encounterNo: encounter.encounterNo,
      updatedFields: Object.keys(payload),
    },
    ipAddress,
  });

  const populated = await Encounter.findById(encounter._id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('doctorId', 'fullName')
    .populate('addendums.addedBy', 'fullName')
    .lean();

  return toEncounterDto(populated);
}

/**
 * Finalize a Draft encounter (`doctor` author only, diagnosis required).
 * When `completeAppointment: true`, atomically completes the linked appointment from
 * `Ready_For_Doctor` or `In_Consultation` using MongoDB transactions with compensating fallback.
 */
export async function finalizeEncounter(encounterId, payload = {}, actor, ipAddress = null) {
  const encounter = await Encounter.findById(encounterId);
  if (!encounter) {
    throw new NotFoundError('Encounter not found');
  }

  if (String(encounter.doctorId) !== String(actor.id)) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Encounter',
      resourceId: encounter._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'encounter_finalize_author_only' },
      ipAddress,
    });
    throw new AuthorizationError('Only the authoring doctor may finalize this encounter.');
  }

  if (encounter.status === 'Finalized') {
    throw new ConflictError('Encounter is already finalized.');
  }

  if (!encounter.diagnosis || !encounter.diagnosis.trim()) {
    throw new ValidationError('Diagnosis is required prior to finalizing an encounter.');
  }

  const completeAppointment = Boolean(payload?.completeAppointment);
  let linkedAppointment = null;

  if (completeAppointment) {
    if (!encounter.appointmentId) {
      throw new ValidationError('Cannot complete appointment: encounter is not linked to an appointment.');
    }
    linkedAppointment = await Appointment.findById(encounter.appointmentId).lean();
    if (!linkedAppointment) {
      throw new NotFoundError('Linked appointment not found.');
    }
    if (String(linkedAppointment.patientId) !== String(encounter.patientId)) {
      throw new ValidationError('Linked appointment does not belong to the encounter patient.');
    }
    if (String(linkedAppointment.doctorId) !== String(actor.id)) {
      throw new AuthorizationError('Cannot complete an appointment belonging to another doctor.');
    }
    if (!COMPLETABLE_APPOINTMENT_STATUSES.has(linkedAppointment.status)) {
      throw new ConflictError(
        `Linked appointment cannot be completed from status "${linkedAppointment.status}".`
      );
    }
  }

  const now = new Date();

  await executeWithOptionalTransaction(
    async (session) => {
      const encUpdated = await Encounter.findOneAndUpdate(
        { _id: encounter._id, status: 'Draft', doctorId: actor.id },
        {
          $set: {
            status: 'Finalized',
            finalizedAt: now,
            finalizedBy: actor.id,
          },
        },
        { new: true, session }
      );
      if (!encUpdated) {
        throw new ConflictError('Encounter was already finalized concurrently.');
      }

      if (completeAppointment && linkedAppointment) {
        const apptUpdated = await Appointment.findOneAndUpdate(
          {
            _id: linkedAppointment._id,
            doctorId: actor.id,
            status: { $in: [...COMPLETABLE_APPOINTMENT_STATUSES] },
          },
          {
            $set: {
              status: 'Completed',
              statusUpdatedAt: now,
              statusUpdatedBy: actor.id,
            },
          },
          { new: true, session }
        );
        if (!apptUpdated) {
          throw new ConflictError('Linked appointment could not be completed atomically.');
        }
      }
    },
    async () => {
      // Standalone topology compensating fallback
      const prevAppointmentStatus = linkedAppointment?.status || null;
      const prevStatusUpdatedAt = linkedAppointment?.statusUpdatedAt || null;
      const prevStatusUpdatedBy = linkedAppointment?.statusUpdatedBy || null;

      if (completeAppointment && linkedAppointment) {
        const apptUpdated = await Appointment.findOneAndUpdate(
          {
            _id: linkedAppointment._id,
            doctorId: actor.id,
            status: { $in: [...COMPLETABLE_APPOINTMENT_STATUSES] },
          },
          {
            $set: {
              status: 'Completed',
              statusUpdatedAt: now,
              statusUpdatedBy: actor.id,
            },
          },
          { new: true }
        );
        if (!apptUpdated) {
          throw new ConflictError('Linked appointment could not be completed atomically.');
        }
      }

      try {
        const encUpdated = await Encounter.findOneAndUpdate(
          { _id: encounter._id, status: 'Draft', doctorId: actor.id },
          {
            $set: {
              status: 'Finalized',
              finalizedAt: now,
              finalizedBy: actor.id,
            },
          },
          { new: true }
        );
        if (!encUpdated) {
          throw new ConflictError('Encounter was already finalized concurrently.');
        }
      } catch (err) {
        if (completeAppointment && linkedAppointment && prevAppointmentStatus) {
          await Appointment.updateOne(
            { _id: linkedAppointment._id },
            {
              $set: {
                status: prevAppointmentStatus,
                statusUpdatedAt: prevStatusUpdatedAt,
                statusUpdatedBy: prevStatusUpdatedBy,
              },
            }
          ).catch(() => {});
        }
        throw err;
      }
    }
  );

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ENCOUNTER_FINALIZED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Encounter',
    resourceId: encounter._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      encounterNo: encounter.encounterNo,
      completeAppointment,
    },
    ipAddress,
  });

  if (completeAppointment && linkedAppointment) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'APPOINTMENT_STATUS_CHANGED',
      domain: AUDIT_DOMAINS.CLINICAL,
      resourceType: 'Appointment',
      resourceId: linkedAppointment._id,
      outcome: AUDIT_OUTCOMES.SUCCESS,
      metadata: {
        appointmentNo: linkedAppointment.appointmentNo,
        previousStatus: linkedAppointment.status,
        nextStatus: 'Completed',
      },
      ipAddress,
    });
  }

  const populated = await Encounter.findById(encounter._id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('doctorId', 'fullName')
    .populate('addendums.addedBy', 'fullName')
    .lean();

  return toEncounterDto(populated);
}

/**
 * Append an immutable clinical addendum to a Finalized encounter (authoring doctor only).
 */
export async function addEncounterAddendum(encounterId, payload, actor, ipAddress = null) {
  const encounter = await Encounter.findById(encounterId);
  if (!encounter) {
    throw new NotFoundError('Encounter not found');
  }

  if (String(encounter.doctorId) !== String(actor.id)) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Encounter',
      resourceId: encounter._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'encounter_addendum_author_only' },
      ipAddress,
    });
    throw new AuthorizationError('Only the original authoring doctor may add addendums.');
  }

  if (encounter.status !== 'Finalized') {
    throw new ConflictError('Addendums can only be added to Finalized encounters.');
  }

  const addendumEntry = {
    note: payload.note.trim(),
    addedBy: actor.id,
    addedAt: new Date(),
  };

  await Encounter.updateOne(
    { _id: encounter._id, status: 'Finalized', doctorId: actor.id },
    { $push: { addendums: addendumEntry } }
  );

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ENCOUNTER_ADDENDUM_ADDED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Encounter',
    resourceId: encounter._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      encounterNo: encounter.encounterNo,
    },
    ipAddress,
  });

  const populated = await Encounter.findById(encounter._id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('doctorId', 'fullName')
    .populate('addendums.addedBy', 'fullName')
    .lean();

  return toEncounterDto(populated);
}
