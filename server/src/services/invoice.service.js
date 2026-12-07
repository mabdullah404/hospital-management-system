import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { Admission } from '../models/Admission.js';
import { Appointment } from '../models/Appointment.js';
import { generateSequenceId } from '../models/Counter.js';
import { getHospitalSettings } from '../models/HospitalSettings.js';
import { Invoice } from '../models/Invoice.js';
import { Patient } from '../models/Patient.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { ServiceCatalog } from '../models/ServiceCatalog.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { recordAuditEvent } from './audit.service.js';

function toInvoiceDto(doc) {
  const patient = doc.patientId && typeof doc.patientId === 'object' ? doc.patientId : null;
  const issuer = doc.issuedBy && typeof doc.issuedBy === 'object' ? doc.issuedBy : null;
  const voidActor =
    doc.voidedOrRefundedBy && typeof doc.voidedOrRefundedBy === 'object'
      ? doc.voidedOrRefundedBy
      : null;

  return {
    id: String(doc._id),
    invoiceNo: doc.invoiceNo,
    patient: patient
      ? {
          id: String(patient._id),
          mrn: patient.mrn,
          fullName: `${patient.firstName} ${patient.lastName}`.trim(),
        }
      : { id: String(doc.patientId) },
    appointmentId: doc.appointmentId ? String(doc.appointmentId) : null,
    admissionId: doc.admissionId ? String(doc.admissionId) : null,
    currencyCode: doc.currencyCode,
    minorUnitDigits: doc.minorUnitDigits,
    lineItems: (doc.lineItems || []).map((item) => ({
      serviceId: String(item.serviceId),
      code: item.code,
      description: item.description,
      quantity: item.quantity,
      unitPrice: {
        amountMinor: item.unitPrice?.amountMinor ?? 0,
        currencyCode: item.unitPrice?.currencyCode || doc.currencyCode,
      },
      taxRatePercent: item.taxRatePercent ?? 0,
      taxAmountMinor: item.taxAmountMinor ?? 0,
      lineTotalMinor: item.lineTotalMinor ?? 0,
    })),
    subtotalMinor: doc.subtotalMinor,
    discountAmountMinor: doc.discountAmountMinor,
    taxTotalMinor: doc.taxTotalMinor,
    totalAmountMinor: doc.totalAmountMinor,
    amountPaidMinor: doc.amountPaidMinor,
    balanceDueMinor: doc.balanceDueMinor,
    status: doc.status,
    issuedBy: issuer
      ? { id: String(issuer._id), fullName: issuer.fullName }
      : { id: String(doc.issuedBy) },
    issuedAt: doc.issuedAt || null,
    voidOrRefundReason: doc.voidOrRefundReason || '',
    voidedOrRefundedBy: voidActor
      ? { id: String(voidActor._id), fullName: voidActor.fullName }
      : doc.voidedOrRefundedBy
        ? { id: String(doc.voidedOrRefundedBy) }
        : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function toTransactionDto(doc) {
  const recorder = doc.recordedBy && typeof doc.recordedBy === 'object' ? doc.recordedBy : null;
  return {
    id: String(doc._id),
    transactionNo: doc.transactionNo,
    invoiceId: String(doc.invoiceId),
    patientId: String(doc.patientId),
    type: doc.type,
    method: doc.method,
    amountMinor: doc.amountMinor,
    currencyCode: doc.currencyCode,
    recordedBy: recorder
      ? { id: String(recorder._id), fullName: recorder.fullName }
      : { id: String(doc.recordedBy) },
    notes: doc.notes || '',
    createdAt: doc.createdAt,
  };
}

async function fetchPopulatedInvoice(id) {
  return Invoice.findById(id)
    .populate('patientId', 'mrn firstName lastName')
    .populate('issuedBy', 'fullName')
    .populate('voidedOrRefundedBy', 'fullName')
    .lean();
}

async function buildLineItemsAndTotals(items, discountAmountMinor, settings) {
  const serviceIds = [...new Set(items.map((i) => i.serviceId))];
  const services = await ServiceCatalog.find({ _id: { $in: serviceIds } }).lean();
  const byId = new Map(services.map((s) => [String(s._id), s]));

  const lineItems = [];
  let subtotalMinor = 0;
  let taxTotalMinor = 0;

  for (const reqItem of items) {
    const svc = byId.get(reqItem.serviceId);
    if (!svc) {
      throw new NotFoundError(`ServiceCatalog item "${reqItem.serviceId}" not found.`);
    }
    if (!svc.isActive) {
      throw new ConflictError(`Service "${svc.code}" (${svc.name}) is inactive.`);
    }
    // Decision #5: reject currency mismatch with 409 Conflict
    if (svc.unitPrice?.currencyCode !== settings.currencyCode) {
      throw new ConflictError(
        `Service "${svc.code}" currency (${svc.unitPrice?.currencyCode}) does not match hospital currency (${settings.currencyCode}).`
      );
    }

    const unitAmount = svc.unitPrice.amountMinor;
    const lineTotalMinor = unitAmount * reqItem.quantity;
    // Decision #4: ServiceCatalog.taxRatePercent === 0 means 0% tax (no fallback)
    const taxRatePercent = svc.taxRatePercent ?? 0;
    const taxAmountMinor =
      taxRatePercent === 0 ? 0 : Math.round((lineTotalMinor * taxRatePercent) / 100);

    subtotalMinor += lineTotalMinor;
    taxTotalMinor += taxAmountMinor;

    lineItems.push({
      serviceId: svc._id,
      code: svc.code,
      description: svc.name,
      quantity: reqItem.quantity,
      unitPrice: {
        amountMinor: unitAmount,
        currencyCode: svc.unitPrice.currencyCode,
      },
      taxRatePercent,
      taxAmountMinor,
      lineTotalMinor,
    });
  }

  if (discountAmountMinor > subtotalMinor) {
    throw new ValidationError('discountAmountMinor cannot exceed subtotalMinor.');
  }

  const totalAmountMinor = subtotalMinor - discountAmountMinor + taxTotalMinor;
  return {
    lineItems,
    subtotalMinor,
    discountAmountMinor,
    taxTotalMinor,
    totalAmountMinor,
  };
}

export async function listInvoices(query = {}, actor) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const filter = {};

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (!patient) {
      return { invoices: [], meta: buildPaginationMeta({ page, limit, total: 0 }) };
    }
    filter.patientId = patient._id;
    filter.status = query.status && query.status !== 'Draft' ? query.status : { $ne: 'Draft' };
    if (query.status === 'Draft') {
      return { invoices: [], meta: buildPaginationMeta({ page, limit, total: 0 }) };
    }
  } else {
    if (query.patientId) filter.patientId = query.patientId;
    if (query.status) filter.status = query.status;
  }

  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) filter.createdAt.$lte = new Date(query.to);
  }

  const [docs, total] = await Promise.all([
    Invoice.find(filter)
      .populate('patientId', 'mrn firstName lastName')
      .populate('issuedBy', 'fullName')
      .populate('voidedOrRefundedBy', 'fullName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Invoice.countDocuments(filter),
  ]);

  return {
    invoices: docs.map(toInvoiceDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createInvoice(payload, actor, ipAddress = null) {
  if (actor.role === ROLES.RECEPTIONIST) {
    if (payload.discountAmountMinor > 0) {
      throw new AuthorizationError('Receptionists cannot apply invoice discounts.');
    }
    if (payload.asDraft) {
      throw new AuthorizationError('Receptionists cannot create Draft invoices.');
    }
  }

  const patient = await Patient.findById(payload.patientId).select('_id').lean();
  if (!patient) {
    throw new NotFoundError('Patient not found.');
  }

  if (payload.appointmentId) {
    const appt = await Appointment.findById(payload.appointmentId).select('_id patientId').lean();
    if (!appt) {
      throw new NotFoundError('Appointment not found.');
    }
    if (String(appt.patientId) !== String(patient._id)) {
      throw new ValidationError('Appointment does not belong to the specified patient.');
    }
  }

  if (payload.admissionId) {
    const adm = await Admission.findById(payload.admissionId).select('_id patientId').lean();
    if (!adm) {
      throw new NotFoundError('Admission not found.');
    }
    if (String(adm.patientId) !== String(patient._id)) {
      throw new ValidationError('Admission does not belong to the specified patient.');
    }
  }

  const settings = await getHospitalSettings();
  const computed = await buildLineItemsAndTotals(
    payload.items,
    payload.discountAmountMinor ?? 0,
    settings
  );

  const invoiceNo = await generateSequenceId('INV');
  const isDraft = Boolean(payload.asDraft);

  const created = await Invoice.create({
    invoiceNo,
    patientId: patient._id,
    appointmentId: payload.appointmentId || null,
    admissionId: payload.admissionId || null,
    currencyCode: settings.currencyCode,
    minorUnitDigits: settings.minorUnitDigits,
    ...computed,
    amountPaidMinor: 0,
    balanceDueMinor: computed.totalAmountMinor,
    status: isDraft ? 'Draft' : 'Issued_Unpaid',
    // Decision #6: creator stored in issuedBy on Draft; updated on /issue
    issuedBy: actor.id,
    issuedAt: isDraft ? null : new Date(),
  });

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'INVOICE_CREATED',
    domain: AUDIT_DOMAINS.BILLING,
    resourceType: 'Invoice',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      invoiceNo: created.invoiceNo,
      status: created.status,
      totalAmountMinor: created.totalAmountMinor,
      currencyCode: created.currencyCode,
    },
    ipAddress,
  });

  return toInvoiceDto(await fetchPopulatedInvoice(created._id));
}

export async function getInvoiceById(id, actor) {
  const invoice = await fetchPopulatedInvoice(id);
  if (!invoice) {
    throw new NotFoundError('Invoice not found.');
  }

  if (actor.role === ROLES.PATIENT) {
    const patient = await Patient.findOne({ userId: actor.id }).select('_id').lean();
    if (!patient || String(invoice.patientId?._id || invoice.patientId) !== String(patient._id)) {
      throw new AuthorizationError('You do not have permission to view this invoice.');
    }
    if (invoice.status === 'Draft') {
      throw new AuthorizationError('Draft invoices are not accessible to patients.');
    }
  }

  const transactions = await PaymentTransaction.find({ invoiceId: invoice._id })
    .populate('recordedBy', 'fullName')
    .sort({ createdAt: 1 })
    .lean();

  return {
    invoice: toInvoiceDto(invoice),
    transactions: transactions.map(toTransactionDto),
  };
}

export async function updateDraftInvoice(id, payload, actor, ipAddress = null) {
  const invoice = await Invoice.findById(id);
  if (!invoice) {
    throw new NotFoundError('Invoice not found.');
  }
  if (invoice.status !== 'Draft') {
    throw new ConflictError('Only Draft invoices can be edited.');
  }

  const settings = await getHospitalSettings();
  const nextItems =
    payload.items ||
    invoice.lineItems.map((i) => ({ serviceId: String(i.serviceId), quantity: i.quantity }));
  const nextDiscount =
    payload.discountAmountMinor !== undefined
      ? payload.discountAmountMinor
      : invoice.discountAmountMinor;

  const computed = await buildLineItemsAndTotals(nextItems, nextDiscount, settings);
  invoice.currencyCode = settings.currencyCode;
  invoice.minorUnitDigits = settings.minorUnitDigits;
  invoice.lineItems = computed.lineItems;
  invoice.subtotalMinor = computed.subtotalMinor;
  invoice.discountAmountMinor = computed.discountAmountMinor;
  invoice.taxTotalMinor = computed.taxTotalMinor;
  invoice.totalAmountMinor = computed.totalAmountMinor;
  invoice.balanceDueMinor = computed.totalAmountMinor - invoice.amountPaidMinor;

  await invoice.save();

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'INVOICE_DRAFT_UPDATED',
    domain: AUDIT_DOMAINS.BILLING,
    resourceType: 'Invoice',
    resourceId: invoice._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      invoiceNo: invoice.invoiceNo,
      totalAmountMinor: invoice.totalAmountMinor,
      discountAmountMinor: invoice.discountAmountMinor,
    },
    ipAddress,
  });

  return toInvoiceDto(await fetchPopulatedInvoice(invoice._id));
}

export async function issueDraftInvoice(id, actor, ipAddress = null) {
  const updated = await Invoice.findOneAndUpdate(
    { _id: id, status: 'Draft' },
    {
      $set: {
        status: 'Issued_Unpaid',
        issuedBy: actor.id,
        issuedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!updated) {
    const existing = await Invoice.findById(id).select('status').lean();
    if (!existing) throw new NotFoundError('Invoice not found.');
    throw new ConflictError('Only Draft invoices can be issued.');
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'INVOICE_ISSUED',
    domain: AUDIT_DOMAINS.BILLING,
    resourceType: 'Invoice',
    resourceId: updated._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: { invoiceNo: updated.invoiceNo },
    ipAddress,
  });

  return toInvoiceDto(await fetchPopulatedInvoice(updated._id));
}

export async function recordPayment(id, payload, actor, ipAddress = null) {
  const existing = await Invoice.findById(id).lean();
  if (!existing) {
    throw new NotFoundError('Invoice not found.');
  }

  if (payload.currencyCode !== existing.currencyCode) {
    throw new ValidationError(
      `Payment currency "${payload.currencyCode}" must match invoice currency "${existing.currencyCode}".`
    );
  }

  // Atomic conditional update to prevent concurrent overpayment
  const updated = await Invoice.findOneAndUpdate(
    {
      _id: id,
      status: { $in: ['Issued_Unpaid', 'Partially_Paid'] },
      balanceDueMinor: { $gte: payload.amountMinor },
    },
    [
      {
        $set: {
          amountPaidMinor: { $add: ['$amountPaidMinor', payload.amountMinor] },
          balanceDueMinor: { $subtract: ['$balanceDueMinor', payload.amountMinor] },
          status: {
            $cond: [
              { $lte: [{ $subtract: ['$balanceDueMinor', payload.amountMinor] }, 0] },
              'Paid',
              'Partially_Paid',
            ],
          },
        },
      },
    ],
    { new: true }
  );

  if (!updated) {
    const latest = await Invoice.findById(id).select('status balanceDueMinor').lean();
    if (!['Issued_Unpaid', 'Partially_Paid'].includes(latest.status)) {
      throw new ConflictError(`Cannot record payment for invoice in status "${latest.status}".`);
    }
    throw new ConflictError(
      `Payment amount (${payload.amountMinor}) exceeds remaining balance (${latest.balanceDueMinor}).`
    );
  }

  let txn;
  try {
    const transactionNo = await generateSequenceId('TXN');
    txn = await PaymentTransaction.create({
      transactionNo,
      invoiceId: updated._id,
      patientId: updated.patientId,
      type: 'Payment',
      method: payload.method,
      amountMinor: payload.amountMinor,
      currencyCode: updated.currencyCode,
      recordedBy: actor.id,
      notes: payload.notes || '',
    });
  } catch (err) {
    // Compensating rollback on transaction creation failure
    await Invoice.updateOne(
      { _id: updated._id },
      {
        $set: {
          amountPaidMinor: existing.amountPaidMinor,
          balanceDueMinor: existing.balanceDueMinor,
          status: existing.status,
        },
      }
    );
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'PAYMENT_RECORDED',
    domain: AUDIT_DOMAINS.BILLING,
    resourceType: 'PaymentTransaction',
    resourceId: txn._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      invoiceNo: updated.invoiceNo,
      transactionNo: txn.transactionNo,
      amountMinor: txn.amountMinor,
      currencyCode: txn.currencyCode,
      method: txn.method,
      invoiceStatus: updated.status,
    },
    ipAddress,
  });

  const populatedTxn = await PaymentTransaction.findById(txn._id)
    .populate('recordedBy', 'fullName')
    .lean();

  return {
    transaction: toTransactionDto(populatedTxn),
    invoice: toInvoiceDto(await fetchPopulatedInvoice(updated._id)),
  };
}

export async function voidInvoice(id, payload, actor, ipAddress = null) {
  const updated = await Invoice.findOneAndUpdate(
    {
      _id: id,
      status: { $in: ['Draft', 'Issued_Unpaid'] },
      amountPaidMinor: 0,
    },
    {
      $set: {
        status: 'Void',
        voidOrRefundReason: payload.reason.trim(),
        voidedOrRefundedBy: actor.id,
      },
    },
    { new: true }
  );

  if (!updated) {
    const existing = await Invoice.findById(id).select('status amountPaidMinor').lean();
    if (!existing) throw new NotFoundError('Invoice not found.');
    if (existing.amountPaidMinor > 0) {
      throw new ConflictError('Invoices with recorded payments cannot be voided; issue a refund instead.');
    }
    throw new ConflictError(`Cannot void invoice in status "${existing.status}".`);
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'INVOICE_VOIDED',
    domain: AUDIT_DOMAINS.BILLING,
    resourceType: 'Invoice',
    resourceId: updated._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      invoiceNo: updated.invoiceNo,
      reason: updated.voidOrRefundReason,
    },
    ipAddress,
  });

  return toInvoiceDto(await fetchPopulatedInvoice(updated._id));
}

export async function refundInvoice(id, payload, actor, ipAddress = null) {
  const existing = await Invoice.findById(id).lean();
  if (!existing) {
    throw new NotFoundError('Invoice not found.');
  }

  if (payload.currencyCode !== existing.currencyCode) {
    throw new ValidationError(
      `Refund currency "${payload.currencyCode}" must match invoice currency "${existing.currencyCode}".`
    );
  }

  // Decision #3: Partial refund reduces amountPaidMinor and recalculates balanceDueMinor;
  // Full refund sets status = 'Refunded'
  const updated = await Invoice.findOneAndUpdate(
    {
      _id: id,
      status: { $in: ['Partially_Paid', 'Paid'] },
      amountPaidMinor: { $gte: payload.amountMinor },
    },
    [
      {
        $set: {
          amountPaidMinor: { $subtract: ['$amountPaidMinor', payload.amountMinor] },
          balanceDueMinor: {
            $subtract: ['$totalAmountMinor', { $subtract: ['$amountPaidMinor', payload.amountMinor] }],
          },
          status: {
            $cond: [
              { $lte: [{ $subtract: ['$amountPaidMinor', payload.amountMinor] }, 0] },
              'Refunded',
              'Partially_Paid',
            ],
          },
          voidOrRefundReason: payload.reason.trim(),
          voidedOrRefundedBy: actor.id,
        },
      },
    ],
    { new: true }
  );

  if (!updated) {
    const latest = await Invoice.findById(id).select('status amountPaidMinor').lean();
    if (!['Partially_Paid', 'Paid'].includes(latest.status)) {
      throw new ConflictError(`Cannot refund invoice in status "${latest.status}".`);
    }
    throw new ConflictError(
      `Refund amount (${payload.amountMinor}) exceeds paid amount (${latest.amountPaidMinor}).`
    );
  }

  let txn;
  try {
    const transactionNo = await generateSequenceId('TXN');
    txn = await PaymentTransaction.create({
      transactionNo,
      invoiceId: updated._id,
      patientId: updated.patientId,
      type: 'Refund',
      method: 'System_Adjustment',
      amountMinor: payload.amountMinor,
      currencyCode: updated.currencyCode,
      recordedBy: actor.id,
      notes: payload.reason.trim(),
    });
  } catch (err) {
    await Invoice.updateOne(
      { _id: updated._id },
      {
        $set: {
          amountPaidMinor: existing.amountPaidMinor,
          balanceDueMinor: existing.balanceDueMinor,
          status: existing.status,
          voidOrRefundReason: existing.voidOrRefundReason || '',
          voidedOrRefundedBy: existing.voidedOrRefundedBy || null,
        },
      }
    );
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'INVOICE_REFUNDED',
    domain: AUDIT_DOMAINS.BILLING,
    resourceType: 'PaymentTransaction',
    resourceId: txn._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      invoiceNo: updated.invoiceNo,
      transactionNo: txn.transactionNo,
      amountMinor: txn.amountMinor,
      currencyCode: txn.currencyCode,
      invoiceStatus: updated.status,
      reason: payload.reason.trim(),
    },
    ipAddress,
  });

  const populatedTxn = await PaymentTransaction.findById(txn._id)
    .populate('recordedBy', 'fullName')
    .lean();

  return {
    transaction: toTransactionDto(populatedTxn),
    invoice: toInvoiceDto(await fetchPopulatedInvoice(updated._id)),
  };
}
