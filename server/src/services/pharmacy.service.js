import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { getHospitalSettings } from '../models/HospitalSettings.js';
import { Medication } from '../models/Medication.js';
import { Prescription } from '../models/Prescription.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';

export function toMedicationDto(doc) {
  const stockQuantity = doc.stockQuantity ?? 0;
  const reorderLevel = doc.reorderLevel ?? 10;
  return {
    id: String(doc._id),
    sku: doc.sku,
    name: doc.name,
    genericName: doc.genericName || '',
    form: doc.form,
    strength: doc.strength,
    stockQuantity,
    reorderLevel,
    isLowStock: stockQuantity <= reorderLevel,
    unitPrice: {
      amountMinor: doc.unitPrice?.amountMinor ?? 0,
      currencyCode: doc.unitPrice?.currencyCode || 'USD',
    },
    isActive: Boolean(doc.isActive),
    updatedBy: doc.updatedBy ? String(doc.updatedBy) : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toDispenseQueueDto(doc) {
  const patient = doc.patientId && typeof doc.patientId === 'object' ? doc.patientId : null;
  const doctor = doc.doctorId && typeof doc.doctorId === 'object' ? doc.doctorId : null;
  const dispensedBy = doc.dispensedBy && typeof doc.dispensedBy === 'object' ? doc.dispensedBy : null;

  return {
    id: String(doc._id),
    prescriptionNo: doc.prescriptionNo,
    patient: patient
      ? {
          id: String(patient._id),
          mrn: patient.mrn,
          fullName: `${patient.firstName} ${patient.lastName}`.trim(),
        }
      : { id: String(doc.patientId) },
    doctor: doctor
      ? { id: String(doctor._id), fullName: doctor.fullName }
      : { id: String(doc.doctorId) },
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
    status: doc.status,
    dispenseStatus: doc.dispenseStatus,
    dispensedBy: dispensedBy
      ? { id: String(dispensedBy._id), fullName: dispensedBy.fullName }
      : doc.dispensedBy
        ? { id: String(doc.dispensedBy) }
        : null,
    dispensedAt: doc.dispensedAt || null,
    finalizedAt: doc.finalizedAt || null,
    createdAt: doc.createdAt,
  };
}

async function assertCurrencyMatchesHospitalSettings(currencyCode) {
  const settings = await getHospitalSettings();
  const normalized = String(currencyCode || '').trim().toUpperCase();
  if (normalized !== settings.currencyCode) {
    throw new ValidationError(
      `unitPrice.currencyCode "${normalized}" must match hospital currency "${settings.currencyCode}".`
    );
  }
}

export async function listMedications(query = {}) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const filter = {};

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === 'true';
  }
  if (query.lowStockOnly === 'true') {
    filter.$expr = { $lte: ['$stockQuantity', '$reorderLevel'] };
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ sku: rx }, { name: rx }, { genericName: rx }];
  }

  const [docs, total] = await Promise.all([
    Medication.find(filter).sort({ name: 1, sku: 1 }).skip(skip).limit(limit).lean(),
    Medication.countDocuments(filter),
  ]);

  return {
    medications: docs.map(toMedicationDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createMedication(payload, actor, ipAddress = null) {
  const normalizedSku = payload.sku.trim().toUpperCase();
  const existing = await Medication.findOne({ sku: normalizedSku }).lean();
  if (existing) {
    throw new ConflictError(`Medication SKU "${normalizedSku}" already exists.`);
  }

  await assertCurrencyMatchesHospitalSettings(payload.unitPrice.currencyCode);

  const created = await Medication.create({
    sku: normalizedSku,
    name: payload.name.trim(),
    genericName: payload.genericName?.trim() || '',
    form: payload.form,
    strength: payload.strength.trim(),
    stockQuantity: payload.stockQuantity,
    reorderLevel: payload.reorderLevel,
    unitPrice: {
      amountMinor: payload.unitPrice.amountMinor,
      currencyCode: payload.unitPrice.currencyCode.trim().toUpperCase(),
    },
    isActive: payload.isActive ?? true,
    updatedBy: actor.id,
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PHARMACY_MEDICATION_CREATED',
    domain: AUDIT_DOMAINS.PHARMACY,
    resourceType: 'Medication',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      sku: created.sku,
      stockQuantity: created.stockQuantity,
      amountMinor: created.unitPrice.amountMinor,
      currencyCode: created.unitPrice.currencyCode,
    },
    ipAddress,
  });

  return toMedicationDto(created);
}

export async function updateMedication(id, payload, actor, ipAddress = null) {
  if (actor.role === ROLES.ACCOUNTANT) {
    const keys = Object.keys(payload);
    if (keys.some((key) => key !== 'unitPrice')) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'PHARMACY_MEDICATION_UPDATE_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'Medication',
        resourceId: id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { attemptedFields: keys },
        ipAddress,
      });
      throw new AuthorizationError('Accountants may only update medication unitPrice.');
    }
  }

  const medication = await Medication.findById(id);
  if (!medication) {
    throw new NotFoundError('Medication not found.');
  }

  if (payload.sku !== undefined) {
    const normalizedSku = payload.sku.trim().toUpperCase();
    if (normalizedSku !== medication.sku) {
      const duplicate = await Medication.findOne({ sku: normalizedSku, _id: { $ne: id } }).lean();
      if (duplicate) {
        throw new ConflictError(`Medication SKU "${normalizedSku}" already exists.`);
      }
      medication.sku = normalizedSku;
    }
  }

  if (payload.name !== undefined) medication.name = payload.name.trim();
  if (payload.genericName !== undefined) medication.genericName = payload.genericName.trim();
  if (payload.form !== undefined) medication.form = payload.form;
  if (payload.strength !== undefined) medication.strength = payload.strength.trim();
  if (payload.reorderLevel !== undefined) medication.reorderLevel = payload.reorderLevel;
  if (payload.isActive !== undefined) medication.isActive = payload.isActive;

  if (payload.unitPrice !== undefined) {
    await assertCurrencyMatchesHospitalSettings(payload.unitPrice.currencyCode);
    medication.unitPrice = {
      amountMinor: payload.unitPrice.amountMinor,
      currencyCode: payload.unitPrice.currencyCode.trim().toUpperCase(),
    };
  }

  medication.updatedBy = actor.id;
  await medication.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PHARMACY_MEDICATION_UPDATED',
    domain: AUDIT_DOMAINS.PHARMACY,
    resourceType: 'Medication',
    resourceId: medication._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      sku: medication.sku,
      updatedFields: Object.keys(payload),
    },
    ipAddress,
  });

  return toMedicationDto(medication);
}

export async function adjustMedicationStock(id, payload, actor, ipAddress = null) {
  const { delta, reason } = payload;
  const filter =
    delta < 0 ? { _id: id, stockQuantity: { $gte: Math.abs(delta) } } : { _id: id };

  const updated = await Medication.findOneAndUpdate(
    filter,
    {
      $inc: { stockQuantity: delta },
      $set: { updatedBy: actor.id },
    },
    { new: true }
  ).lean();

  if (!updated) {
    const existing = await Medication.findById(id).lean();
    if (!existing) {
      throw new NotFoundError('Medication not found.');
    }
    throw new ConflictError(
      `Insufficient stock for "${existing.name}" (${existing.sku}). Available: ${existing.stockQuantity}.`
    );
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PHARMACY_STOCK_ADJUSTED',
    domain: AUDIT_DOMAINS.PHARMACY,
    resourceType: 'Medication',
    resourceId: updated._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      sku: updated.sku,
      delta,
      previousQuantity: updated.stockQuantity - delta,
      newQuantity: updated.stockQuantity,
      reason: reason.trim(),
    },
    ipAddress,
  });

  return toMedicationDto(updated);
}

export async function listDispenseQueue(query = {}) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const filter = { status: 'Finalized' };

  if (query.dispenseStatus && query.dispenseStatus !== 'All') {
    filter.dispenseStatus = query.dispenseStatus;
  }
  if (query.search) {
    filter.prescriptionNo = new RegExp(escapeRegex(query.search), 'i');
  }

  const [docs, total] = await Promise.all([
    Prescription.find(filter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('doctorId', 'fullName')
      .populate('dispensedBy', 'fullName')
      .sort({ finalizedAt: 1, createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Prescription.countDocuments(filter),
  ]);

  return {
    prescriptions: docs.map(toDispenseQueueDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

async function rollbackStockDecrements(decremented) {
  for (const entry of decremented) {
    await Medication.updateOne(
      { _id: entry.medicationId },
      { $inc: { stockQuantity: entry.quantityDispensed } }
    );
  }
}

export async function dispensePrescription(prescriptionId, payload, actor, ipAddress = null) {
  const prescription = await Prescription.findById(prescriptionId);
  if (!prescription) {
    throw new NotFoundError('Prescription not found.');
  }

  if (prescription.status !== 'Finalized') {
    throw new ConflictError('Only Finalized prescriptions can be dispensed.');
  }
  if (prescription.dispenseStatus === 'Dispensed') {
    throw new ConflictError('Prescription has already been fully dispensed.');
  }

  const seenIds = new Set();
  for (const item of payload.items) {
    if (seenIds.has(item.medicationId)) {
      throw new ValidationError(`Duplicate medicationId "${item.medicationId}" in dispense payload.`);
    }
    seenIds.add(item.medicationId);
  }

  // Validate each item against catalog-linked prescription lines (never guess free-text items)
  const targetLinesByMedId = new Map();
  for (const item of payload.items) {
    const matchingLines = prescription.medications.filter(
      (line) => line.medicationId && String(line.medicationId) === item.medicationId
    );
    if (matchingLines.length === 0) {
      throw new ValidationError(
        `Medication "${item.medicationId}" is not linked on this prescription.`
      );
    }

    const totalDispensedSoFar = matchingLines.reduce(
      (sum, line) => sum + (line.quantityDispensed || 0),
      0
    );
    const hasPrescribedLimit = matchingLines.every(
      (line) => line.quantityPrescribed !== null && line.quantityPrescribed !== undefined
    );
    if (hasPrescribedLimit) {
      const totalPrescribed = matchingLines.reduce((sum, line) => sum + line.quantityPrescribed, 0);
      if (totalDispensedSoFar + item.quantityDispensed > totalPrescribed) {
        throw new ConflictError(
          `Dispense quantity exceeds prescribed quantity (${totalPrescribed}) for "${matchingLines[0].name}".`
        );
      }
    }

    targetLinesByMedId.set(item.medicationId, matchingLines);
  }

  const decremented = [];
  try {
    for (const item of payload.items) {
      const updatedMed = await Medication.findOneAndUpdate(
        {
          _id: item.medicationId,
          isActive: true,
          stockQuantity: { $gte: item.quantityDispensed },
        },
        {
          $inc: { stockQuantity: -item.quantityDispensed },
          $set: { updatedBy: actor.id },
        },
        { new: true }
      ).lean();

      if (!updatedMed) {
        const existingMed = await Medication.findById(item.medicationId).lean();
        if (!existingMed) {
          throw new NotFoundError(`Medication "${item.medicationId}" not found.`);
        }
        if (!existingMed.isActive) {
          throw new ConflictError(`Medication "${existingMed.name}" (${existingMed.sku}) is inactive.`);
        }
        throw new ConflictError(
          `Insufficient stock for "${existingMed.name}" (${existingMed.sku}). Available: ${existingMed.stockQuantity}, requested: ${item.quantityDispensed}.`
        );
      }

      decremented.push({
        medicationId: item.medicationId,
        quantityDispensed: item.quantityDispensed,
      });

      // Apply dispensed count across matching line item(s)
      let remainingToAllocate = item.quantityDispensed;
      const lines = targetLinesByMedId.get(item.medicationId);
      for (let i = 0; i < lines.length && remainingToAllocate > 0; i += 1) {
        const line = lines[i];
        if (line.quantityPrescribed !== null && line.quantityPrescribed !== undefined) {
          const room = Math.max(0, line.quantityPrescribed - (line.quantityDispensed || 0));
          const add = Math.min(room, remainingToAllocate);
          line.quantityDispensed = (line.quantityDispensed || 0) + add;
          remainingToAllocate -= add;
        } else if (i === lines.length - 1) {
          line.quantityDispensed = (line.quantityDispensed || 0) + remainingToAllocate;
          remainingToAllocate = 0;
        }
      }
    }

    const catalogLines = prescription.medications.filter((line) => Boolean(line.medicationId));
    const allCatalogLinesFulfilled =
      catalogLines.length > 0 &&
      catalogLines.every((line) => {
        const target = line.quantityPrescribed ?? 1;
        return (line.quantityDispensed || 0) >= target;
      });

    prescription.dispenseStatus = allCatalogLinesFulfilled ? 'Dispensed' : 'Partially_Dispensed';
    prescription.dispensedBy = actor.id;
    prescription.dispensedAt = new Date();

    await prescription.save();
  } catch (err) {
    if (decremented.length > 0) {
      await rollbackStockDecrements(decremented);
    }
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PHARMACY_PRESCRIPTION_DISPENSED',
    domain: AUDIT_DOMAINS.PHARMACY,
    resourceType: 'Prescription',
    resourceId: prescription._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      prescriptionNo: prescription.prescriptionNo,
      dispenseStatus: prescription.dispenseStatus,
      itemCount: decremented.length,
    },
    ipAddress,
  });

  const populated = await Prescription.findById(prescription._id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('doctorId', 'fullName')
    .populate('dispensedBy', 'fullName')
    .lean();

  return toDispenseQueueDto(populated);
}
