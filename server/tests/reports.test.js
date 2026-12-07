import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-chars!!';
process.env.CLIENT_URL = 'http://localhost:5173';

import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { Appointment } from '../src/models/Appointment.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Bed } from '../src/models/Bed.js';
import { Department } from '../src/models/Department.js';
import { HospitalSettings } from '../src/models/HospitalSettings.js';
import { Invoice } from '../src/models/Invoice.js';
import { Patient } from '../src/models/Patient.js';
import { PaymentTransaction } from '../src/models/PaymentTransaction.js';
import { ServiceCatalog } from '../src/models/ServiceCatalog.js';
import { User } from '../src/models/User.js';
import { Ward } from '../src/models/Ward.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;

async function createSeededUser({ fullName, email, password = 'Password123', role }) {
  const passwordHash = await bcrypt.hash(password, 6);
  return User.create({
    fullName,
    email,
    passwordHash,
    role,
    isActive: true,
    tokenVersion: 0,
  });
}

async function loginAgent(email, password = 'Password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

describe('Sprint 12 (Module 12 Backend QA): Reports & Analytics', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    await Promise.all([
      Appointment.deleteMany({}),
      Bed.deleteMany({}),
      Department.deleteMany({}),
      HospitalSettings.deleteMany({}),
      Invoice.deleteMany({}),
      Patient.deleteMany({}),
      ServiceCatalog.deleteMany({}),
      User.deleteMany({}),
      Ward.deleteMany({}),
    ]);
  });

  it('1. handles empty datasets, date/pagination validation, and strict 6-role RBAC across all 4 report endpoints', async () => {
    await Promise.all([
      createSeededUser({ fullName: 'Super Admin', email: 'admin@rep.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Accountant', email: 'acc@rep.test', role: ROLES.ACCOUNTANT }),
      createSeededUser({ fullName: 'Receptionist', email: 'rec@rep.test', role: ROLES.RECEPTIONIST }),
      createSeededUser({ fullName: 'Doctor', email: 'doc@rep.test', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Nurse', email: 'nurse@rep.test', role: ROLES.NURSE }),
      createSeededUser({ fullName: 'Patient', email: 'pat@rep.test', role: ROLES.PATIENT }),
    ]);

    const admin = await loginAgent('admin@rep.test');
    const accountant = await loginAgent('acc@rep.test');
    const receptionist = await loginAgent('rec@rep.test');
    const doctor = await loginAgent('doc@rep.test');
    const nurse = await loginAgent('nurse@rep.test');
    const patient = await loginAgent('pat@rep.test');

    // Nurse & Patient denied on ALL 4 report endpoints
    for (const agent of [nurse, patient]) {
      for (const url of [
        '/api/v1/reports/admin-overview',
        '/api/v1/reports/financial',
        '/api/v1/reports/appointments',
        '/api/v1/reports/audit-logs',
      ]) {
        assert.equal((await agent.get(url)).status, 403);
      }
    }

    // Receptionist: appointments ONLY
    assert.equal((await receptionist.get('/api/v1/reports/appointments')).status, 200);
    assert.equal((await receptionist.get('/api/v1/reports/admin-overview')).status, 403);
    assert.equal((await receptionist.get('/api/v1/reports/financial')).status, 403);
    assert.equal((await receptionist.get('/api/v1/reports/audit-logs')).status, 403);

    // Doctor: appointments ONLY
    assert.equal((await doctor.get('/api/v1/reports/appointments')).status, 200);
    assert.equal((await doctor.get('/api/v1/reports/admin-overview')).status, 403);
    assert.equal((await doctor.get('/api/v1/reports/financial')).status, 403);
    assert.equal((await doctor.get('/api/v1/reports/audit-logs')).status, 403);

    // Accountant: financial + audit-logs ONLY
    assert.equal((await accountant.get('/api/v1/reports/financial')).status, 200);
    assert.equal((await accountant.get('/api/v1/reports/audit-logs')).status, 200);
    assert.equal((await accountant.get('/api/v1/reports/admin-overview')).status, 403);
    assert.equal((await accountant.get('/api/v1/reports/appointments')).status, 403);

    // Empty dataset clean defaults
    const emptyOverview = await admin.get('/api/v1/reports/admin-overview');
    assert.equal(emptyOverview.status, 200, JSON.stringify(emptyOverview.body));
    assert.equal(emptyOverview.body.data.report.beds.occupancyPercent, 0);
    assert.equal(emptyOverview.body.data.report.finance.billedMinor, 0);

    const emptyAppts = await receptionist.get('/api/v1/reports/appointments');
    assert.equal(emptyAppts.body.data.report.total, 0);
    assert.equal(emptyAppts.body.data.report.avgTurnaroundMinutes, null);

    // Validation guards (invalid calendar date, reversed range, bad departmentId, limit > 100)
    assert.equal((await admin.get('/api/v1/reports/financial?from=2026-02-30')).status, 400);
    assert.equal(
      (await admin.get('/api/v1/reports/financial?from=2026-12-10&to=2026-12-01')).status,
      400
    );
    assert.equal((await admin.get('/api/v1/reports/appointments?departmentId=bad')).status, 400);
    assert.equal((await admin.get('/api/v1/reports/audit-logs?limit=500')).status, 400);
  });

  it('2. reconciles financial totals, excludes Draft/Void from billed categories, separates refunds/voids, and restricts super_admin to high-level totals', async () => {
    const [adminUser, accountantUser] = await Promise.all([
      createSeededUser({ fullName: 'Super Admin', email: 'admin@rep.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Accountant', email: 'acc@rep.test', role: ROLES.ACCOUNTANT }),
    ]);

    const patient = await Patient.create({
      mrn: 'MRN-2026-0401',
      firstName: 'Tariq',
      lastName: 'Hasan',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'male',
      phone: '+155504401',
      registeredBy: accountantUser._id,
    });

    const labSvc = await ServiceCatalog.create({
      code: 'LAB-CBC-R',
      name: 'CBC',
      category: 'laboratory',
      unitPrice: { amountMinor: 2500, currencyCode: 'USD' },
      taxRatePercent: 0,
    });
    const bedSvc = await ServiceCatalog.create({
      code: 'BED-GEN-R',
      name: 'General Bed',
      category: 'bed_charge',
      unitPrice: { amountMinor: 10000, currencyCode: 'USD' },
      taxRatePercent: 0,
    });

    // 1. Draft invoice (must be excluded from billed/categories)
    await Invoice.create({
      invoiceNo: 'INV-2026-9001',
      patientId: patient._id,
      currencyCode: 'USD',
      minorUnitDigits: 2,
      lineItems: [
        {
          serviceId: labSvc._id,
          code: 'LAB-CBC-R',
          description: 'CBC',
          quantity: 1,
          unitPrice: { amountMinor: 2500, currencyCode: 'USD' },
          taxRatePercent: 0,
          taxAmountMinor: 0,
          lineTotalMinor: 2500,
        },
      ],
      subtotalMinor: 2500,
      discountAmountMinor: 0,
      taxTotalMinor: 0,
      totalAmountMinor: 2500,
      amountPaidMinor: 0,
      balanceDueMinor: 2500,
      status: 'Draft',
      issuedBy: accountantUser._id,
    });

    // 2. Void invoice (counted in voidCount/voidedMinor ONLY, excluded from billed/categories)
    await Invoice.create({
      invoiceNo: 'INV-2026-9002',
      patientId: patient._id,
      currencyCode: 'USD',
      minorUnitDigits: 2,
      lineItems: [
        {
          serviceId: labSvc._id,
          code: 'LAB-CBC-R',
          description: 'CBC',
          quantity: 1,
          unitPrice: { amountMinor: 2500, currencyCode: 'USD' },
          taxRatePercent: 0,
          taxAmountMinor: 0,
          lineTotalMinor: 2500,
        },
      ],
      subtotalMinor: 2500,
      discountAmountMinor: 0,
      taxTotalMinor: 0,
      totalAmountMinor: 2500,
      amountPaidMinor: 0,
      balanceDueMinor: 2500,
      status: 'Void',
      issuedBy: accountantUser._id,
      voidOrRefundReason: 'Entered in error',
      voidedOrRefundedBy: accountantUser._id,
    });

    // 3. Active Partially_Paid invoice (10000 billed, 7000 paid after 3000 refund, 3000 outstanding)
    const activeInv = await Invoice.create({
      invoiceNo: 'INV-2026-9003',
      patientId: patient._id,
      currencyCode: 'USD',
      minorUnitDigits: 2,
      lineItems: [
        {
          serviceId: bedSvc._id,
          code: 'BED-GEN-R',
          description: 'General Bed',
          quantity: 1,
          unitPrice: { amountMinor: 10000, currencyCode: 'USD' },
          taxRatePercent: 0,
          taxAmountMinor: 0,
          lineTotalMinor: 10000,
        },
      ],
      subtotalMinor: 10000,
      discountAmountMinor: 0,
      taxTotalMinor: 0,
      totalAmountMinor: 10000,
      amountPaidMinor: 7000,
      balanceDueMinor: 3000,
      status: 'Partially_Paid',
      issuedBy: accountantUser._id,
      issuedAt: new Date(),
    });

    await PaymentTransaction.create({
      transactionNo: 'TXN-2026-9001',
      invoiceId: activeInv._id,
      patientId: patient._id,
      type: 'Payment',
      method: 'Cash',
      amountMinor: 10000,
      currencyCode: 'USD',
      recordedBy: accountantUser._id,
    });
    await PaymentTransaction.create({
      transactionNo: 'TXN-2026-9002',
      invoiceId: activeInv._id,
      patientId: patient._id,
      type: 'Refund',
      method: 'System_Adjustment',
      amountMinor: 3000,
      currencyCode: 'USD',
      recordedBy: accountantUser._id,
      notes: 'Partial refund',
    });

    const accountant = await loginAgent('acc@rep.test');
    const admin = await loginAgent('admin@rep.test');

    const accFin = await accountant.get('/api/v1/reports/financial');
    assert.equal(accFin.status, 200);
    const r = accFin.body.data.report;
    assert.equal(r.summary.billedMinor, 10000);
    assert.equal(r.summary.collectedMinor, 10000);
    assert.equal(r.summary.refundedMinor, 3000);
    assert.equal(r.summary.netCollectedMinor, 7000);
    assert.equal(r.summary.outstandingMinor, 3000);
    assert.equal(r.summary.voidCount, 1);
    assert.equal(r.summary.voidedMinor, 2500);
    assert.equal(r.byCategory.length, 1);
    assert.equal(r.byCategory[0].category, 'bed_charge');
    assert.equal(r.byPaymentMethod[0].method, 'Cash');

    // Super Admin receives high-level totals ONLY (no byCategory / byPaymentMethod)
    const admFin = await admin.get('/api/v1/reports/financial');
    assert.equal(admFin.status, 200);
    assert.equal(admFin.body.data.report.summary.netCollectedMinor, 7000);
    assert.equal(admFin.body.data.report.byCategory, undefined);
    assert.equal(admFin.body.data.report.byPaymentMethod, undefined);

    // Accountant audit logs locked to domain=billing even if domain=auth is passed
    await AuditLog.create([
      {
        actorId: adminUser._id,
        actorRole: ROLES.SUPER_ADMIN,
        action: 'AUTH_LOGIN',
        domain: AUDIT_DOMAINS.AUTH,
        outcome: AUDIT_OUTCOMES.SUCCESS,
      },
      {
        actorId: accountantUser._id,
        actorRole: ROLES.ACCOUNTANT,
        action: 'INVOICE_CREATED',
        domain: AUDIT_DOMAINS.BILLING,
        outcome: AUDIT_OUTCOMES.SUCCESS,
        metadata: { invoiceNo: 'INV-2026-9003' },
      },
    ]);

    const accAudit = await accountant.get('/api/v1/reports/audit-logs?domain=auth');
    assert.equal(accAudit.status, 200);
    assert.equal(accAudit.body.data.enforcedDomain, 'billing');
    assert.ok(accAudit.body.data.logs.every((l) => l.domain === 'billing'));

    const admAudit = await admin.get('/api/v1/reports/audit-logs?domain=auth');
    assert.equal(admAudit.status, 200);
    assert.ok(admAudit.body.data.logs.some((l) => l.domain === 'auth'));
  });

  it('3. enforces doctor appointment scoping, Asia/Dhaka date boundaries, avgTurnaroundMinutes, and zero PHI/auth leakage', async () => {
    const [, doc1User, doc2User] = await Promise.all([
      createSeededUser({ fullName: 'Super Admin', email: 'admin@rep.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Dr. One', email: 'doc1@rep.test', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Dr. Two', email: 'doc2@rep.test', role: ROLES.DOCTOR }),
    ]);

    const dept = await Department.create({ code: 'CARD', name: 'Cardiology', isActive: true });
    const pat = await Patient.create({
      mrn: 'MRN-2026-0402',
      firstName: 'Nadia',
      lastName: 'Islam',
      dateOfBirth: new Date('1994-04-04'),
      gender: 'female',
      phone: '+155504402',
      registeredBy: doc1User._id,
    });

    // 2026-12-07T18:30:00Z is 2026-12-08 00:30 in Asia/Dhaka (+06:00)
    const startDhakaDec8 = new Date('2026-12-07T18:30:00.000Z');
    await Appointment.create([
      {
        appointmentNo: 'APT-2026-9001',
        patientId: pat._id,
        doctorId: doc1User._id,
        departmentId: dept._id,
        scheduledStart: startDhakaDec8,
        scheduledEnd: new Date(startDhakaDec8.getTime() + 30 * 60000),
        visitType: 'new_consultation',
        intakePreScreenSummary: 'Sensitive PHI summary should never leak',
        status: 'Completed',
        statusUpdatedAt: new Date(startDhakaDec8.getTime() + 45 * 60000),
        statusUpdatedBy: doc1User._id,
        createdBy: doc1User._id,
      },
      {
        appointmentNo: 'APT-2026-9002',
        patientId: pat._id,
        doctorId: doc2User._id,
        departmentId: dept._id,
        scheduledStart: startDhakaDec8,
        scheduledEnd: new Date(startDhakaDec8.getTime() + 30 * 60000),
        visitType: 'follow_up',
        status: 'Completed',
        statusUpdatedAt: new Date(startDhakaDec8.getTime() + 15 * 60000),
        statusUpdatedBy: doc2User._id,
        createdBy: doc2User._id,
      },
    ]);

    const admin = await loginAgent('admin@rep.test');
    const doc1 = await loginAgent('doc1@rep.test');

    // Date boundary: Dec 7 Dhaka should have 0; Dec 8 Dhaka should have 2
    const dec7 = await admin.get('/api/v1/reports/appointments?from=2026-12-07&to=2026-12-07');
    assert.equal(dec7.body.data.report.total, 0);

    const dec8Admin = await admin.get('/api/v1/reports/appointments?from=2026-12-08&to=2026-12-08');
    assert.equal(dec8Admin.body.data.report.total, 2);
    assert.equal(dec8Admin.body.data.report.avgTurnaroundMinutes, 30);

    // Doctor 1 sees ONLY own 1 appointment (45 min turnaround)
    const dec8Doc1 = await doc1.get('/api/v1/reports/appointments?from=2026-12-08&to=2026-12-08');
    assert.equal(dec8Doc1.body.data.report.scopedToDoctor, true);
    assert.equal(dec8Doc1.body.data.report.total, 1);
    assert.equal(dec8Doc1.body.data.report.avgTurnaroundMinutes, 45);

    const serialized = JSON.stringify(dec8Admin.body) + JSON.stringify(dec8Doc1.body);
    assert.equal(serialized.includes('Sensitive PHI'), false);
    assert.equal(serialized.includes('passwordHash'), false);
  });
});
