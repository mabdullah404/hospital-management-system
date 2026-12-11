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
import { AuditLog } from '../src/models/AuditLog.js';
import { Counter } from '../src/models/Counter.js';
import { HospitalSettings } from '../src/models/HospitalSettings.js';
import { Invoice } from '../src/models/Invoice.js';
import { Patient } from '../src/models/Patient.js';
import { PaymentTransaction } from '../src/models/PaymentTransaction.js';
import { ServiceCatalog } from '../src/models/ServiceCatalog.js';
import { User } from '../src/models/User.js';
import { AUDIT_DOMAINS, ROLES } from '../src/utils/constants.js';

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

describe('Sprint 10 (Module 10 Backend QA): Billing, Payments & Hospital Settings', () => {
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
      Counter.deleteMany({}),
      HospitalSettings.deleteMany({}),
      Invoice.deleteMany({}),
      Patient.deleteMany({}),
      ServiceCatalog.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  it('1. enforces HospitalSettings GET/PATCH RBAC and ServiceCatalog PATCH API', async () => {
    await Promise.all([
      createSeededUser({ fullName: 'Super Admin', email: 'admin@bill.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Accountant', email: 'acc@bill.test', role: ROLES.ACCOUNTANT }),
      createSeededUser({ fullName: 'Doctor', email: 'doc@bill.test', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Nurse', email: 'nurse@bill.test', role: ROLES.NURSE }),
      createSeededUser({ fullName: 'Receptionist', email: 'rec@bill.test', role: ROLES.RECEPTIONIST }),
      createSeededUser({ fullName: 'Patient', email: 'pat@bill.test', role: ROLES.PATIENT }),
    ]);

    const admin = await loginAgent('admin@bill.test');
    const accountant = await loginAgent('acc@bill.test');
    const doctor = await loginAgent('doc@bill.test');
    const nurse = await loginAgent('nurse@bill.test');
    const receptionist = await loginAgent('rec@bill.test');
    const patient = await loginAgent('pat@bill.test');

    // All 6 roles can read settings
    for (const agent of [admin, accountant, doctor, nurse, receptionist, patient]) {
      const res = await agent.get('/api/v1/settings');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.settings.currencyCode, 'USD');
    }

    // Non-admin/non-accountant denied on PATCH /settings
    for (const agent of [doctor, nurse, receptionist, patient]) {
      assert.equal((await agent.patch('/api/v1/settings').send({ defaultTaxRatePercent: 5 })).status, 403);
    }

    // Accountant denied on requireBedCleaning (403)
    assert.equal(
      (await accountant.patch('/api/v1/settings').send({ requireBedCleaning: false })).status,
      403
    );

    // Accountant allowed on billing/tax/currency settings
    const accPatch = await accountant
      .patch('/api/v1/settings')
      .send({ defaultTaxRatePercent: 15, allowPartialPaymentDischarge: true });
    assert.equal(accPatch.status, 200);
    assert.equal(accPatch.body.data.settings.defaultTaxRatePercent, 15);
    assert.equal(accPatch.body.data.settings.allowPartialPaymentDischarge, true);

    // Super Admin allowed on all settings
    const adminPatch = await admin.patch('/api/v1/settings').send({ requireBedCleaning: false });
    assert.equal(adminPatch.status, 200);
    assert.equal(adminPatch.body.data.settings.requireBedCleaning, false);

    // ServiceCatalog PATCH
    const svcCreate = await admin.post('/api/v1/services').send({
      code: 'CONS-GEN',
      name: 'General Consultation',
      category: 'consultation',
      unitPrice: { amountMinor: 5000, currencyCode: 'USD' },
      taxRatePercent: 0,
    });
    assert.equal(svcCreate.status, 201);
    const svcId = svcCreate.body.data.service.id;

    const svcPatch = await accountant.patch(`/api/v1/services/${svcId}`).send({
      unitPrice: { amountMinor: 5500, currencyCode: 'USD' },
      taxRatePercent: 10,
    });
    assert.equal(svcPatch.status, 200);
    assert.equal(svcPatch.body.data.service.unitPrice.amountMinor, 5500);
    assert.equal(svcPatch.body.data.service.taxRatePercent, 10);

    // Receptionist denied on PATCH /services/:id
    assert.equal(
      (await receptionist.patch(`/api/v1/services/${svcId}`).send({ name: 'Nope' })).status,
      403
    );
  });

  it('2. enforces Invoice RBAC (super_admin/doctor/nurse 403), integer minor units, Decision #4 tax, Decision #5 currency 409, and Decision #6 Draft issuedBy', async () => {
    const [, accountantUser, , , , patientUser1, patientUser2] = await Promise.all([
      createSeededUser({ fullName: 'Super Admin', email: 'admin@bill.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Accountant', email: 'acc@bill.test', role: ROLES.ACCOUNTANT }),
      createSeededUser({ fullName: 'Doctor', email: 'doc@bill.test', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Nurse', email: 'nurse@bill.test', role: ROLES.NURSE }),
      createSeededUser({ fullName: 'Receptionist', email: 'rec@bill.test', role: ROLES.RECEPTIONIST }),
      createSeededUser({ fullName: 'Patient One', email: 'pat1@bill.test', role: ROLES.PATIENT }),
      createSeededUser({ fullName: 'Patient Two', email: 'pat2@bill.test', role: ROLES.PATIENT }),
    ]);

    const pat1 = await Patient.create({
      mrn: 'MRN-2026-0101',
      firstName: 'Tariq',
      lastName: 'Hasan',
      dateOfBirth: new Date('1992-05-10'),
      gender: 'male',
      phone: '+155501101',
      userId: patientUser1._id,
      registeredBy: accountantUser._id,
    });
    const pat2 = await Patient.create({
      mrn: 'MRN-2026-0102',
      firstName: 'Sara',
      lastName: 'Ali',
      dateOfBirth: new Date('1993-07-12'),
      gender: 'female',
      phone: '+155501102',
      userId: patientUser2._id,
      registeredBy: accountantUser._id,
    });

    const svcZeroTax = await ServiceCatalog.create({
      code: 'CONS-01',
      name: 'Consultation',
      category: 'consultation',
      unitPrice: { amountMinor: 2000, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: true,
    });
    const svcTenTax = await ServiceCatalog.create({
      code: 'LAB-01',
      name: 'CBC Panel',
      category: 'laboratory',
      unitPrice: { amountMinor: 1500, currencyCode: 'USD' },
      taxRatePercent: 10,
      isActive: true,
    });

    const admin = await loginAgent('admin@bill.test');
    const accountant = await loginAgent('acc@bill.test');
    const doctor = await loginAgent('doc@bill.test');
    const nurse = await loginAgent('nurse@bill.test');
    const receptionist = await loginAgent('rec@bill.test');
    const patient1 = await loginAgent('pat1@bill.test');
    const patient2 = await loginAgent('pat2@bill.test');

    // Set HospitalSettings defaultTaxRatePercent = 18; Decision #4 says taxRatePercent=0 still yields 0% tax
    await admin.patch('/api/v1/settings').send({ defaultTaxRatePercent: 18 });

    // Decision #2: super_admin, doctor, nurse get 403 on /invoices
    for (const agent of [admin, doctor, nurse]) {
      assert.equal((await agent.get('/api/v1/invoices')).status, 403);
      assert.equal(
        (
          await agent.post('/api/v1/invoices').send({
            patientId: String(pat1._id),
            items: [{ serviceId: String(svcZeroTax._id), quantity: 1 }],
          })
        ).status,
        403
      );
    }

    // Float rejected with 400
    assert.equal(
      (
        await accountant.post('/api/v1/invoices').send({
          patientId: String(pat1._id),
          items: [{ serviceId: String(svcZeroTax._id), quantity: 1 }],
          discountAmountMinor: 10.5,
        })
      ).status,
      400
    );

    // Receptionist denied on asDraft & discountAmountMinor > 0
    assert.equal(
      (
        await receptionist.post('/api/v1/invoices').send({
          patientId: String(pat1._id),
          items: [{ serviceId: String(svcZeroTax._id), quantity: 1 }],
          asDraft: true,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await receptionist.post('/api/v1/invoices').send({
          patientId: String(pat1._id),
          items: [{ serviceId: String(svcZeroTax._id), quantity: 1 }],
          discountAmountMinor: 100,
        })
      ).status,
      403
    );

    // Decision #6: Accountant creates Draft -> issuedBy=accountant.id, issuedAt=null
    // Decision #4: svcZeroTax has 0% tax -> taxTotalMinor=0 (even though defaultTaxRatePercent=18)
    const draftRes = await accountant.post('/api/v1/invoices').send({
      patientId: String(pat1._id),
      items: [{ serviceId: String(svcZeroTax._id), quantity: 2 }],
      discountAmountMinor: 500,
      asDraft: true,
    });
    assert.equal(draftRes.status, 201);
    const draftInv = draftRes.body.data.invoice;
    assert.equal(draftInv.status, 'Draft');
    assert.equal(draftInv.issuedBy.id, String(accountantUser._id));
    assert.equal(draftInv.issuedAt, null);
    assert.equal(draftInv.subtotalMinor, 4000);
    assert.equal(draftInv.taxTotalMinor, 0);
    assert.equal(draftInv.totalAmountMinor, 3500);

    // Patient cannot see Draft invoice
    assert.equal((await patient1.get('/api/v1/invoices')).body.data.invoices.length, 0);
    assert.equal((await patient1.get(`/api/v1/invoices/${draftInv.id}`)).status, 403);

    // Update Draft & Issue
    const updDraft = await accountant.patch(`/api/v1/invoices/${draftInv.id}`).send({
      items: [
        { serviceId: String(svcZeroTax._id), quantity: 1 },
        { serviceId: String(svcTenTax._id), quantity: 2 },
      ],
      discountAmountMinor: 200,
    });
    assert.equal(updDraft.status, 200);
    assert.equal(updDraft.body.data.invoice.subtotalMinor, 5000);
    assert.equal(updDraft.body.data.invoice.taxTotalMinor, 300); // 0 + 10% of 3000
    assert.equal(updDraft.body.data.invoice.totalAmountMinor, 5100);

    const issuedRes = await accountant.patch(`/api/v1/invoices/${draftInv.id}/issue`);
    assert.equal(issuedRes.status, 200);
    assert.equal(issuedRes.body.data.invoice.status, 'Issued_Unpaid');
    assert.ok(issuedRes.body.data.invoice.issuedAt);

    // Patient 1 sees own issued invoice; Patient 2 gets 403
    assert.equal((await patient1.get('/api/v1/invoices')).body.data.invoices.length, 1);
    assert.equal((await patient2.get(`/api/v1/invoices/${draftInv.id}`)).status, 403);

    // Decision #5: Change HospitalSettings currency to EUR -> creating invoice with USD service returns 409
    await accountant.patch('/api/v1/settings').send({ currencyCode: 'EUR', currencySymbol: '€' });
    const mismatchRes = await receptionist.post('/api/v1/invoices').send({
      patientId: String(pat1._id),
      items: [{ serviceId: String(svcZeroTax._id), quantity: 1 }],
    });
    assert.equal(mismatchRes.status, 409);
  });

  it('3. enforces atomic payments, concurrency guard, append-only PaymentTransaction, Void, and Decision #3 partial/full Refunds', async () => {
    const [, accountantUser] = await Promise.all([
      createSeededUser({ fullName: 'Receptionist', email: 'rec@bill.test', role: ROLES.RECEPTIONIST }),
      createSeededUser({ fullName: 'Accountant', email: 'acc@bill.test', role: ROLES.ACCOUNTANT }),
      createSeededUser({ fullName: 'Patient', email: 'pat@bill.test', role: ROLES.PATIENT }),
    ]);

    const pat = await Patient.create({
      mrn: 'MRN-2026-0201',
      firstName: 'Nadia',
      lastName: 'Islam',
      dateOfBirth: new Date('1995-03-20'),
      gender: 'female',
      phone: '+155502201',
      registeredBy: accountantUser._id,
    });

    const svc = await ServiceCatalog.create({
      code: 'PROC-01',
      name: 'Minor Procedure',
      category: 'procedure',
      unitPrice: { amountMinor: 10000, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: true,
    });

    const receptionist = await loginAgent('rec@bill.test');
    const accountant = await loginAgent('acc@bill.test');
    const patient = await loginAgent('pat@bill.test');

    // Create Issued_Unpaid invoice for 10000 minor ($100.00)
    const invRes = await receptionist.post('/api/v1/invoices').send({
      patientId: String(pat._id),
      items: [{ serviceId: String(svc._id), quantity: 1 }],
    });
    assert.equal(invRes.status, 201);
    const invId = invRes.body.data.invoice.id;

    // Patient cannot pay (403)
    assert.equal(
      (
        await patient
          .post(`/api/v1/invoices/${invId}/payments`)
          .send({ amountMinor: 1000, currencyCode: 'USD', method: 'Cash' })
      ).status,
      403
    );

    // Partial payment by receptionist: 4000
    const pay1 = await receptionist
      .post(`/api/v1/invoices/${invId}/payments`)
      .send({ amountMinor: 4000, currencyCode: 'USD', method: 'Cash' });
    assert.equal(pay1.status, 201);
    assert.equal(pay1.body.data.invoice.status, 'Partially_Paid');
    assert.equal(pay1.body.data.invoice.balanceDueMinor, 6000);

    // Void rejected when amountPaidMinor > 0 (409)
    assert.equal(
      (await accountant.patch(`/api/v1/invoices/${invId}/void`).send({ reason: 'Cannot void paid' }))
        .status,
      409
    );

    // Concurrent race on remaining 6000: exactly one 201 and one 409
    const [race1, race2] = await Promise.all([
      receptionist
        .post(`/api/v1/invoices/${invId}/payments`)
        .send({ amountMinor: 6000, currencyCode: 'USD', method: 'Card_Sim' }),
      accountant
        .post(`/api/v1/invoices/${invId}/payments`)
        .send({ amountMinor: 6000, currencyCode: 'USD', method: 'Insurance_Sim' }),
    ]);
    assert.deepEqual([race1.status, race2.status].sort(), [201, 409]);

    const afterPay = await accountant.get(`/api/v1/invoices/${invId}`);
    assert.equal(afterPay.body.data.invoice.status, 'Paid');
    assert.equal(afterPay.body.data.invoice.balanceDueMinor, 0);
    assert.equal(afterPay.body.data.invoice.amountPaidMinor, 10000);

    // Decision #3: Partial refund of 3000 -> amountPaidMinor=7000, balanceDueMinor=3000, status='Partially_Paid'
    const ref1 = await accountant.post(`/api/v1/invoices/${invId}/refund`).send({
      amountMinor: 3000,
      currencyCode: 'USD',
      reason: 'Duplicate line charge adjustment',
    });
    assert.equal(ref1.status, 200);
    assert.equal(ref1.body.data.invoice.amountPaidMinor, 7000);
    assert.equal(ref1.body.data.invoice.balanceDueMinor, 3000);
    assert.equal(ref1.body.data.invoice.status, 'Partially_Paid');

    // Decision #3: Remaining full refund of 7000 -> amountPaidMinor=0, status='Refunded'
    const ref2 = await accountant.post(`/api/v1/invoices/${invId}/refund`).send({
      amountMinor: 7000,
      currencyCode: 'USD',
      reason: 'Full service cancellation refund',
    });
    assert.equal(ref2.status, 200);
    assert.equal(ref2.body.data.invoice.amountPaidMinor, 0);
    assert.equal(ref2.body.data.invoice.balanceDueMinor, 10000);
    assert.equal(ref2.body.data.invoice.status, 'Refunded');

    // Append-only PaymentTransaction immutability
    await assert.rejects(
      () => PaymentTransaction.updateOne({ invoiceId: invId }, { $set: { amountMinor: 1 } }),
      /append-only/
    );
    await assert.rejects(() => PaymentTransaction.deleteMany({ invoiceId: invId }), /append-only/);

    // Void test on fresh unpaid invoice
    const unpaidRes = await receptionist.post('/api/v1/invoices').send({
      patientId: String(pat._id),
      items: [{ serviceId: String(svc._id), quantity: 1 }],
    });
    const unpaidId = unpaidRes.body.data.invoice.id;
    assert.equal(
      (await receptionist.patch(`/api/v1/invoices/${unpaidId}/void`).send({ reason: 'Not allowed' }))
        .status,
      403
    );
    const voidRes = await accountant
      .patch(`/api/v1/invoices/${unpaidId}/void`)
      .send({ reason: 'Patient cancelled before service' });
    assert.equal(voidRes.status, 200);
    assert.equal(voidRes.body.data.invoice.status, 'Void');

    // Verify non-PHI billing audit logs
    const audits = await AuditLog.find({ domain: AUDIT_DOMAINS.BILLING }).lean();
    assert.ok(audits.length >= 5);
    const serialized = JSON.stringify(audits);
    assert.equal(serialized.includes('Nadia'), false);
  });

  it('returns 503 for Stripe checkout when Stripe keys are not configured and handles invalid webhook signature', async () => {
    const accUser = await createSeededUser({
      fullName: 'Accountant',
      email: 'acc@medicare.test',
      role: ROLES.ACCOUNTANT,
    });
    const accountant = await loginAgent('acc@medicare.test');
    const patientUser = await User.create({
      fullName: 'Stripe Patient',
      email: 'stripepat@medicare.test',
      passwordHash: await bcrypt.hash('TestPass123!', 10),
      role: ROLES.PATIENT,
      isActive: true,
    });
    const pat = await Patient.create({
      mrn: 'MRN-STRIPE-1',
      firstName: 'Stripe',
      lastName: 'Patient',
      fullName: 'Stripe Patient',
      dateOfBirth: new Date('1995-01-01T00:00:00.000Z'),
      gender: 'male',
      phone: '+8801700001234',
      userId: patientUser._id,
      registeredBy: accUser._id,
    });
    const svc = await ServiceCatalog.create({
      code: 'CONS-STR',
      name: 'Consultation',
      category: 'consultation',
      unitPrice: { amountMinor: 5000, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: true,
    });

    const draftRes = await accountant.post('/api/v1/invoices').send({
      patientId: String(pat._id),
      items: [{ serviceId: String(svc._id), quantity: 1 }],
    });
    assert.equal(draftRes.status, 201);
    const invId = draftRes.body.data.invoice.id;
    await accountant.patch(`/api/v1/invoices/${invId}/issue`);

    const checkoutRes = await accountant.post(`/api/v1/invoices/${invId}/stripe-checkout`);
    assert.equal(checkoutRes.status, 503);

    const webhookRes = await request(app)
      .post('/api/v1/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ id: 'evt_test' }));
    assert.equal(webhookRes.status, 503);
  });
});
