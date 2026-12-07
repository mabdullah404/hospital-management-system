import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { generateSequenceId } from '../models/Counter.js';
import { Patient } from '../models/Patient.js';
import { User } from '../models/User.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';

const DEMOGRAPHIC_FIELDS = Object.freeze([
  'firstName',
  'lastName',
  'dateOfBirth',
  'gender',
  'bloodGroup',
  'phone',
  'email',
  'address',
  'emergencyContact',
  'assignedClinicianIds',
  'isActive',
]);

const CLINICAL_BACKGROUND_FIELDS = Object.freeze(['allergies', 'chronicConditions']);

function getSaltRounds() {
  return process.env.NODE_ENV === 'test' ? 6 : 12;
}

function isTransactionUnsupportedError(err) {
  if (!err) return false;
  const message = String(err.message || '');
  return (
    err.code === 20 ||
    err.codeName === 'IllegalOperation' ||
    /Transaction numbers are only allowed|replica set|does not support retryable writes/i.test(message)
  );
}

/**
 * Execute work inside a MongoDB transaction when supported by the current deployment;
 * automatically fall back to non-transactional execution on standalone servers so
 * callers can perform deterministic compensating rollbacks.
 */
export async function executeWithOptionalTransaction(transactionalFn, fallbackFn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await transactionalFn(session);
    });
    return result;
  } catch (err) {
    if (isTransactionUnsupportedError(err)) {
      return fallbackFn();
    }
    throw err;
  } finally {
    await session.endSession();
  }
}

function formatAddress(address = {}) {
  return {
    line1: address?.line1 || '',
    city: address?.city || '',
    state: address?.state || '',
    postalCode: address?.postalCode || '',
  };
}

function formatEmergencyContact(contact = {}) {
  return {
    name: contact?.name || '',
    relationship: contact?.relationship || '',
    phone: contact?.phone || '',
  };
}

/**
 * Enforce backend role-based DTO projection so clinical PHI (`allergies`,
 * `chronicConditions`) is never serialized to unauthorized roles, and
 * `accountant` receives only billing contact fields.
 */
export function projectPatientForRole(patientDoc, role) {
  const base = {
    id: String(patientDoc._id),
    mrn: patientDoc.mrn,
    userId: patientDoc.userId ? String(patientDoc.userId) : null,
    firstName: patientDoc.firstName,
    lastName: patientDoc.lastName,
    phone: patientDoc.phone,
    email: patientDoc.email || null,
    address: formatAddress(patientDoc.address),
    isActive: Boolean(patientDoc.isActive),
  };

  // Accountant: strict financial/billing contact projection only
  if (role === ROLES.ACCOUNTANT) {
    return base;
  }

  // Super Admin: directory metadata / audit summary only (per 03-roles-permissions.md & 07 §3.1)
  if (role === ROLES.SUPER_ADMIN) {
    return {
      ...base,
      registeredBy: patientDoc.registeredBy ? String(patientDoc.registeredBy) : null,
      assignedClinicianIds: (patientDoc.assignedClinicianIds || []).map((id) => String(id)),
      createdAt: patientDoc.createdAt,
      updatedAt: patientDoc.updatedAt,
    };
  }

  const demographics = {
    ...base,
    dateOfBirth: patientDoc.dateOfBirth,
    gender: patientDoc.gender,
    bloodGroup: patientDoc.bloodGroup || 'Unknown',
    emergencyContact: formatEmergencyContact(patientDoc.emergencyContact),
    registeredBy: patientDoc.registeredBy ? String(patientDoc.registeredBy) : null,
    createdAt: patientDoc.createdAt,
    updatedAt: patientDoc.updatedAt,
  };

  if (role === ROLES.RECEPTIONIST) {
    return {
      ...demographics,
      assignedClinicianIds: (patientDoc.assignedClinicianIds || []).map((id) => String(id)),
    };
  }

  if (role === ROLES.DOCTOR || role === ROLES.NURSE || role === ROLES.PATIENT) {
    return {
      ...demographics,
      allergies: (patientDoc.allergies || []).map((item) => ({
        substance: item.substance,
        reaction: item.reaction || '',
        severity: item.severity || 'mild',
        recordedAt: item.recordedAt,
      })),
      chronicConditions: [...(patientDoc.chronicConditions || [])],
    };
  }

  throw new AuthorizationError('You do not have permission to view patient records.');
}

/**
 * Build MongoDB query conditions for clinical scoping (`doctor` / `nurse`).
 *
 * MODULE 2 TEMPORARY ACCESS LIMITATION:
 * Until Appointment/Encounter (Modules 5 & 6) and Admission (Module 11) collections exist,
 * doctors and nurses only see patients explicitly linked to them via `assignedClinicianIds`
 * rather than receiving unrestricted access to all hospital patients.
 */
async function buildClinicalAssignmentFilter(actor) {
  const assignedIds = [];

  if (mongoose.models.Appointment) {
    const appts = await mongoose.models.Appointment.find({
      doctorId: actor.id,
    })
      .select('patientId')
      .lean();
    for (const appt of appts) {
      if (appt.patientId) assignedIds.push(appt.patientId);
    }
  }

  return {
    $or: [
      { assignedClinicianIds: actor.id },
      ...(assignedIds.length > 0 ? [{ _id: { $in: assignedIds } }] : []),
    ],
  };
}

/**
 * Deny-by-default clinical access guard for Doctor and Nurse roles.
 *
 * MODULE 2 TEMPORARY ACCESS LIMITATION:
 * Until Appointment/Encounter (Modules 5 & 6) and Inpatient Admission (Module 11) exist,
 * clinical access is strictly denied by default unless the clinician's User ID is explicitly
 * listed in `patient.assignedClinicianIds` (or an active Appointment/Admission link exists
 * once those models are registered).
 */
const ACTIVE_DOCTOR_APPOINTMENT_STATUSES = Object.freeze([
  'Scheduled',
  'Checked_In',
  'In_Triage',
  'Ready_For_Doctor',
  'In_Consultation',
]);

const ACTIVE_NURSE_APPOINTMENT_STATUSES = Object.freeze([
  'Checked_In',
  'In_Triage',
  'Ready_For_Doctor',
  'In_Consultation',
]);

/**
 * Resolve all Patient ObjectIds currently within the clinical care scope of a Doctor or Nurse
 * (assignedClinicianIds or active outpatient appointments per TD-02).
 */
export async function getCareScopePatientIds(actor) {
  if (!actor || ![ROLES.DOCTOR, ROLES.NURSE].includes(actor.role)) {
    return [];
  }

  const assignedPatients = await Patient.find({ assignedClinicianIds: actor.id })
    .select('_id')
    .lean();
  const idSet = new Set(assignedPatients.map((p) => String(p._id)));

  if (mongoose.models.Appointment) {
    const apptFilter =
      actor.role === ROLES.DOCTOR
        ? {
            doctorId: actor.id,
            status: { $in: [...ACTIVE_DOCTOR_APPOINTMENT_STATUSES] },
          }
        : {
            status: { $in: [...ACTIVE_NURSE_APPOINTMENT_STATUSES] },
          };
    const apptPatientIds = await mongoose.models.Appointment.find(apptFilter).distinct('patientId');
    for (const pid of apptPatientIds) {
      idSet.add(String(pid));
    }
  }

  return Array.from(idSet);
}

/**
 * Verify clinical care-team authorization (TD-02): a Doctor or Nurse may access
 * clinical PHI only if assigned in `patient.assignedClinicianIds` or linked via an
 * active non-terminal outpatient Appointment.
 */
export async function assertClinicalPatientAccess(actor, patient, ipAddress = null) {
  if (!actor || ![ROLES.DOCTOR, ROLES.NURSE].includes(actor.role) || !patient) {
    throw new AuthorizationError('Access denied.');
  }

  const explicitlyAssigned = (patient.assignedClinicianIds || []).some(
    (clinicianId) => String(clinicianId) === String(actor.id)
  );

  let hasActiveAppointmentLink = false;
  if (!explicitlyAssigned && mongoose.models.Appointment) {
    const apptQuery =
      actor.role === ROLES.DOCTOR
        ? {
            patientId: patient._id,
            doctorId: actor.id,
            status: { $in: [...ACTIVE_DOCTOR_APPOINTMENT_STATUSES] },
          }
        : {
            patientId: patient._id,
            status: { $in: [...ACTIVE_NURSE_APPOINTMENT_STATUSES] },
          };
    const linkedAppt = await mongoose.models.Appointment.exists(apptQuery);
    hasActiveAppointmentLink = Boolean(linkedAppt);
  }

  if (!explicitlyAssigned && !hasActiveAppointmentLink) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PATIENT_CLINICAL_ACCESS_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'Patient',
      resourceId: patient._id,
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: {
        mrn: patient.mrn,
        reason: 'not_in_assigned_care_scope',
      },
      ipAddress,
    });
    throw new AuthorizationError(
      'Access denied: patient is outside your assigned clinical care scope.'
    );
  }
}

async function validateAssignedClinicians(clinicianIds = []) {
  if (!clinicianIds || clinicianIds.length === 0) return [];
  const uniqueIds = [...new Set(clinicianIds.map(String))];
  const clinicians = await User.find({
    _id: { $in: uniqueIds },
    role: { $in: [ROLES.DOCTOR, ROLES.NURSE] },
    isActive: true,
  })
    .select('_id')
    .lean();

  if (clinicians.length !== uniqueIds.length) {
    throw new ValidationError(
      'All assignedClinicianIds must reference active doctor or nurse accounts.'
    );
  }

  return uniqueIds.map((id) => new mongoose.Types.ObjectId(id));
}

/**
 * List/search patients with pagination and strict role-based projection.
 */
export async function listPatients(query = {}, actor) {
  const { page, limit, skip } = parsePagination(query);
  const conditions = [];

  if (actor.role === ROLES.DOCTOR || actor.role === ROLES.NURSE) {
    conditions.push(await buildClinicalAssignmentFilter(actor));
  }

  if (query.gender) {
    conditions.push({ gender: query.gender });
  }
  if (query.bloodGroup) {
    conditions.push({ bloodGroup: query.bloodGroup });
  }
  if (query.isActive === 'true') {
    conditions.push({ isActive: true });
  } else if (query.isActive === 'false') {
    conditions.push({ isActive: false });
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), 'i');
    conditions.push({
      $or: [{ firstName: regex }, { lastName: regex }, { mrn: regex }, { phone: regex }],
    });
  }

  const filter = conditions.length > 0 ? { $and: conditions } : {};
  const scopeFilter =
    actor.role === ROLES.DOCTOR || actor.role === ROLES.NURSE ? conditions[0] : {};

  const [patients, total, activeCount, portalLinkedCount] = await Promise.all([
    Patient.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Patient.countDocuments(filter),
    Patient.countDocuments({ ...scopeFilter, isActive: true }),
    Patient.countDocuments({ ...scopeFilter, userId: { $ne: null } }),
  ]);

  return {
    patients: patients.map((doc) => projectPatientForRole(doc, actor.role)),
    meta: {
      ...buildPaginationMeta({ page, limit, total }),
      activeCount,
      portalLinkedCount,
      clinicalScopeLimited: actor.role === ROLES.DOCTOR || actor.role === ROLES.NURSE,
    },
  };
}

/**
 * Register a new Patient record with atomic MRN generation and optional
 * transactional (or compensating-rollback) Patient portal User provisioning.
 */
export async function registerPatient(payload, actor, ipAddress = null) {
  if (
    payload.allergies !== undefined ||
    payload.chronicConditions !== undefined
  ) {
    throw new AuthorizationError(
      'Intake staff cannot author clinical allergies or chronic conditions during registration.'
    );
  }

  const normalizedEmail = payload.email ? payload.email.trim().toLowerCase() : null;
  const validatedClinicians = await validateAssignedClinicians(payload.assignedClinicianIds || []);

  if (payload.createPortalAccount) {
    if (!normalizedEmail || !payload.portalPassword) {
      throw new ValidationError(
        'Email and portalPassword are required when createPortalAccount is true.'
      );
    }

    const existingUser = await User.findOne({ email: normalizedEmail }).lean();
    if (existingUser) {
      throw new ConflictError('An account with this email already exists.');
    }
  }

  const passwordHash = payload.createPortalAccount
    ? await bcrypt.hash(payload.portalPassword, getSaltRounds())
    : null;

  const fullName = `${payload.firstName.trim()} ${payload.lastName.trim()}`.trim();

  async function persistPatientBundle(session = null) {
    let portalUser = null;

    if (payload.createPortalAccount) {
      try {
        const [createdUser] = await User.create(
          [
            {
              fullName,
              email: normalizedEmail,
              passwordHash,
              role: ROLES.PATIENT, // Hardcoded canonical patient role
              phone: payload.phone.trim(),
              isActive: true,
              tokenVersion: 0,
              createdBy: actor.id,
            },
          ],
          session ? { session } : undefined
        );
        portalUser = createdUser;
      } catch (err) {
        if (err?.code === 11000) {
          throw new ConflictError('An account with this email already exists.');
        }
        throw err;
      }
    }

    const mrn = await generateSequenceId('MRN', { session });

    const [patient] = await Patient.create(
      [
        {
          mrn,
          userId: portalUser ? portalUser._id : null,
          firstName: payload.firstName.trim(),
          lastName: payload.lastName.trim(),
          dateOfBirth: payload.dateOfBirth,
          gender: payload.gender,
          bloodGroup: payload.bloodGroup || 'Unknown',
          phone: payload.phone.trim(),
          email: normalizedEmail,
          address: formatAddress(payload.address),
          emergencyContact: formatEmergencyContact(payload.emergencyContact),
          assignedClinicianIds: validatedClinicians,
          registeredBy: actor.id,
          isActive: true,
        },
      ],
      session ? { session } : undefined
    );

    return { patient, portalUser };
  }

  async function persistWithCompensatingRollback() {
    let portalUser = null;
    let patient = null;

    try {
      const result = await persistPatientBundle(null);
      portalUser = result.portalUser;
      patient = result.patient;
      return { patient, portalUser };
    } catch (err) {
      // Compensating cleanup if User or Patient creation succeeded partially
      if (patient?._id) {
        await Patient.deleteOne({ _id: patient._id }).catch(() => {});
      }
      if (portalUser?._id) {
        await User.deleteOne({ _id: portalUser._id }).catch(() => {});
      } else if (payload.createPortalAccount && normalizedEmail && !(err instanceof ConflictError)) {
        // Recover user ID if createdUser ref wasn't assigned before error
        await User.deleteOne({ email: normalizedEmail, createdBy: actor.id, role: ROLES.PATIENT }).catch(() => {});
      }

      if (err?.code === 11000) {
        throw new ConflictError('Duplicate portal account or MRN conflict detected.');
      }
      throw err;
    }
  }

  const { patient, portalUser } = payload.createPortalAccount
    ? await executeWithOptionalTransaction(persistPatientBundle, persistWithCompensatingRollback)
    : await persistPatientBundle(null);

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PATIENT_CREATED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Patient',
    resourceId: patient._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      mrn: patient.mrn,
      portalAccountCreated: Boolean(portalUser),
    },
    ipAddress,
  });

  if (portalUser) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PATIENT_PORTAL_ACCOUNT_CREATED',
      domain: AUDIT_DOMAINS.ADMIN,
      resourceType: 'User',
      resourceId: portalUser._id,
      outcome: AUDIT_OUTCOMES.SUCCESS,
      metadata: {
        patientId: String(patient._id),
        mrn: patient.mrn,
        assignedRole: ROLES.PATIENT,
      },
      ipAddress,
    });
  }

  return {
    patient: projectPatientForRole(patient, actor.role),
    portalUserId: portalUser ? String(portalUser._id) : null,
  };
}

/**
 * Retrieve a single patient by ID with strict ownership, clinical-assignment,
 * and role-projection enforcement.
 */
export async function getPatientById(patientId, actor, ipAddress = null) {
  const patient = await Patient.findById(patientId);
  if (!patient) {
    throw new NotFoundError('Patient record not found');
  }

  if (actor.role === ROLES.PATIENT) {
    if (!patient.userId || String(patient.userId) !== String(actor.id)) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'PATIENT_IDOR_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Patient',
        resourceId: patient._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'cross_patient_read_attempt' },
        ipAddress,
      });
      throw new AuthorizationError('You do not have permission to access another patient record.');
    }
  } else if (actor.role === ROLES.DOCTOR || actor.role === ROLES.NURSE) {
    await assertClinicalPatientAccess(actor, patient, ipAddress);
  } else if (![ROLES.RECEPTIONIST, ROLES.ACCOUNTANT].includes(actor.role)) {
    throw new AuthorizationError('You do not have permission to view individual patient details.');
  }

  return projectPatientForRole(patient, actor.role);
}

/**
 * Update patient demographics (`receptionist` only) OR clinical background
 * (`doctor`, `nurse` assigned only), strictly rejecting cross-domain fields with 403.
 */
export async function updatePatientByRole(patientId, payload, actor, ipAddress = null) {
  const patient = await Patient.findById(patientId);
  if (!patient) {
    throw new NotFoundError('Patient record not found');
  }

  const payloadKeys = Object.keys(payload);
  const touchesDemographics = payloadKeys.some((key) => DEMOGRAPHIC_FIELDS.includes(key));
  const touchesClinical = payloadKeys.some((key) => CLINICAL_BACKGROUND_FIELDS.includes(key));

  if (actor.role === ROLES.RECEPTIONIST) {
    if (touchesClinical) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'PATIENT_PHI_MUTATION_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Patient',
        resourceId: patient._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { attemptedFields: payloadKeys.filter((k) => CLINICAL_BACKGROUND_FIELDS.includes(k)) },
        ipAddress,
      });
      throw new AuthorizationError(
        'You do not have permission to modify clinical allergies or chronic conditions.'
      );
    }

    if (payload.firstName !== undefined) patient.firstName = payload.firstName.trim();
    if (payload.lastName !== undefined) patient.lastName = payload.lastName.trim();
    if (payload.dateOfBirth !== undefined) patient.dateOfBirth = payload.dateOfBirth;
    if (payload.gender !== undefined) patient.gender = payload.gender;
    if (payload.bloodGroup !== undefined) patient.bloodGroup = payload.bloodGroup;
    if (payload.phone !== undefined) patient.phone = payload.phone.trim();
    if (payload.email !== undefined) {
      patient.email = payload.email ? payload.email.trim().toLowerCase() : null;
    }
    if (payload.address !== undefined) {
      patient.address = formatAddress({ ...patient.address?.toObject?.(), ...payload.address });
    }
    if (payload.emergencyContact !== undefined) {
      patient.emergencyContact = formatEmergencyContact({
        ...patient.emergencyContact?.toObject?.(),
        ...payload.emergencyContact,
      });
    }
    if (payload.assignedClinicianIds !== undefined) {
      patient.assignedClinicianIds = await validateAssignedClinicians(payload.assignedClinicianIds);
    }
    if (payload.isActive !== undefined) patient.isActive = payload.isActive;

    await patient.save();

    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PATIENT_UPDATED',
      domain: AUDIT_DOMAINS.CLINICAL,
      resourceType: 'Patient',
      resourceId: patient._id,
      outcome: AUDIT_OUTCOMES.SUCCESS,
      metadata: {
        mrn: patient.mrn,
        updatedFields: payloadKeys,
      },
      ipAddress,
    });

    return projectPatientForRole(patient, actor.role);
  }

  if (actor.role === ROLES.DOCTOR || actor.role === ROLES.NURSE) {
    await assertClinicalPatientAccess(actor, patient, ipAddress);

    if (touchesDemographics || !touchesClinical) {
      throw new AuthorizationError(
        'Doctors and Nurses may only update allergies and chronicConditions on patient records.'
      );
    }

    if (payload.allergies !== undefined) {
      patient.allergies = payload.allergies.map((entry) => ({
        substance: entry.substance.trim(),
        reaction: entry.reaction ? entry.reaction.trim() : '',
        severity: entry.severity || 'mild',
        recordedAt: entry.recordedAt || new Date(),
      }));
    }

    if (payload.chronicConditions !== undefined) {
      patient.chronicConditions = payload.chronicConditions.map((c) => c.trim());
    }

    await patient.save();

    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'PATIENT_CLINICAL_BACKGROUND_UPDATED',
      domain: AUDIT_DOMAINS.CLINICAL,
      resourceType: 'Patient',
      resourceId: patient._id,
      outcome: AUDIT_OUTCOMES.SUCCESS,
      metadata: {
        mrn: patient.mrn,
        updatedFields: payloadKeys.filter((k) => CLINICAL_BACKGROUND_FIELDS.includes(k)),
      },
      ipAddress,
    });

    return projectPatientForRole(patient, actor.role);
  }

  throw new AuthorizationError('You do not have permission to update patient records.');
}

/**
 * Retrieve the authenticated Patient's own linked Patient record (`GET /patients/me`).
 */
export async function getOwnPatientProfile(userId) {
  const patient = await Patient.findOne({ userId });
  if (!patient) {
    throw new NotFoundError('No linked patient record found for this account.');
  }
  return projectPatientForRole(patient, ROLES.PATIENT);
}

/**
 * Allow an authenticated Patient to update only safe contact and emergency contact fields.
 */
export async function updateOwnPatientProfile(userId, payload, ipAddress = null) {
  const patient = await Patient.findOne({ userId });
  if (!patient) {
    throw new NotFoundError('No linked patient record found for this account.');
  }

  if (payload.phone !== undefined) {
    patient.phone = payload.phone.trim();
  }
  if (payload.address !== undefined) {
    patient.address = formatAddress({ ...patient.address?.toObject?.(), ...payload.address });
  }
  if (payload.emergencyContact !== undefined) {
    patient.emergencyContact = formatEmergencyContact({
      ...patient.emergencyContact?.toObject?.(),
      ...payload.emergencyContact,
    });
  }

  await patient.save();

  await recordAuditEvent({
    actorId: userId,
    actorRole: ROLES.PATIENT,
    action: 'PATIENT_SELF_PROFILE_UPDATED',
    domain: AUDIT_DOMAINS.CLINICAL,
    resourceType: 'Patient',
    resourceId: patient._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      mrn: patient.mrn,
      updatedFields: Object.keys(payload),
    },
    ipAddress,
  });

  return projectPatientForRole(patient, ROLES.PATIENT);
}
