import { AuthorizationError } from '../errors/AppError.js';
import { getHospitalSettings, HospitalSettings } from '../models/HospitalSettings.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { recordAuditEvent } from './audit.service.js';

function toSettingsDto(doc) {
  return {
    key: doc.key || 'default',
    currencyCode: doc.currencyCode || 'USD',
    currencySymbol: doc.currencySymbol || '$',
    minorUnitDigits: doc.minorUnitDigits ?? 2,
    defaultTaxRatePercent: doc.defaultTaxRatePercent ?? 0,
    requireBedCleaning: doc.requireBedCleaning ?? true,
    allowPartialPaymentDischarge: doc.allowPartialPaymentDischarge ?? false,
    updatedBy: doc.updatedBy ? String(doc.updatedBy) : null,
    updatedAt: doc.updatedAt || null,
  };
}

export async function fetchHospitalSettings() {
  const settings = await getHospitalSettings();
  return toSettingsDto(settings);
}

export async function updateHospitalSettings(payload, actor, ipAddress = null) {
  if (actor.role === ROLES.ACCOUNTANT && payload.requireBedCleaning !== undefined) {
    await recordAuditEvent({
      actorId: actor.id,
      actorRole: actor.role,
      action: 'SETTINGS_UPDATE_DENIED',
      domain: AUDIT_DOMAINS.RBAC,
      resourceType: 'HospitalSettings',
      outcome: AUDIT_OUTCOMES.DENIED,
      metadata: { attemptedFields: Object.keys(payload) },
      ipAddress,
    });
    throw new AuthorizationError('Accountants cannot modify bed-cleaning operational settings.');
  }

  const updateFields = {
    ...(payload.currencyCode !== undefined
      ? { currencyCode: payload.currencyCode.trim().toUpperCase() }
      : {}),
    ...(payload.currencySymbol !== undefined
      ? { currencySymbol: payload.currencySymbol.trim() }
      : {}),
    ...(payload.minorUnitDigits !== undefined
      ? { minorUnitDigits: payload.minorUnitDigits }
      : {}),
    ...(payload.defaultTaxRatePercent !== undefined
      ? { defaultTaxRatePercent: payload.defaultTaxRatePercent }
      : {}),
    ...(payload.requireBedCleaning !== undefined
      ? { requireBedCleaning: payload.requireBedCleaning }
      : {}),
    ...(payload.allowPartialPaymentDischarge !== undefined
      ? { allowPartialPaymentDischarge: payload.allowPartialPaymentDischarge }
      : {}),
    updatedBy: actor.id,
  };

  const updated = await HospitalSettings.findOneAndUpdate(
    { key: 'default' },
    {
      $set: updateFields,
      $setOnInsert: { key: 'default' },
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'SETTINGS_UPDATED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'HospitalSettings',
    resourceId: updated._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      updatedFields: Object.keys(payload),
      currencyCode: updated.currencyCode,
      minorUnitDigits: updated.minorUnitDigits,
    },
    ipAddress,
  });

  return toSettingsDto(updated);
}
