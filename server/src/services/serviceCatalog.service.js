import { ConflictError, NotFoundError } from '../errors/AppError.js';
import { ServiceCatalog } from '../models/ServiceCatalog.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES } from '../utils/constants.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';

export function toServiceDto(doc) {
  return {
    id: String(doc._id),
    code: doc.code,
    name: doc.name,
    category: doc.category,
    unitPrice: {
      amountMinor: doc.unitPrice?.amountMinor ?? 0,
      currencyCode: doc.unitPrice?.currencyCode || 'USD',
    },
    taxRatePercent: doc.taxRatePercent ?? 0,
    isActive: Boolean(doc.isActive),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listServices(query = {}) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 50 });
  const filter = {};

  if (query.category) {
    filter.category = query.category;
  }
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive === 'true';
  }
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ code: rx }, { name: rx }];
  }

  const [docs, total] = await Promise.all([
    ServiceCatalog.find(filter).sort({ category: 1, name: 1 }).skip(skip).limit(limit).lean(),
    ServiceCatalog.countDocuments(filter),
  ]);

  return {
    services: docs.map(toServiceDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createService(payload, actor, ipAddress = null) {
  const normalizedCode = payload.code.trim().toUpperCase();
  const existing = await ServiceCatalog.findOne({ code: normalizedCode }).lean();
  if (existing) {
    throw new ConflictError(`Service code "${normalizedCode}" already exists.`);
  }

  const created = await ServiceCatalog.create({
    code: normalizedCode,
    name: payload.name.trim(),
    category: payload.category,
    unitPrice: {
      amountMinor: payload.unitPrice.amountMinor,
      currencyCode: payload.unitPrice.currencyCode || 'USD',
    },
    taxRatePercent: payload.taxRatePercent ?? 0,
    isActive: payload.isActive ?? true,
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'SERVICE_CATALOG_CREATED',
    domain: AUDIT_DOMAINS.ADMIN,
    resourceType: 'ServiceCatalog',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      code: created.code,
      category: created.category,
    },
    ipAddress,
  });

  return toServiceDto(created);
}

export async function updateService(id, payload, actor, ipAddress = null) {
  const service = await ServiceCatalog.findById(id);
  if (!service) {
    throw new NotFoundError('Service not found.');
  }

  if (payload.name !== undefined) service.name = payload.name.trim();
  if (payload.category !== undefined) service.category = payload.category;
  if (payload.unitPrice !== undefined) {
    service.unitPrice = {
      amountMinor: payload.unitPrice.amountMinor,
      currencyCode: (payload.unitPrice.currencyCode || service.unitPrice?.currencyCode || 'USD')
        .trim()
        .toUpperCase(),
    };
  }
  if (payload.taxRatePercent !== undefined) service.taxRatePercent = payload.taxRatePercent;
  if (payload.isActive !== undefined) service.isActive = payload.isActive;

  await service.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'SERVICE_CATALOG_UPDATED',
    domain: AUDIT_DOMAINS.BILLING,
    resourceType: 'ServiceCatalog',
    resourceId: service._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      code: service.code,
      updatedFields: Object.keys(payload),
    },
    ipAddress,
  });

  return toServiceDto(service);
}
