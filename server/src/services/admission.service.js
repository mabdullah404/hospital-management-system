import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { ACTIVE_ADMISSION_STATUSES, Admission } from '../models/Admission.js';
import { Appointment } from '../models/Appointment.js';
import { Bed } from '../models/Bed.js';
import { generateSequenceId } from '../models/Counter.js';
import { getHospitalSettings } from '../models/HospitalSettings.js';
import { Invoice } from '../models/Invoice.js';
import { Patient } from '../models/Patient.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';

const CLINICAL_PHI_ROLES = new Set([ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT]);

function toAdmissionDto(doc, viewerRole) {
  const canSeeClinicalPhi = CLINICAL_PHI_ROLES.has(viewerRole);
  const patient = doc.patientId && typeof doc.patientId === 'object' ? doc.patientId : null;
  const doctor =
    doc.admittingDoctorId && typeof doc.admittingDoctorId === 'object'
      ? doc.admittingDoctorId
      : null;
  const ward = doc.currentWardId && typeof doc.currentWardId === 'object' ? doc.currentWardId : null;
  const bed = doc.currentBedId && typeof doc.currentBedId === 'object' ? doc.currentBedId : null;

  return {
    id: String(doc._id),
    admissionNo: doc.admissionNo,
    patient: patient
      ? {
          id: String(patient._id),
          mrn: patient.mrn,
          fullName: `${patient.firstName} ${patient.lastName}`.trim(),
        }
      : { id: String(doc.patientId) },
    admittingDoctor: doctor
      ? { id: String(doctor._id), fullName: doctor.fullName }
      : { id: String(doc.admittingDoctorId) },
    sourceAppointmentId: doc.sourceAppointmentId ? String(doc.sourceAppointmentId) : null,
    requestedWardType: doc.requestedWardType,
    // Tier 2 Clinical PHI masked from Accountant & Receptionist
    admittingDiagnosis: canSeeClinicalPhi ? doc.admittingDiagnosis : null,
    dischargeSummary: canSeeClinicalPhi ? doc.dischargeSummary || '' : null,
    currentWard: ward
      ? {
          id: String(ward._id),
          code: ward.code,
          name: ward.name,
          wardType: ward.wardType,
          dailyRateServiceId: ward.dailyRateServiceId ? String(ward.dailyRateServiceId) : null,
        }
      : doc.currentWardId
        ? { id: String(doc.currentWardId) }
        : null,
    currentBed: bed
      ? { id: String(bed._id), bedNumber: bed.bedNumber, status: bed.status }
      : doc.currentBedId
        ? { id: String(doc.currentBedId) }
        : null,
    bedHistory: (doc.bedHistory || []).map((entry) => ({
      wardId: String(entry.wardId),
      bedId: String(entry.bedId),
      assignedAt: entry.assignedAt,
      releasedAt: entry.releasedAt || null,
      assignedBy: String(entry.assignedBy),
      reason: entry.reason || '',
    })),
    status: doc.status,
    admittedAt: doc.admittedAt || null,
    nursingClearedBy: doc.nursingClearedBy ? String(doc.nursingClearedBy) : null,
    nursingClearedAt: doc.nursingClearedAt || null,
    billingClearedBy: doc.billingClearedBy ? String(doc.billingClearedBy) : null,
    billingClearedAt: doc.billingClearedAt || null,
    dischargedAt: doc.dischargedAt || null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function fetchPopulatedAdmission(id) {
  return Admission.findById(id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('admittingDoctorId', 'fullName')
    .populate('currentWardId', 'code name wardType dailyRateServiceId')
    .populate('currentBedId', 'bedNumber status')
    .lean();
}

export async function listAdmissions(query = {}, actor) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const filter = {};

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (!patient) {
      return { admissions: [], meta: buildPaginationMeta({ page, limit, total: 0 }) };
    }
    filter.patientId = patient._id;
  } else if (query.patientId) {
    filter.patientId = query.patientId;
  }

  if (query.status) {
    filter.status = query.status;
  }

  const [docs, total] = await Promise.all([
    Admission.find(filter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('admittingDoctorId', 'fullName')
      .populate('currentWardId', 'code name wardType dailyRateServiceId')
      .populate('currentBedId', 'bedNumber status')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Admission.countDocuments(filter),
  ]);

  return {
    admissions: docs.map((doc) => toAdmissionDto(doc, actor.role)),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getAdmissionById(id, actor) {
  const doc = await fetchPopulatedAdmission(id);
  if (!doc) {
    throw new NotFoundError('Admission not found.');
  }

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (!patient || String(doc.patientId?._id || doc.patientId) !== String(patient._id)) {
      throw new AuthorizationError('You do not have permission to view this admission.');
    }
  }

  return toAdmissionDto(doc, actor.role);
}

export async function createAdmissionOrder(payload, actor, ipAddress = null) {
  const patient = await Patient.findById(payload.patientId).select('_id').lean();
  if (!patient) {
    throw new NotFoundError('Patient not found.');
  }

  // Decision #4: max 1 active admission per patient -> 409 Conflict
  const activeExisting = await Admission.findOne({
    patientId: patient._id,
    status: { $in: ACTIVE_ADMISSION_STATUSES },
  })
    .select('admissionNo status')
    .lean();
  if (activeExisting) {
    throw new ConflictError(
      `Patient already has an active admission (${activeExisting.admissionNo} — ${activeExisting.status}).`
    );
  }

  if (payload.sourceAppointmentId) {
    const appt = await Appointment.findById(payload.sourceAppointmentId)
      .select('_id patientId')
      .lean();
    if (!appt) throw new NotFoundError('Source appointment not found.');
    if (String(appt.patientId) !== String(patient._id)) {
      throw new ValidationError('Source appointment does not belong to the specified patient.');
    }
  }

  const admissionNo = await generateSequenceId('ADM');
  const created = await Admission.create({
    admissionNo,
    patientId: patient._id,
    admittingDoctorId: actor.id,
    sourceAppointmentId: payload.sourceAppointmentId || null,
    requestedWardType: payload.requestedWardType,
    admittingDiagnosis: payload.admittingDiagnosis.trim(),
    status: 'Admission_Ordered',
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMISSION_ORDERED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Admission',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      admissionNo: created.admissionNo,
      requestedWardType: created.requestedWardType,
    },
    ipAddress,
  });

  return toAdmissionDto(await fetchPopulatedAdmission(created._id), actor.role);
}

export async function cancelAdmissionOrder(id, actor, ipAddress = null) {
  const updated = await Admission.findOneAndUpdate(
    { _id: id, status: 'Admission_Ordered' },
    { $set: { status: 'Admission_Cancelled' } },
    { new: true }
  );

  if (!updated) {
    const existing = await Admission.findById(id).select('status').lean();
    if (!existing) throw new NotFoundError('Admission not found.');
    throw new ConflictError(
      `Only Admission_Ordered admissions can be cancelled (current: ${existing.status}).`
    );
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMISSION_CANCELLED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Admission',
    resourceId: updated._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { admissionNo: updated.admissionNo },
    ipAddress,
  });

  return toAdmissionDto(await fetchPopulatedAdmission(updated._id), actor.role);
}

export async function admitPatientToBed(id, payload, actor, ipAddress = null) {
  const admission = await Admission.findById(id);
  if (!admission) {
    throw new NotFoundError('Admission not found.');
  }
  if (admission.status !== 'Admission_Ordered') {
    throw new ConflictError(
      `Bed assignment requires status "Admission_Ordered" (current: ${admission.status}).`
    );
  }

  const claimedBed = await Bed.findOneAndUpdate(
    { _id: payload.bedId, isActive: true, status: 'Available' },
    { $set: { status: 'Occupied', currentAdmissionId: admission._id } },
    { new: true }
  ).lean();

  if (!claimedBed) {
    const existingBed = await Bed.findById(payload.bedId).select('status isActive').lean();
    if (!existingBed) throw new NotFoundError('Bed not found.');
    if (!existingBed.isActive) throw new ConflictError('Selected bed is inactive.');
    throw new ConflictError(`Bed is not available (current status: ${existingBed.status}).`);
  }

  try {
    const now = new Date();
    const updatedAdm = await Admission.findOneAndUpdate(
      { _id: admission._id, status: 'Admission_Ordered' },
      {
        $set: {
          status: 'Admitted_Bed_Assigned',
          currentWardId: claimedBed.wardId,
          currentBedId: claimedBed._id,
          admittedAt: now,
        },
        $push: {
          bedHistory: {
            wardId: claimedBed.wardId,
            bedId: claimedBed._id,
            assignedAt: now,
            releasedAt: null,
            assignedBy: actor.id,
            reason: 'Initial admission bed assignment',
          },
        },
      },
      { new: true }
    );
    if (!updatedAdm) {
      throw new ConflictError('Admission state changed concurrently during bed assignment.');
    }
  } catch (err) {
    // Compensating rollback on admission update failure
    await Bed.updateOne(
      { _id: claimedBed._id },
      { $set: { status: 'Available', currentAdmissionId: null } }
    );
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMISSION_BED_ASSIGNED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Admission',
    resourceId: admission._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      admissionNo: admission.admissionNo,
      bedNumber: claimedBed.bedNumber,
    },
    ipAddress,
  });

  return toAdmissionDto(await fetchPopulatedAdmission(admission._id), actor.role);
}

export async function startInpatientCare(id, actor, ipAddress = null) {
  const updated = await Admission.findOneAndUpdate(
    { _id: id, status: 'Admitted_Bed_Assigned' },
    { $set: { status: 'Under_Care' } },
    { new: true }
  );

  if (!updated) {
    const existing = await Admission.findById(id).select('status').lean();
    if (!existing) throw new NotFoundError('Admission not found.');
    throw new ConflictError(
      `Start care requires status "Admitted_Bed_Assigned" (current: ${existing.status}).`
    );
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMISSION_CARE_STARTED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Admission',
    resourceId: updated._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { admissionNo: updated.admissionNo },
    ipAddress,
  });

  return toAdmissionDto(await fetchPopulatedAdmission(updated._id), actor.role);
}

export async function transferAdmissionBed(id, payload, actor, ipAddress = null) {
  const admission = await Admission.findById(id);
  if (!admission) {
    throw new NotFoundError('Admission not found.');
  }
  // Decision #2: Transfer-bed ONLY from Under_Care
  if (admission.status !== 'Under_Care') {
    throw new ConflictError(
      `Bed transfer requires status "Under_Care" (current: ${admission.status}).`
    );
  }
  if (String(admission.currentBedId) === payload.newBedId) {
    throw new ValidationError('Patient is already assigned to the selected bed.');
  }

  const newBed = await Bed.findOneAndUpdate(
    { _id: payload.newBedId, isActive: true, status: 'Available' },
    { $set: { status: 'Occupied', currentAdmissionId: admission._id } },
    { new: true }
  ).lean();

  if (!newBed) {
    const existingBed = await Bed.findById(payload.newBedId).select('status isActive').lean();
    if (!existingBed) throw new NotFoundError('Target bed not found.');
    if (!existingBed.isActive) throw new ConflictError('Target bed is inactive.');
    throw new ConflictError(`Target bed is not available (status: ${existingBed.status}).`);
  }

  const oldBedId = admission.currentBedId;
  const settings = await getHospitalSettings();
  const releasedStatus = settings.requireBedCleaning ? 'Cleaning' : 'Available';
  const now = new Date();

  try {
    if (admission.bedHistory.length > 0) {
      admission.bedHistory[admission.bedHistory.length - 1].releasedAt = now;
    }
    admission.currentWardId = newBed.wardId;
    admission.currentBedId = newBed._id;
    admission.bedHistory.push({
      wardId: newBed.wardId,
      bedId: newBed._id,
      assignedAt: now,
      releasedAt: null,
      assignedBy: actor.id,
      reason: payload.reason.trim(),
    });
    await admission.save();

    if (oldBedId) {
      await Bed.updateOne(
        { _id: oldBedId },
        { $set: { status: releasedStatus, currentAdmissionId: null } }
      );
    }
  } catch (err) {
    await Bed.updateOne(
      { _id: newBed._id },
      { $set: { status: 'Available', currentAdmissionId: null } }
    );
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMISSION_BED_TRANSFERRED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Admission',
    resourceId: admission._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      admissionNo: admission.admissionNo,
      newBedNumber: newBed.bedNumber,
      releasedBedStatus: releasedStatus,
    },
    ipAddress,
  });

  return toAdmissionDto(await fetchPopulatedAdmission(admission._id), actor.role);
}

export async function initiateDischarge(id, payload, actor, ipAddress = null) {
  // Decision #2: discharge-initiate ONLY from Under_Care
  const updated = await Admission.findOneAndUpdate(
    { _id: id, status: 'Under_Care' },
    {
      $set: {
        status: 'Discharge_Initiated',
        dischargeSummary: payload.dischargeSummary.trim(),
      },
    },
    { new: true }
  );

  if (!updated) {
    const existing = await Admission.findById(id).select('status').lean();
    if (!existing) throw new NotFoundError('Admission not found.');
    throw new ConflictError(
      `Discharge initiation requires status "Under_Care" (current: ${existing.status}).`
    );
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMISSION_DISCHARGE_INITIATED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Admission',
    resourceId: updated._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { admissionNo: updated.admissionNo },
    ipAddress,
  });

  return toAdmissionDto(await fetchPopulatedAdmission(updated._id), actor.role);
}

export async function clearNursingDischarge(id, actor, ipAddress = null) {
  const updated = await Admission.findOneAndUpdate(
    { _id: id, status: 'Discharge_Initiated' },
    {
      $set: {
        status: 'Billing_Clearance_Pending',
        nursingClearedBy: actor.id,
        nursingClearedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!updated) {
    const existing = await Admission.findById(id).select('status').lean();
    if (!existing) throw new NotFoundError('Admission not found.');
    throw new ConflictError(
      `Nursing clearance requires status "Discharge_Initiated" (current: ${existing.status}).`
    );
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMISSION_NURSING_CLEARED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Admission',
    resourceId: updated._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { admissionNo: updated.admissionNo },
    ipAddress,
  });

  return toAdmissionDto(await fetchPopulatedAdmission(updated._id), actor.role);
}

export async function clearBillingDischarge(id, actor, ipAddress = null) {
  const admission = await Admission.findById(id);
  if (!admission) {
    throw new NotFoundError('Admission not found.');
  }
  if (admission.status !== 'Billing_Clearance_Pending') {
    throw new ConflictError(
      `Billing clearance requires status "Billing_Clearance_Pending" (current: ${admission.status}).`
    );
  }

  // Decision #3: at least 1 active linked invoice required; enforce allowPartialPaymentDischarge
  const activeInvoices = await Invoice.find({
    admissionId: admission._id,
    status: { $nin: ['Draft', 'Void', 'Refunded'] },
  }).lean();

  if (activeInvoices.length === 0) {
    throw new ConflictError(
      'Billing clearance requires at least one issued invoice linked to this admission.'
    );
  }

  const settings = await getHospitalSettings();
  if (!settings.allowPartialPaymentDischarge) {
    const unpaid = activeInvoices.find((inv) => inv.status !== 'Paid');
    if (unpaid) {
      throw new ConflictError(
        `Invoice ${unpaid.invoiceNo} is ${unpaid.status}. Full payment is required before discharge clearance.`
      );
    }
  } else {
    const invalid = activeInvoices.find(
      (inv) =>
        inv.status !== 'Paid' &&
        !(inv.status === 'Partially_Paid' && (inv.amountPaidMinor ?? 0) > 0)
    );
    if (invalid) {
      throw new ConflictError(
        `Invoice ${invalid.invoiceNo} (${invalid.status}) must be Paid or Partially_Paid with a recorded payment.`
      );
    }
  }

  admission.billingClearedBy = actor.id;
  admission.billingClearedAt = new Date();
  await admission.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMISSION_BILLING_CLEARED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Admission',
    resourceId: admission._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      admissionNo: admission.admissionNo,
      linkedInvoiceCount: activeInvoices.length,
      allowPartialPaymentDischarge: settings.allowPartialPaymentDischarge,
    },
    ipAddress,
  });

  return toAdmissionDto(await fetchPopulatedAdmission(admission._id), actor.role);
}

export async function finalizeDischarge(id, actor, ipAddress = null) {
  const admission = await Admission.findById(id);
  if (!admission) {
    throw new NotFoundError('Admission not found.');
  }
  if (admission.status !== 'Billing_Clearance_Pending') {
    throw new ConflictError(
      `Final discharge requires status "Billing_Clearance_Pending" (current: ${admission.status}).`
    );
  }
  if (!admission.nursingClearedBy || !admission.billingClearedBy) {
    throw new ConflictError(
      'Both nursing clearance and billing clearance are required before finalizing discharge.'
    );
  }

  const settings = await getHospitalSettings();
  const releasedStatus = settings.requireBedCleaning ? 'Cleaning' : 'Available';
  const now = new Date();
  const bedId = admission.currentBedId;

  if (admission.bedHistory.length > 0) {
    admission.bedHistory[admission.bedHistory.length - 1].releasedAt = now;
  }
  admission.status = 'Discharged';
  admission.dischargedAt = now;
  await admission.save();

  if (bedId) {
    await Bed.updateOne(
      { _id: bedId },
      { $set: { status: releasedStatus, currentAdmissionId: null } }
    );
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'ADMISSION_DISCHARGED',
    domain: AUDIT_DOMAINS.ADMISSION,
    resourceType: 'Admission',
    resourceId: admission._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      admissionNo: admission.admissionNo,
      releasedBedStatus: releasedStatus,
    },
    ipAddress,
  });

  return toAdmissionDto(await fetchPopulatedAdmission(admission._id), actor.role);
}
