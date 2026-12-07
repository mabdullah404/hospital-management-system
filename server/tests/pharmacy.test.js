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
import { Encounter } from '../src/models/Encounter.js';
import { HospitalSettings, getHospitalSettings } from '../src/models/HospitalSettings.js';
import { Medication } from '../src/models/Medication.js';
import { Patient } from '../src/models/Patient.js';
import { Prescription } from '../src/models/Prescription.js';
import { User } from '../src/models/User.js';
import { seedDevMedications } from '../src/seeds/seedMedications.js';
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

describe('Sprint 9 (Stage 03 Backend QA): Pharmacy Management (Module 9)', () => {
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
      Encounter.deleteMany({}),
      HospitalSettings.deleteMany({}),
      Medication.deleteMany({}),
      Patient.deleteMany({}),
      Prescription.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  it('1. enforces HospitalSettings defaults, seedDevMedications idempotency, minor-unit pricing, and Accountant price-only RBAC', async () => {
    const fallbackSettings = await getHospitalSettings();
    assert.equal(fallbackSettings.currencyCode, 'USD');
    assert.equal(fallbackSettings.minorUnitDigits, 2);

    const firstSeed = await seedDevMedications({ skipConnection: true });
    assert.equal(firstSeed.seededCount, 4);
    assert.equal(firstSeed.createdCount, 4);
    const secondSeed = await seedDevMedications({ skipConnection: true });
    assert.equal(secondSeed.createdCount, 0);

    await Promise.all([
      createSeededUser({ fullName: 'Admin', email: 'admin@med.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Accountant', email: 'acc@med.test', role: ROLES.ACCOUNTANT }),
      createSeededUser({ fullName: 'Doctor', email: 'doc@med.test', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Nurse', email: 'nurse@med.test', role: ROLES.NURSE }),
      createSeededUser({ fullName: 'Receptionist', email: 'rec@med.test', role: ROLES.RECEPTIONIST }),
      createSeededUser({ fullName: 'Patient', email: 'pat@med.test', role: ROLES.PATIENT }),
    ]);

    const admin = await loginAgent('admin@med.test');
    const accountant = await loginAgent('acc@med.test');
    const doctor = await loginAgent('doc@med.test');
    const nurse = await loginAgent('nurse@med.test');
    const receptionist = await loginAgent('rec@med.test');
    const patient = await loginAgent('pat@med.test');

    // Float amountMinor rejected with 400
    const floatRes = await admin.post('/api/v1/pharmacy/medications').send({
      sku: 'MED-FLOAT-1',
      name: 'Float Test',
      form: 'Tablet',
      strength: '10 mg',
      stockQuantity: 10,
      reorderLevel: 5,
      unitPrice: { amountMinor: 12.5, currencyCode: 'USD' },
    });
    assert.equal(floatRes.status, 400);

    // Mismatched currency rejected with 400
    const eurRes = await admin.post('/api/v1/pharmacy/medications').send({
      sku: 'MED-EUR-1',
      name: 'Currency Test',
      form: 'Tablet',
      strength: '10 mg',
      stockQuantity: 10,
      reorderLevel: 5,
      unitPrice: { amountMinor: 500, currencyCode: 'EUR' },
    });
    assert.equal(eurRes.status, 400);

    // Valid creation by super_admin
    const createRes = await admin.post('/api/v1/pharmacy/medications').send({
      sku: 'med-ator-20mg',
      name: 'Atorvastatin 20mg',
      genericName: 'Atorvastatin Calcium',
      form: 'Tablet',
      strength: '20 mg',
      stockQuantity: 50,
      reorderLevel: 10,
      unitPrice: { amountMinor: 1250, currencyCode: 'USD' },
    });
    assert.equal(createRes.status, 201);
    const medId = createRes.body.data.medication.id;
    assert.equal(createRes.body.data.medication.sku, 'MED-ATOR-20MG');

    // Duplicate SKU rejected with 409
    const dupRes = await admin.post('/api/v1/pharmacy/medications').send({
      sku: 'MED-ATOR-20MG',
      name: 'Duplicate',
      form: 'Tablet',
      strength: '20 mg',
      stockQuantity: 5,
      reorderLevel: 2,
      unitPrice: { amountMinor: 100, currencyCode: 'USD' },
    });
    assert.equal(dupRes.status, 409);

    // Accountant can update unitPrice ONLY
    const accPriceRes = await accountant.patch(`/api/v1/pharmacy/medications/${medId}`).send({
      unitPrice: { amountMinor: 1400, currencyCode: 'USD' },
    });
    assert.equal(accPriceRes.status, 200);
    assert.equal(accPriceRes.body.data.medication.unitPrice.amountMinor, 1400);

    // Accountant denied (403) when attempting to update non-price fields or create or adjust stock
    const accNameRes = await accountant.patch(`/api/v1/pharmacy/medications/${medId}`).send({
      name: 'Hacked Name',
    });
    assert.equal(accNameRes.status, 403);
    assert.equal(
      (await accountant.post('/api/v1/pharmacy/medications').send({
        sku: 'MED-X',
        name: 'X',
        form: 'Tablet',
        strength: '1mg',
        stockQuantity: 1,
        reorderLevel: 1,
        unitPrice: { amountMinor: 100, currencyCode: 'USD' },
      })).status,
      403
    );
    assert.equal(
      (await accountant.patch(`/api/v1/pharmacy/medications/${medId}/stock`).send({
        delta: 5,
        reason: 'Restock',
      })).status,
      403
    );

    // Low-stock filter & 6-role read RBAC
    const lowStockRes = await doctor.get('/api/v1/pharmacy/medications?lowStockOnly=true');
    assert.equal(lowStockRes.status, 200);
    assert.equal(lowStockRes.body.data.medications.length, 1);
    assert.equal(lowStockRes.body.data.medications[0].sku, 'MED-METF-500MG');

    assert.equal((await nurse.get('/api/v1/pharmacy/medications')).status, 200);
    assert.equal((await receptionist.get('/api/v1/pharmacy/medications')).status, 403);
    assert.equal((await patient.get('/api/v1/pharmacy/medications')).status, 403);
  });

  it('2. enforces stock adjustments, mandatory reasons, negative-stock guard, and stock RBAC', async () => {
    await Promise.all([
      createSeededUser({ fullName: 'Admin', email: 'admin@med.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Nurse', email: 'nurse@med.test', role: ROLES.NURSE }),
      createSeededUser({ fullName: 'Doctor', email: 'doc@med.test', role: ROLES.DOCTOR }),
    ]);

    const admin = await loginAgent('admin@med.test');
    const nurse = await loginAgent('nurse@med.test');
    const doctor = await loginAgent('doc@med.test');

    const created = await admin.post('/api/v1/pharmacy/medications').send({
      sku: 'MED-STK-1',
      name: 'Stock Test Med',
      form: 'Capsule',
      strength: '250 mg',
      stockQuantity: 10,
      reorderLevel: 5,
      unitPrice: { amountMinor: 300, currencyCode: 'USD' },
    });
    const medId = created.body.data.medication.id;

    // Missing reason or zero delta -> 400
    assert.equal(
      (await nurse.patch(`/api/v1/pharmacy/medications/${medId}/stock`).send({ delta: 5, reason: '' })).status,
      400
    );
    assert.equal(
      (await nurse.patch(`/api/v1/pharmacy/medications/${medId}/stock`).send({ delta: 0, reason: 'Noop' })).status,
      400
    );

    // Doctor cannot adjust stock directly -> 403
    assert.equal(
      (await doctor.patch(`/api/v1/pharmacy/medications/${medId}/stock`).send({ delta: 5, reason: 'Restock' })).status,
      403
    );

    // Nurse positive & negative adjustments
    const addRes = await nurse.patch(`/api/v1/pharmacy/medications/${medId}/stock`).send({
      delta: 5,
      reason: 'Ward replenishment',
    });
    assert.equal(addRes.status, 200);
    assert.equal(addRes.body.data.medication.stockQuantity, 15);

    // Negative stock guard -> 409 and stock remains 15
    const overDeductRes = await nurse.patch(`/api/v1/pharmacy/medications/${medId}/stock`).send({
      delta: -20,
      reason: 'Damaged batch',
    });
    assert.equal(overDeductRes.status, 409);

    const medDoc = await Medication.findById(medId).lean();
    assert.equal(medDoc.stockQuantity, 15);
  });

  it('3. enforces dispense queue, partial/full atomic dispensing, rollback on multi-item failure, concurrency, and non-PHI audit logs', async () => {
    const [, doctorUser, nurseUser] = await Promise.all([
      createSeededUser({ fullName: 'Admin', email: 'admin@med.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Dr. Ayesha', email: 'doc@med.test', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Nurse Sarah', email: 'nurse@med.test', role: ROLES.NURSE }),
      createSeededUser({ fullName: 'Accountant', email: 'acc@med.test', role: ROLES.ACCOUNTANT }),
      createSeededUser({ fullName: 'Receptionist', email: 'rec@med.test', role: ROLES.RECEPTIONIST }),
      createSeededUser({ fullName: 'Patient Tariq', email: 'pat@med.test', role: ROLES.PATIENT }),
    ]);

    const patientRecord = await Patient.create({
      mrn: 'MRN-2026-0099',
      firstName: 'Tariq',
      lastName: 'Hasan',
      dateOfBirth: new Date('1990-01-15'),
      gender: 'male',
      phone: '+155501099',
      registeredBy: doctorUser._id,
    });

    const encounter = await Encounter.create({
      encounterNo: 'ENC-2026-0099',
      patientId: patientRecord._id,
      doctorId: doctorUser._id,
      encounterType: 'outpatient',
      chiefComplaint: 'Chest tightness',
      clinicalNotes: 'Sensitive PHI note',
      status: 'Finalized',
      finalizedAt: new Date(),
    });

    const medA = await Medication.create({
      sku: 'MED-A-1',
      name: 'Med Alpha',
      form: 'Tablet',
      strength: '10 mg',
      stockQuantity: 10,
      reorderLevel: 3,
      unitPrice: { amountMinor: 500, currencyCode: 'USD' },
    });
    const medB = await Medication.create({
      sku: 'MED-B-1',
      name: 'Med Beta',
      form: 'Syrup',
      strength: '100 ml',
      stockQuantity: 2,
      reorderLevel: 2,
      unitPrice: { amountMinor: 900, currencyCode: 'USD' },
    });

    const draftRx = await Prescription.create({
      prescriptionNo: 'RX-2026-0001',
      encounterId: encounter._id,
      patientId: patientRecord._id,
      doctorId: doctorUser._id,
      medications: [
        {
          medicationId: medA._id,
          name: 'Med Alpha',
          dosage: '10 mg',
          frequency: 'OD',
          duration: '5 days',
          route: 'Oral',
          quantityPrescribed: 5,
        },
      ],
      status: 'Draft',
    });

    const finalizedRx = await Prescription.create({
      prescriptionNo: 'RX-2026-0002',
      encounterId: encounter._id,
      patientId: patientRecord._id,
      doctorId: doctorUser._id,
      medications: [
        {
          medicationId: medA._id,
          name: 'Med Alpha',
          dosage: '10 mg',
          frequency: 'OD',
          duration: '5 days',
          route: 'Oral',
          quantityPrescribed: 5,
        },
        {
          medicationId: medB._id,
          name: 'Med Beta',
          dosage: '5 ml',
          frequency: 'BID',
          duration: '5 days',
          route: 'Oral',
          quantityPrescribed: 3,
        },
        {
          medicationId: null,
          name: 'Free-text Vitamin Supplement',
          dosage: '1 tab',
          frequency: 'OD',
          duration: '10 days',
          route: 'Oral',
          quantityPrescribed: 10,
        },
      ],
      status: 'Finalized',
      finalizedAt: new Date(),
    });

    const admin = await loginAgent('admin@med.test');
    const accountant = await loginAgent('acc@med.test');
    const receptionist = await loginAgent('rec@med.test');
    const patient = await loginAgent('pat@med.test');
    const nurse = await loginAgent('nurse@med.test');
    const doctor = await loginAgent('doc@med.test');

    // Non-clinical roles denied on dispense queue and dispense endpoint (403)
    for (const agent of [admin, accountant, receptionist, patient]) {
      assert.equal((await agent.get('/api/v1/pharmacy/dispense-queue')).status, 403);
      assert.equal(
        (
          await agent
            .patch(`/api/v1/pharmacy/prescriptions/${finalizedRx._id}/dispense`)
            .send({ items: [{ medicationId: String(medA._id), quantityDispensed: 1 }] })
        ).status,
        403
      );
    }

    // Dispense queue shows Finalized Pending only (Draft excluded)
    const queueRes = await nurse.get('/api/v1/pharmacy/dispense-queue?dispenseStatus=Pending');
    assert.equal(queueRes.status, 200);
    assert.equal(queueRes.body.data.prescriptions.length, 1);
    assert.equal(queueRes.body.data.prescriptions[0].prescriptionNo, 'RX-2026-0002');

    // Draft prescription cannot be dispensed -> 409
    assert.equal(
      (
        await nurse
          .patch(`/api/v1/pharmacy/prescriptions/${draftRx._id}/dispense`)
          .send({ items: [{ medicationId: String(medA._id), quantityDispensed: 1 }] })
      ).status,
      409
    );

    // Unlinked medicationId rejected -> 400 (never guess/map free-text)
    const otherMed = await Medication.create({
      sku: 'MED-OTHER-1',
      name: 'Unlinked Med',
      form: 'Tablet',
      strength: '5 mg',
      stockQuantity: 20,
      reorderLevel: 5,
      unitPrice: { amountMinor: 100, currencyCode: 'USD' },
    });
    assert.equal(
      (
        await nurse
          .patch(`/api/v1/pharmacy/prescriptions/${finalizedRx._id}/dispense`)
          .send({ items: [{ medicationId: String(otherMed._id), quantityDispensed: 1 }] })
      ).status,
      400
    );

    // Multi-item failure rolls back Med Alpha stock when Med Beta has insufficient stock (2 < 3)
    const rollbackRes = await nurse
      .patch(`/api/v1/pharmacy/prescriptions/${finalizedRx._id}/dispense`)
      .send({
        items: [
          { medicationId: String(medA._id), quantityDispensed: 3 },
          { medicationId: String(medB._id), quantityDispensed: 3 },
        ],
      });
    assert.equal(rollbackRes.status, 409);
    assert.equal((await Medication.findById(medA._id).lean()).stockQuantity, 10);
    assert.equal((await Medication.findById(medB._id).lean()).stockQuantity, 2);

    // Partial dispense: Med Alpha 3 of 5
    const partialRes = await nurse
      .patch(`/api/v1/pharmacy/prescriptions/${finalizedRx._id}/dispense`)
      .send({
        items: [{ medicationId: String(medA._id), quantityDispensed: 3 }],
      });
    assert.equal(partialRes.status, 200);
    assert.equal(partialRes.body.data.prescription.dispenseStatus, 'Partially_Dispensed');
    assert.equal((await Medication.findById(medA._id).lean()).stockQuantity, 7);

    // Over-dispensing remaining Med Alpha (3 + 3 > 5) rejected -> 409
    assert.equal(
      (
        await nurse
          .patch(`/api/v1/pharmacy/prescriptions/${finalizedRx._id}/dispense`)
          .send({ items: [{ medicationId: String(medA._id), quantityDispensed: 3 }] })
      ).status,
      409
    );

    // Concurrent race on remaining stock of Med Beta (stock=2, two simultaneous dispenses of 2)
    // First restock Med Beta to 3 so prescribed=3 is valid, then race two concurrent requests for 2 each on a separate Rx
    const raceRx1 = await Prescription.create({
      prescriptionNo: 'RX-2026-0003',
      encounterId: encounter._id,
      patientId: patientRecord._id,
      doctorId: doctorUser._id,
      medications: [
        {
          medicationId: medB._id,
          name: 'Med Beta',
          dosage: '5 ml',
          frequency: 'BID',
          duration: '2 days',
          route: 'Oral',
          quantityPrescribed: 2,
        },
      ],
      status: 'Finalized',
      finalizedAt: new Date(),
    });
    const raceRx2 = await Prescription.create({
      prescriptionNo: 'RX-2026-0004',
      encounterId: encounter._id,
      patientId: patientRecord._id,
      doctorId: doctorUser._id,
      medications: [
        {
          medicationId: medB._id,
          name: 'Med Beta',
          dosage: '5 ml',
          frequency: 'BID',
          duration: '2 days',
          route: 'Oral',
          quantityPrescribed: 2,
        },
      ],
      status: 'Finalized',
      finalizedAt: new Date(),
    });

    const [r1, r2] = await Promise.all([
      nurse
        .patch(`/api/v1/pharmacy/prescriptions/${raceRx1._id}/dispense`)
        .send({ items: [{ medicationId: String(medB._id), quantityDispensed: 2 }] }),
      doctor
        .patch(`/api/v1/pharmacy/prescriptions/${raceRx2._id}/dispense`)
        .send({ items: [{ medicationId: String(medB._id), quantityDispensed: 2 }] }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 409]);
    assert.equal((await Medication.findById(medB._id).lean()).stockQuantity, 0);

    // Subsequent dispense on already-Dispensed Rx -> 409
    const wonRxId = r1.status === 200 ? raceRx1._id : raceRx2._id;
    assert.equal(
      (
        await nurse
          .patch(`/api/v1/pharmacy/prescriptions/${wonRxId}/dispense`)
          .send({ items: [{ medicationId: String(medB._id), quantityDispensed: 1 }] })
      ).status,
      409
    );

    // Non-PHI AuditLog verification
    const pharmacyAudits = await AuditLog.find({
      domain: AUDIT_DOMAINS.PHARMACY,
      action: 'PHARMACY_PRESCRIPTION_DISPENSED',
      resourceId: { $in: [finalizedRx._id, raceRx1._id, raceRx2._id] },
    }).lean();
    assert.ok(pharmacyAudits.length >= 2);
    const serialized = JSON.stringify(pharmacyAudits);
    assert.equal(serialized.includes('Tariq'), false);
    assert.equal(serialized.includes('Sensitive PHI'), false);
    assert.equal(serialized.includes('Chest tightness'), false);
    assert.ok(pharmacyAudits.every((a) => [String(nurseUser._id), String(doctorUser._id)].includes(String(a.actorId))));
  });
});
