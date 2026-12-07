import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { ACTIVE_APPOINTMENT_STATUSES, Appointment } from '../models/Appointment.js';
import { generateSequenceId } from '../models/Counter.js';
import { DoctorProfile } from '../models/DoctorProfile.js';
import { Patient } from '../models/Patient.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import {
  getFacilityDayUtcRange,
  getFacilityTimeZone,
  utcDateToFacilityLocal,
} from '../utils/timezone.js';
import { recordAuditEvent } from './audit.service.js';
import { getDoctorAvailability } from './doctor.service.js';

const NURSE_DEFAULT_STATUSES = Object.freeze([
  'Checked_In',
  'In_Triage',
  'Ready_For_Doctor',
  'In_Consultation',
]);

const ROLE_TRANSITIONS = Object.freeze({
  [ROLES.RECEPTIONIST]: {
    Scheduled: ['Checked_In', 'Cancelled', 'No_Show'],
  },
  [ROLES.NURSE]: {
    Checked_In: ['In_Triage'],
    In_Triage: ['Ready_For_Doctor'],
  },
  [ROLES.DOCTOR]: {
    Checked_In: ['Ready_For_Doctor'],
    Ready_For_Doctor: ['In_Consultation'],
    In_Consultation: ['Completed'],
  },
  [ROLES.PATIENT]: {
    Scheduled: ['Cancelled'],
  },
});

function toPatientSummary(patient) {
  if (!patient || typeof patient !== 'object' || !patient._id) {
    return null;
  }
  return {
    id: String(patient._id),
    mrn: patient.mrn,
    fullName: `${patient.firstName || ''} ${patient.lastName || ''}`.trim(),
    firstName: patient.firstName,
    lastName: patient.lastName,
  };
}

function toDoctorSummary(doctorUser) {
  if (!doctorUser || typeof doctorUser !== 'object' || !doctorUser._id) {
    return null;
  }
  return {
    id: String(doctorUser._id),
    fullName: doctorUser.fullName,
  };
}

function toDepartmentSummary(dept) {
  if (!dept || typeof dept !== 'object' || !dept._id) {
    return null;
  }
  return {
    id: String(dept._id),
    code: dept.code,
    name: dept.name,
  };
}

function toAppointmentDto(doc, actorRole) {
  const base = {
    id: String(doc._id),
    appointmentNo: doc.appointmentNo,
    patientId: doc.patientId?._id ? String(doc.patientId._id) : String(doc.patientId),
    patient: toPatientSummary(doc.patientId),
    doctorId: doc.doctorId?._id ? String(doc.doctorId._id) : String(doc.doctorId),
    doctor: toDoctorSummary(doc.doctorId),
    departmentId: doc.departmentId?._id ? String(doc.departmentId._id) : String(doc.departmentId),
    department: toDepartmentSummary(doc.departmentId),
    scheduledStart: doc.scheduledStart,
    scheduledEnd: doc.scheduledEnd,
    visitType: doc.visitType,
    status: doc.status,
    statusUpdatedAt: doc.statusUpdatedAt,
    statusUpdatedBy: String(doc.statusUpdatedBy),
    cancellationReason: doc.cancellationReason || '',
    createdBy: String(doc.createdBy),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };

  if (actorRole === ROLES.SUPER_ADMIN) {
    return base;
  }

  return {
    ...base,
    reason: doc.reason || '',
    intakePreScreenSummary: doc.intakePreScreenSummary || '',
  };
}

async function resolvePatientForBooking(payload, actor) {
  let patient;
  if (actor.role === ROLES.PATIENT) {
    patient = await Patient.findOne({ userId: actor.id }).lean();
    if (!patient) {
      throw new NotFoundError('Patient health profile not found for your account.');
    }
  } else {
    if (!payload.patientId) {
      throw new ValidationError('patientId is required when booking on behalf of a patient.');
    }
    patient = await Patient.findById(payload.patientId).lean();
    if (!patient) {
      throw new NotFoundError('Patient not found');
    }
  }

  if (!patient.isActive) {
    throw new ValidationError('Cannot book an appointment for an inactive patient.');
  }

  return patient;
}

async function resolveSlotAndCheckOverlap({
  doctorProfileId,
  scheduledStartInput,
  excludeAppointmentId = null,
  actor,
  ipAddress,
}) {
  const scheduledStartDate = new Date(scheduledStartInput);
  if (Number.isNaN(scheduledStartDate.getTime())) {
    throw new ValidationError('Invalid scheduledStart timestamp.');
  }
  if (scheduledStartDate.getTime() <= Date.now()) {
    throw new ValidationError('Appointment must be scheduled for a future time.');
  }

  const timeZone = getFacilityTimeZone();
  const { dateStr } = utcDateToFacilityLocal(scheduledStartDate, timeZone);
  const availability = await getDoctorAvailability(doctorProfileId, dateStr, {
    excludeAppointmentId,
    timeZone,
  });

  const targetStartIso = scheduledStartDate.toISOString();
  const matchedSlot = availability.availableSlots.find((slot) => slot.start === targetStartIso);

  if (!matchedSlot) {
    // Distinguish overlap conflict (409) from invalid/unavailable/past schedule slot (400)
    const tentativeEnd = new Date(
      scheduledStartDate.getTime() + availability.slotDurationMinutes * 60 * 1000
    );
    const overlapFilter = {
      doctorId: availability.doctorId,
      status: { $in: [...ACTIVE_APPOINTMENT_STATUSES] },
      scheduledStart: { $lt: tentativeEnd },
      scheduledEnd: { $gt: scheduledStartDate },
    };
    if (excludeAppointmentId) {
      overlapFilter._id = { $ne: excludeAppointmentId };
    }

    const existingOverlap = await Appointment.findOne(overlapFilter).select('_id').lean();
    if (existingOverlap) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'APPOINTMENT_CONFLICT_DENIED',
        domain: AUDIT_DOMAINS.CLINICAL,
        resourceType: 'Appointment',
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: {
          doctorId: availability.doctorId,
          scheduledStart: targetStartIso,
        },
        ipAddress,
      });
      throw new ConflictError('Selected time slot conflicts with an existing active appointment.');
    }

    throw new ValidationError('Requested time slot is unavailable or outside the doctor schedule.');
  }

  const scheduledEndDate = new Date(matchedSlot.end);

  // Explicit application-level interval overlap guard before write
  const overlapFilter = {
    doctorId: availability.doctorId,
    status: { $in: [...ACTIVE_APPOINTMENT_STATUSES] },
    scheduledStart: { $lt: scheduledEndDate },
    scheduledEnd: { $gt: scheduledStartDate },
  };
  if (excludeAppointmentId) {
    overlapFilter._id = { $ne: excludeAppointmentId };
  }

  const overlapping = await Appointment.findOne(overlapFilter).select('_id').lean();
  if (overlapping) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'APPOINTMENT_CONFLICT_DENIED',
      domain: AUDIT_DOMAINS.CLINICAL,
      resourceType: 'Appointment',
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: {
        doctorId: availability.doctorId,
        scheduledStart: targetStartIso,
      },
      ipAddress,
    });
    throw new ConflictError('Selected time slot conflicts with an existing active appointment.');
  }

  return {
    availability,
    scheduledStartDate,
    scheduledEndDate,
  };
}

/**
 * List appointments with strict role-based scoping and summary projection for super_admin.
 */
export async function listAppointments(query = {}, actor) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const filter = {};

  if (query.status) {
    filter.status = query.status;
  } else if (actor.role === ROLES.NURSE) {
    filter.status = { $in: [...NURSE_DEFAULT_STATUSES] };
  }

  if (query.date) {
    const { startUtc, endUtc } = getFacilityDayUtcRange(query.date);
    filter.scheduledStart = { $gte: startUtc, $lt: endUtc };
  }

  if (actor.role === ROLES.DOCTOR) {
    filter.doctorId = actor.id;
  } else if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (!patient) {
      return {
        appointments: [],
        meta: buildPaginationMeta({ page, limit, total: 0 }),
      };
    }
    filter.patientId = patient._id;
  } else {
    if (query.patientId) {
      filter.patientId = query.patientId;
    }
    if (query.doctorId) {
      filter.doctorId = query.doctorId;
    } else if (query.doctorProfileId) {
      const profile = await DoctorProfile.findById(query.doctorProfileId).select('userId').lean();
      if (!profile) {
        return {
          appointments: [],
          meta: buildPaginationMeta({ page, limit, total: 0 }),
        };
      }
      filter.doctorId = profile.userId;
    }
  }

  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('doctorId', 'fullName')
      .populate('departmentId', 'code name')
      .sort({ scheduledStart: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  return {
    appointments: appointments.map((doc) => toAppointmentDto(doc, actor.role)),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

/**
 * Retrieve a single appointment with role/ownership checks.
 */
export async function getAppointmentById(appointmentId, actor, ipAddress = null) {
  const appointment = await Appointment.findById(appointmentId)
    .populate('patientId', 'mrn firstName lastName userId')
    .populate('doctorId', 'fullName')
    .populate('departmentId', 'code name')
    .lean();

  if (!appointment) {
    throw new NotFoundError('Appointment not found');
  }

  if (actor.role === ROLES.DOCTOR && String(appointment.doctorId?._id || appointment.doctorId) !== String(actor.id)) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Appointment',
      resourceId: appointment._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'doctor_appointment_ownership_mismatch' },
      ipAddress,
    });
    throw new AuthorizationError('Doctors may only view their own appointments.');
  }

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    const ownerPatientId = String(appointment.patientId?._id || appointment.patientId);
    if (!patient || String(patient._id) !== ownerPatientId) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Appointment',
        resourceId: appointment._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_appointment_ownership_mismatch' },
        ipAddress,
      });
      throw new AuthorizationError('Patients may only view their own appointments.');
    }
  }

  return toAppointmentDto(appointment, actor.role);
}

/**
 * Book a new appointment for an active patient with an active doctor (`receptionist` or `patient`).
 */
export async function createAppointment(payload, actor, ipAddress = null) {
  const patient = await resolvePatientForBooking(payload, actor);
  const { availability, scheduledStartDate, scheduledEndDate } = await resolveSlotAndCheckOverlap({
    doctorProfileId: payload.doctorProfileId,
    scheduledStartInput: payload.scheduledStart,
    actor,
    ipAddress,
  });

  const appointmentNo = await generateSequenceId('APT');
  const now = new Date();

  let created;
  try {
    created = await Appointment.create({
      appointmentNo,
      patientId: patient._id,
      doctorId: availability.doctorId,
      departmentId: availability.departmentId,
      scheduledStart: scheduledStartDate,
      scheduledEnd: scheduledEndDate,
      visitType: payload.visitType,
      reason: payload.reason?.trim() || '',
      intakePreScreenSummary: payload.intakePreScreenSummary?.trim() || '',
      status: 'Scheduled',
      statusUpdatedAt: now,
      statusUpdatedBy: actor.id,
      createdBy: actor.id,
    });
  } catch (err) {
    if (err?.code === 11000) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'APPOINTMENT_CONFLICT_DENIED',
        domain: AUDIT_DOMAINS.CLINICAL,
        resourceType: 'Appointment',
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: {
          doctorId: availability.doctorId,
          scheduledStart: scheduledStartDate.toISOString(),
        },
        ipAddress,
      });
      throw new ConflictError('Selected time slot is already booked.');
    }
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'APPOINTMENT_CREATED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Appointment',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      appointmentNo: created.appointmentNo,
      patientId: String(created.patientId),
      doctorId: String(created.doctorId),
      departmentId: String(created.departmentId),
      visitType: created.visitType,
    },
    ipAddress,
  });

  const populated = await Appointment.findById(created._id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('doctorId', 'fullName')
    .populate('departmentId', 'code name')
    .lean();

  return toAppointmentDto(populated, actor.role);
}

/**
 * Reschedule a `Scheduled` appointment (`receptionist` or owning `patient`).
 */
export async function rescheduleAppointment(appointmentId, payload, actor, ipAddress = null) {
  const appointment = await Appointment.findById(appointmentId);
  if (!appointment) {
    throw new NotFoundError('Appointment not found');
  }

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (!patient || String(patient._id) !== String(appointment.patientId)) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Appointment',
        resourceId: appointment._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_reschedule_ownership_mismatch' },
        ipAddress,
      });
      throw new AuthorizationError('Patients may only reschedule their own appointments.');
    }
  }

  if (appointment.status !== 'Scheduled') {
    throw new ConflictError('Only Scheduled appointments can be rescheduled.');
  }

  const profile = await DoctorProfile.findOne({ userId: appointment.doctorId })
    .select('_id')
    .lean();
  if (!profile) {
    throw new NotFoundError('Doctor profile not found for this appointment.');
  }

  const { scheduledStartDate, scheduledEndDate } = await resolveSlotAndCheckOverlap({
    doctorProfileId: profile._id,
    scheduledStartInput: payload.scheduledStart,
    excludeAppointmentId: appointment._id,
    actor,
    ipAddress,
  });

  appointment.scheduledStart = scheduledStartDate;
  appointment.scheduledEnd = scheduledEndDate;
  if (payload.reason !== undefined) {
    appointment.reason = payload.reason.trim();
  }
  appointment.statusUpdatedAt = new Date();
  appointment.statusUpdatedBy = actor.id;

  try {
    await appointment.save();
  } catch (err) {
    if (err?.code === 11000) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'APPOINTMENT_CONFLICT_DENIED',
        domain: AUDIT_DOMAINS.CLINICAL,
        resourceType: 'Appointment',
        resourceId: appointment._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: {
          doctorId: String(appointment.doctorId),
          scheduledStart: scheduledStartDate.toISOString(),
        },
        ipAddress,
      });
      throw new ConflictError('Selected time slot is already booked.');
    }
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'APPOINTMENT_RESCHEDULED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Appointment',
    resourceId: appointment._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      appointmentNo: appointment.appointmentNo,
      scheduledStart: appointment.scheduledStart.toISOString(),
    },
    ipAddress,
  });

  const populated = await Appointment.findById(appointment._id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('doctorId', 'fullName')
    .populate('departmentId', 'code name')
    .lean();

  return toAppointmentDto(populated, actor.role);
}

/**
 * Transition appointment status according to the v1.2 lifecycle state machine & role matrix.
 */
export async function transitionAppointmentStatus(appointmentId, payload, actor, ipAddress = null) {
  const appointment = await Appointment.findById(appointmentId);
  if (!appointment) {
    throw new NotFoundError('Appointment not found');
  }

  if (actor.role === ROLES.DOCTOR && String(appointment.doctorId) !== String(actor.id)) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'AUTH_RBAC_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Appointment',
      resourceId: appointment._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { reason: 'doctor_status_ownership_mismatch' },
      ipAddress,
    });
    throw new AuthorizationError('Doctors may only update their own appointments.');
  }

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (!patient || String(patient._id) !== String(appointment.patientId)) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Appointment',
        resourceId: appointment._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_status_ownership_mismatch' },
        ipAddress,
      });
      throw new AuthorizationError('Patients may only cancel their own appointments.');
    }
  }

  const nextStatus = payload.status;
  const allowedNext = ROLE_TRANSITIONS[actor.role]?.[appointment.status] || [];

  if (!allowedNext.includes(nextStatus)) {
    throw new ConflictError(
      `Invalid status transition from "${appointment.status}" to "${nextStatus}" for role "${actor.role}".`
    );
  }

  if (nextStatus === 'Cancelled') {
    const reason = payload.cancellationReason?.trim() || '';
    if (!reason) {
      throw new ValidationError('cancellationReason is required when cancelling an appointment.');
    }
    appointment.cancellationReason = reason;
  }

  const previousStatus = appointment.status;
  appointment.status = nextStatus;
  appointment.statusUpdatedAt = new Date();
  appointment.statusUpdatedBy = actor.id;

  await appointment.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: nextStatus === 'Cancelled' ? 'APPOINTMENT_CANCELLED' : 'APPOINTMENT_STATUS_CHANGED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Appointment',
    resourceId: appointment._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      appointmentNo: appointment.appointmentNo,
      previousStatus,
      nextStatus,
    },
    ipAddress,
  });

  const populated = await Appointment.findById(appointment._id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('doctorId', 'fullName')
    .populate('departmentId', 'code name')
    .lean();

  return toAppointmentDto(populated, actor.role);
}
