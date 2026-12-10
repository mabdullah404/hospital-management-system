import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-chars!!';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.SUPER_ADMIN_PASSWORD = 'DemoPrimary#9274';
process.env.SEED_DEFAULT_PASSWORD = 'DemoUsers#9274';

import { connectDB, disconnectDB } from '../src/config/db.js';
import { Admission } from '../src/models/Admission.js';
import { Encounter } from '../src/models/Encounter.js';
import { Invoice } from '../src/models/Invoice.js';
import { LabOrder } from '../src/models/LabOrder.js';
import { PaymentTransaction } from '../src/models/PaymentTransaction.js';
import { Prescription } from '../src/models/Prescription.js';
import { User } from '../src/models/User.js';
import { seedDevDemo } from '../src/seeds/seedDemo.js';
import { ROLES } from '../src/utils/constants.js';

let mongoServer;

describe('Synthetic demo data seeding', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('creates linked clinical and billing records idempotently for the six roles', async () => {
    await seedDevDemo({ skipConnection: true });
    const firstCounts = {
      admissions: await Admission.countDocuments({}),
      encounters: await Encounter.countDocuments({}),
      prescriptions: await Prescription.countDocuments({}),
      labs: await LabOrder.countDocuments({}),
      invoices: await Invoice.countDocuments({}),
      payments: await PaymentTransaction.countDocuments({}),
    };

    await seedDevDemo({ skipConnection: true });

    assert.deepEqual(
      {
        admissions: await Admission.countDocuments({}),
        encounters: await Encounter.countDocuments({}),
        prescriptions: await Prescription.countDocuments({}),
        labs: await LabOrder.countDocuments({}),
        invoices: await Invoice.countDocuments({}),
        payments: await PaymentTransaction.countDocuments({}),
      },
      firstCounts
    );
    assert.equal(firstCounts.admissions, 1);
    assert.equal(firstCounts.encounters, 1);
    assert.equal(firstCounts.prescriptions, 1);
    assert.equal(firstCounts.labs, 1);
    assert.equal(firstCounts.invoices, 1);
    assert.equal(firstCounts.payments, 1);

    const [admission, encounter, prescription, lab, invoice, payment] = await Promise.all([
      Admission.findOne({}),
      Encounter.findOne({}),
      Prescription.findOne({}),
      LabOrder.findOne({}),
      Invoice.findOne({}),
      PaymentTransaction.findOne({}),
    ]);

    assert.equal(admission.status, 'Under_Care');
    assert.equal(String(encounter.admissionId), String(admission._id));
    assert.equal(encounter.status, 'Finalized');
    assert.equal(String(prescription.encounterId), String(encounter._id));
    assert.equal(prescription.status, 'Finalized');
    assert.equal(String(lab.encounterId), String(encounter._id));
    assert.equal(lab.status, 'Published');
    assert.equal(String(invoice.admissionId), String(admission._id));
    assert.equal(invoice.status, 'Partially_Paid');
    assert.equal(String(payment.invoiceId), String(invoice._id));
    assert.equal(payment.amountMinor, invoice.amountPaidMinor);

    for (const role of Object.values(ROLES)) {
      assert.ok(await User.exists({ role, isActive: true }), `Expected an active ${role} account`);
    }
  });

  it('refuses to run the synthetic demo seed in production', async () => {
    const previous = {};
    const productionValues = {
      NODE_ENV: 'production',
      MONGO_URI: mongoServer.getUri(),
      JWT_SECRET: 'test-production-jwt-secret-with-more-than-32-characters',
      CLIENT_URL: 'https://medicare.example.test',
      GEMINI_API_KEY: 'test-gemini-key',
    };
    for (const key of Object.keys(productionValues)) {
      previous[key] = process.env[key];
    }
    Object.assign(process.env, productionValues);
    try {
      await assert.rejects(
        seedDevDemo({ skipConnection: true }),
        /Development demo seed cannot run in production/
      );
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
