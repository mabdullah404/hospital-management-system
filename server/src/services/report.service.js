import mongoose from 'mongoose';
import { APPOINTMENT_STATUSES, Appointment } from '../models/Appointment.js';
import { AuditLog } from '../models/AuditLog.js';
import { Bed } from '../models/Bed.js';
import { getHospitalSettings } from '../models/HospitalSettings.js';
import { Invoice } from '../models/Invoice.js';
import { Patient } from '../models/Patient.js';
import { PaymentTransaction } from '../models/PaymentTransaction.js';
import { User } from '../models/User.js';
import { AUDIT_DOMAINS, ROLE_LIST, ROLES } from '../utils/constants.js';
import { buildPaginationMeta, escapeRegex, parsePagination } from '../utils/pagination.js';
import { getFacilityDayUtcRange, utcDateToFacilityLocal } from '../utils/timezone.js';

const REPORT_TIMEZONE = 'Asia/Dhaka';

function buildUtcDateFilter(from, to) {
  if (!from && !to) return null;
  const range = {};
  if (from) {
    range.$gte = getFacilityDayUtcRange(from, REPORT_TIMEZONE).startUtc;
  }
  if (to) {
    range.$lt = getFacilityDayUtcRange(to, REPORT_TIMEZONE).endUtc;
  }
  return range;
}

export async function getAdminOverview() {
  const settings = await getHospitalSettings();
  const { dateStr: todayDhaka } = utcDateToFacilityLocal(new Date(), REPORT_TIMEZONE);
  const { startUtc, endUtc } = getFacilityDayUtcRange(todayDhaka, REPORT_TIMEZONE);

  const [staffAgg, activePatients, todayApptAgg, bedAgg, invoiceAgg, txnAgg] = await Promise.all([
    User.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$role', count: { $sum: 1 } } },
    ]),
    Patient.countDocuments({ isActive: true }),
    Appointment.aggregate([
      { $match: { scheduledStart: { $gte: startUtc, $lt: endUtc } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Bed.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Invoice.aggregate([
      { $match: { status: { $nin: ['Draft', 'Void'] } } },
      {
        $group: {
          _id: null,
          billedMinor: { $sum: '$totalAmountMinor' },
          outstandingMinor: { $sum: '$balanceDueMinor' },
        },
      },
    ]),
    PaymentTransaction.aggregate([
      { $group: { _id: '$type', totalMinor: { $sum: '$amountMinor' } } },
    ]),
  ]);

  const activeStaffByRole = Object.fromEntries(ROLE_LIST.map((r) => [r, 0]));
  let totalActiveStaff = 0;
  for (const row of staffAgg) {
    if (row._id in activeStaffByRole) {
      activeStaffByRole[row._id] = row.count;
    }
    totalActiveStaff += row.count;
  }

  const todayAppointmentsByStatus = Object.fromEntries(APPOINTMENT_STATUSES.map((s) => [s, 0]));
  let todayAppointmentsTotal = 0;
  for (const row of todayApptAgg) {
    todayAppointmentsByStatus[row._id] = row.count;
    todayAppointmentsTotal += row.count;
  }

  let totalActiveBeds = 0;
  let occupiedBeds = 0;
  const bedsByStatus = { Available: 0, Occupied: 0, Cleaning: 0, Maintenance: 0 };
  for (const row of bedAgg) {
    bedsByStatus[row._id] = row.count;
    totalActiveBeds += row.count;
    if (row._id === 'Occupied') occupiedBeds = row.count;
  }
  const bedOccupancyPercent =
    totalActiveBeds === 0 ? 0 : Math.round((occupiedBeds / totalActiveBeds) * 100);

  let paymentTotal = 0;
  let refundTotal = 0;
  for (const row of txnAgg) {
    if (row._id === 'Payment') paymentTotal = row.totalMinor;
    if (row._id === 'Refund') refundTotal = row.totalMinor;
  }

  return {
    date: todayDhaka,
    timezone: REPORT_TIMEZONE,
    currencyCode: settings.currencyCode,
    minorUnitDigits: settings.minorUnitDigits,
    staff: {
      totalActive: totalActiveStaff,
      byRole: activeStaffByRole,
    },
    patients: {
      totalActive: activePatients,
    },
    appointmentsToday: {
      total: todayAppointmentsTotal,
      byStatus: todayAppointmentsByStatus,
    },
    beds: {
      totalActive: totalActiveBeds,
      occupied: occupiedBeds,
      occupancyPercent: bedOccupancyPercent,
      byStatus: bedsByStatus,
    },
    finance: {
      billedMinor: invoiceAgg[0]?.billedMinor ?? 0,
      collectedMinor: paymentTotal - refundTotal,
      outstandingMinor: invoiceAgg[0]?.outstandingMinor ?? 0,
    },
  };
}

export async function getFinancialReport(query = {}, actor) {
  const settings = await getHospitalSettings();
  const dateFilter = buildUtcDateFilter(query.from, query.to);
  const createdMatch = dateFilter ? { createdAt: dateFilter } : {};

  const [invoiceTotalsAgg, voidAgg, categoryAgg, txnByTypeAndMethodAgg] = await Promise.all([
    Invoice.aggregate([
      { $match: { ...createdMatch, status: { $nin: ['Draft', 'Void'] } } },
      {
        $group: {
          _id: null,
          invoiceCount: { $sum: 1 },
          billedMinor: { $sum: '$totalAmountMinor' },
          outstandingMinor: {
            $sum: {
              $cond: [
                { $in: ['$status', ['Issued_Unpaid', 'Partially_Paid']] },
                '$balanceDueMinor',
                0,
              ],
            },
          },
        },
      },
    ]),
    Invoice.aggregate([
      { $match: { ...createdMatch, status: 'Void' } },
      {
        $group: {
          _id: null,
          voidCount: { $sum: 1 },
          voidedMinor: { $sum: '$totalAmountMinor' },
        },
      },
    ]),
    Invoice.aggregate([
      { $match: { ...createdMatch, status: { $nin: ['Draft', 'Void'] } } },
      { $unwind: '$lineItems' },
      {
        $lookup: {
          from: 'servicecatalogs',
          localField: 'lineItems.serviceId',
          foreignField: '_id',
          as: 'svc',
        },
      },
      {
        $group: {
          _id: { $ifNull: [{ $arrayElemAt: ['$svc.category', 0] }, 'other'] },
          subtotalMinor: { $sum: '$lineItems.lineTotalMinor' },
          taxMinor: { $sum: '$lineItems.taxAmountMinor' },
          lineCount: { $sum: 1 },
        },
      },
      { $sort: { subtotalMinor: -1, _id: 1 } },
    ]),
    PaymentTransaction.aggregate([
      { $match: createdMatch },
      {
        $group: {
          _id: { type: '$type', method: '$method' },
          amountMinor: { $sum: '$amountMinor' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  let collectedMinor = 0;
  let refundedMinor = 0;
  let refundCount = 0;
  const byPaymentMethod = [];

  for (const row of txnByTypeAndMethodAgg) {
    if (row._id.type === 'Payment') {
      collectedMinor += row.amountMinor;
      byPaymentMethod.push({
        method: row._id.method,
        amountMinor: row.amountMinor,
        count: row.count,
      });
    } else if (row._id.type === 'Refund') {
      refundedMinor += row.amountMinor;
      refundCount += row.count;
    }
  }
  byPaymentMethod.sort((a, b) => b.amountMinor - a.amountMinor);

  const summary = {
    invoiceCount: invoiceTotalsAgg[0]?.invoiceCount ?? 0,
    billedMinor: invoiceTotalsAgg[0]?.billedMinor ?? 0,
    collectedMinor,
    refundedMinor,
    netCollectedMinor: collectedMinor - refundedMinor,
    outstandingMinor: invoiceTotalsAgg[0]?.outstandingMinor ?? 0,
    voidCount: voidAgg[0]?.voidCount ?? 0,
    voidedMinor: voidAgg[0]?.voidedMinor ?? 0,
    refundCount,
  };

  const base = {
    currencyCode: settings.currencyCode,
    minorUnitDigits: settings.minorUnitDigits,
    timezone: REPORT_TIMEZONE,
    range: { from: query.from || null, to: query.to || null },
    summary,
  };

  // Decision #3: super_admin receives high-level totals only; accountant receives full breakdown
  if (actor.role === ROLES.SUPER_ADMIN) {
    return base;
  }

  return {
    ...base,
    byCategory: categoryAgg.map((row) => ({
      category: row._id,
      subtotalMinor: row.subtotalMinor,
      taxMinor: row.taxMinor,
      totalMinor: row.subtotalMinor + row.taxMinor,
      lineCount: row.lineCount,
    })),
    byPaymentMethod,
  };
}

export async function getAppointmentReport(query = {}, actor) {
  const dateFilter = buildUtcDateFilter(query.from, query.to);
  const match = {};
  if (dateFilter) match.scheduledStart = dateFilter;
  if (query.departmentId) {
    match.departmentId = new mongoose.Types.ObjectId(query.departmentId);
  }
  // Doctor sees own appointments only
  if (actor.role === ROLES.DOCTOR) {
    match.doctorId = new mongoose.Types.ObjectId(actor.id);
  }

  const [statusAgg, deptAgg, dailyAgg, turnaroundAgg] = await Promise.all([
    Appointment.aggregate([
      { $match: match },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Appointment.aggregate([
      { $match: match },
      {
        $lookup: {
          from: 'departments',
          localField: 'departmentId',
          foreignField: '_id',
          as: 'dept',
        },
      },
      {
        $group: {
          _id: '$departmentId',
          code: { $first: { $arrayElemAt: ['$dept.code', 0] } },
          name: { $first: { $arrayElemAt: ['$dept.name', 0] } },
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
    ]),
    Appointment.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$scheduledStart',
              timezone: REPORT_TIMEZONE,
            },
          },
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    // Decision #2: Completed appointments only, scheduledStart -> statusUpdatedAt
    Appointment.aggregate([
      { $match: { ...match, status: 'Completed' } },
      {
        $project: {
          durationMinutes: {
            $divide: [{ $subtract: ['$statusUpdatedAt', '$scheduledStart'] }, 60000],
          },
        },
      },
      {
        $group: {
          _id: null,
          avgMinutes: { $avg: '$durationMinutes' },
          completedCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const byStatus = Object.fromEntries(APPOINTMENT_STATUSES.map((s) => [s, 0]));
  let total = 0;
  for (const row of statusAgg) {
    byStatus[row._id] = row.count;
    total += row.count;
  }

  const rawAvg = turnaroundAgg[0]?.avgMinutes;
  const avgTurnaroundMinutes =
    rawAvg === null || rawAvg === undefined ? null : Math.round(rawAvg * 10) / 10;

  return {
    timezone: REPORT_TIMEZONE,
    range: { from: query.from || null, to: query.to || null },
    scopedToDoctor: actor.role === ROLES.DOCTOR,
    total,
    byStatus,
    avgTurnaroundMinutes,
    byDepartment: deptAgg.map((row) => ({
      departmentId: row._id ? String(row._id) : null,
      code: row.code || 'UNASSIGNED',
      name: row.name || 'Unassigned',
      count: row.count,
    })),
    dailyTrend: dailyAgg.map((row) => ({
      date: row._id,
      total: row.total,
      completed: row.completed,
    })),
  };
}

export async function getAuditLogsReport(query = {}, actor) {
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 20 });
  const filter = {};

  // Accountant is strictly locked to billing domain server-side
  if (actor.role === ROLES.ACCOUNTANT) {
    filter.domain = AUDIT_DOMAINS.BILLING;
  } else if (query.domain) {
    filter.domain = query.domain;
  }

  if (query.outcome) filter.outcome = query.outcome;
  if (query.action) {
    filter.action = new RegExp(escapeRegex(query.action), 'i');
  }

  const dateFilter = buildUtcDateFilter(query.from, query.to);
  if (dateFilter) {
    filter.createdAt = dateFilter;
  }

  const [docs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate('actorId', 'fullName role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    logs: docs.map((doc) => {
      const actorObj =
        doc.actorId && typeof doc.actorId === 'object' ? doc.actorId : null;
      return {
        id: String(doc._id),
        actor: actorObj
          ? { id: String(actorObj._id), fullName: actorObj.fullName, role: actorObj.role }
          : doc.actorId
            ? { id: String(doc.actorId), role: doc.actorRole }
            : { id: null, role: doc.actorRole },
        actorRole: doc.actorRole,
        action: doc.action,
        domain: doc.domain,
        resourceType: doc.resourceType || null,
        resourceId: doc.resourceId ? String(doc.resourceId) : null,
        outcome: doc.outcome,
        metadata: doc.metadata || {},
        ipAddress: doc.ipAddress || null,
        createdAt: doc.createdAt,
      };
    }),
    meta: buildPaginationMeta({ page, limit, total }),
    enforcedDomain: actor.role === ROLES.ACCOUNTANT ? AUDIT_DOMAINS.BILLING : null,
  };
}
