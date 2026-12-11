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
import { Admission } from '../src/models/Admission.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Bed } from '../src/models/Bed.js';
import { Counter } from '../src/models/Counter.js';
import { HospitalSettings } from '../src/models/HospitalSettings.js';
import { Invoice } from '../src/models/Invoice.js';
import { Patient } from '../src/models/Patient.js';
import { ServiceCatalog } from '../src/models/ServiceCatalog.js';
import { User } from '../src/models/User.js';
import { Ward } from '../src/models/Ward.js';
import { seedDevWards } from '../src/seeds/seedWards.js';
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

describe('Sprint 11 (Module 11 Backend QA): Bed & Admission Management', () => {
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
      Admission.deleteMany({}),
      Bed.deleteMany({}),
      Counter.deleteMany({}),
      HospitalSettings.deleteMany({}),
      Invoice.deleteMany({}),
      Patient.deleteMany({}),
      ServiceCatalog.deleteMany({}),
      User.deleteMany({}),
      Ward.deleteMany({}),
    ]);
  });

  it('1. enforces idempotent seedDevWards, Ward/Bed creation RBAC, and Bed status transitions', async () => {
    const s1 = await seedDevWards({ skipConnection: true });
    assert.equal(s1.createdWards, 3);
    assert.equal(s1.createdBeds, 7);
    const s2 = await seedDevWards({ skipConnection: true });
    assert.equal(s2.createdWards, 0);
    assert.equal(s2.createdBeds, 0);

    await Promise.all([
      createSeededUser({ fullName: 'Super Admin', email: 'admin@adm.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Nurse', email: 'nurse@adm.test', role: ROLES.NURSE }),
      createSeededUser({ fullName: 'Doctor', email: 'doc@adm.test', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Patient', email: 'pat@adm.test', role: ROLES.PATIENT }),
    ]);

    const admin = await loginAgent('admin@adm.test');
    const nurse = await loginAgent('nurse@adm.test');
    const doctor = await loginAgent('doc@adm.test');
    const patient = await loginAgent('pat@adm.test');

    // Patient denied on /wards/beds (403)
    assert.equal((await patient.get('/api/v1/wards/beds')).status, 403);

    // Doctor/Nurse can view wards/beds, cannot create wards/beds (403)
    const board = await nurse.get('/api/v1/wards/beds');
    assert.equal(board.status, 200);
    assert.equal(board.body.data.wards.length, 3);

    const bedService = await ServiceCatalog.findOne({ code: 'BED-GEN-DAY' }).lean();
    assert.equal(
      (
        await nurse.post('/api/v1/wards').send({
          code: 'WARD-X',
          name: 'Ward X',
          wardType: 'General',
          dailyRateServiceId: String(bedService._id),
        })
      ).status,
      403
    );

    // Super Admin creates ward + bed; non-bed_charge service rejected (400)
    const labSvc = await ServiceCatalog.findOne({ code: 'LAB-CBC' }).lean();
    assert.equal(
      (
        await admin.post('/api/v1/wards').send({
          code: 'WARD-BAD',
          name: 'Bad Ward',
          wardType: 'General',
          dailyRateServiceId: String(labSvc._id),
        })
      ).status,
      400
    );

    const newWard = await admin.post('/api/v1/wards').send({
      code: 'WARD-EMG-1',
      name: 'Emergency Bay',
      wardType: 'Emergency',
      floor: '1st Floor',
      dailyRateServiceId: String(bedService._id),
    });
    assert.equal(newWard.status, 201);
    const wardId = newWard.body.data.ward.id;

    const newBed = await admin.post(`/api/v1/wards/${wardId}/beds`).send({ bedNumber: 'EMG-101' });
    assert.equal(newBed.status, 201);
    const bedId = newBed.body.data.bed.id;

    // Available -> Maintenance -> Available (Nurse allowed, Doctor denied)
    assert.equal(
      (await doctor.patch(`/api/v1/wards/beds/${bedId}/status`).send({ status: 'Maintenance' })).status,
      403
    );
    const maint = await nurse
      .patch(`/api/v1/wards/beds/${bedId}/status`)
      .send({ status: 'Maintenance' });
    assert.equal(maint.status, 200);
    assert.equal(maint.body.data.bed.status, 'Maintenance');

    const avail = await admin
      .patch(`/api/v1/wards/beds/${bedId}/status`)
      .send({ status: 'Available' });
    assert.equal(avail.status, 200);
    assert.equal(avail.body.data.bed.status, 'Available');
  });

  it('2. enforces Admission RBAC, duplicate active guard, cancel, concurrent bed locking, start-care, transfer, billing-clear, discharge, and PHI masking', async () => {
    await seedDevWards({ skipConnection: true });

    const [, doctorUser, , , , patUser1] = await Promise.all([
      createSeededUser({ fullName: 'Super Admin', email: 'admin@adm.test', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Dr. Ayesha', email: 'doc@adm.test', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Nurse Sarah', email: 'nurse@adm.test', role: ROLES.NURSE }),
      createSeededUser({ fullName: 'Receptionist', email: 'rec@adm.test', role: ROLES.RECEPTIONIST }),
      createSeededUser({ fullName: 'Accountant', email: 'acc@adm.test', role: ROLES.ACCOUNTANT }),
      createSeededUser({ fullName: 'Patient One', email: 'pat1@adm.test', role: ROLES.PATIENT }),
    ]);

    const pat1 = await Patient.create({
      mrn: 'MRN-2026-0301',
      firstName: 'Tariq',
      lastName: 'Hasan',
      dateOfBirth: new Date('1990-02-10'),
      gender: 'male',
      phone: '+155503301',
      userId: patUser1._id,
      registeredBy: doctorUser._id,
    });
    const pat2 = await Patient.create({
      mrn: 'MRN-2026-0302',
      firstName: 'Nadia',
      lastName: 'Islam',
      dateOfBirth: new Date('1992-08-20'),
      gender: 'female',
      phone: '+155503302',
      registeredBy: doctorUser._id,
    });

    const admin = await loginAgent('admin@adm.test');
    const doctor = await loginAgent('doc@adm.test');
    const nurse = await loginAgent('nurse@adm.test');
    const receptionist = await loginAgent('rec@adm.test');
    const accountant = await loginAgent('acc@adm.test');
    const patient1 = await loginAgent('pat1@adm.test');

    // Decision #5: super_admin gets 403 on Admission APIs
    assert.equal((await admin.get('/api/v1/admissions')).status, 403);
    assert.equal(
      (
        await admin.post('/api/v1/admissions').send({
          patientId: String(pat1._id),
          requestedWardType: 'General',
          admittingDiagnosis: 'Test',
        })
      ).status,
      403
    );

    // Doctor creates admission order for pat1, then cancels it
    const orderCancelable = await doctor.post('/api/v1/admissions').send({
      patientId: String(pat1._id),
      requestedWardType: 'General',
      admittingDiagnosis: 'Acute appendicitis observation',
    });
    assert.equal(orderCancelable.status, 201);
    const cancelId = orderCancelable.body.data.admission.id;

    // Duplicate active admission rejected with 409
    assert.equal(
      (
        await doctor.post('/api/v1/admissions').send({
          patientId: String(pat1._id),
          requestedWardType: 'ICU',
          admittingDiagnosis: 'Duplicate active attempt',
        })
      ).status,
      409
    );

    // Cancel succeeds; terminal Admission_Cancelled rejects further workflow
    const cancelled = await doctor.patch(`/api/v1/admissions/${cancelId}/cancel`);
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.admission.status, 'Admission_Cancelled');

    const beds = await Bed.find({}).sort({ bedNumber: 1 }).lean();
    const bed1 = beds[0];
    const bed2 = beds[1];

    assert.equal(
      (await receptionist.patch(`/api/v1/admissions/${cancelId}/admit`).send({ bedId: String(bed1._id) }))
        .status,
      409
    );

    // Order admissions for pat1 & pat2
    const adm1Res = await doctor.post('/api/v1/admissions').send({
      patientId: String(pat1._id),
      requestedWardType: 'General',
      admittingDiagnosis: 'Sensitive Clinical Diagnosis Alpha',
    });
    const adm2Res = await doctor.post('/api/v1/admissions').send({
      patientId: String(pat2._id),
      requestedWardType: 'General',
      admittingDiagnosis: 'Sensitive Clinical Diagnosis Beta',
    });
    const adm1Id = adm1Res.body.data.admission.id;
    const adm2Id = adm2Res.body.data.admission.id;

    // Concurrent bed assignment race on bed1 -> exactly one 200 and one 409
    const [race1, race2] = await Promise.all([
      receptionist.patch(`/api/v1/admissions/${adm1Id}/admit`).send({ bedId: String(bed1._id) }),
      nurse.patch(`/api/v1/admissions/${adm2Id}/admit`).send({ bedId: String(bed1._id) }),
    ]);
    assert.deepEqual([race1.status, race2.status].sort(), [200, 409]);

    const wonAdmId = race1.status === 200 ? adm1Id : adm2Id;
    const wonPatientId = wonAdmId === adm1Id ? pat1._id : pat2._id;

    // Transfer & discharge-initiate rejected in Admitted_Bed_Assigned (must be Under_Care)
    assert.equal(
      (
        await nurse
          .patch(`/api/v1/admissions/${wonAdmId}/transfer-bed`)
          .send({ newBedId: String(bed2._id), reason: 'Too early' })
      ).status,
      409
    );
    assert.equal(
      (
        await doctor
          .patch(`/api/v1/admissions/${wonAdmId}/discharge-initiate`)
          .send({ dischargeSummary: 'Too early discharge' })
      ).status,
      409
    );

    // Start care -> Under_Care
    const started = await nurse.patch(`/api/v1/admissions/${wonAdmId}/start-care`);
    assert.equal(started.status, 200);
    assert.equal(started.body.data.admission.status, 'Under_Care');

    // Transfer bed from bed1 -> bed2 (requireBedCleaning=true -> bed1 enters Cleaning)
    const transferred = await receptionist
      .patch(`/api/v1/admissions/${wonAdmId}/transfer-bed`)
      .send({ newBedId: String(bed2._id), reason: 'Closer to nursing station' });
    assert.equal(transferred.status, 200);
    assert.equal(transferred.body.data.admission.bedHistory.length, 2);
    assert.equal((await Bed.findById(bed1._id).lean()).status, 'Cleaning');
    assert.equal((await Bed.findById(bed2._id).lean()).status, 'Occupied');

    // Nurse cannot manually change Occupied bed2 status (409), can mark Cleaning bed1 Available
    assert.equal(
      (await nurse.patch(`/api/v1/wards/beds/${bed2._id}/status`).send({ status: 'Available' }))
        .status,
      409
    );
    assert.equal(
      (await nurse.patch(`/api/v1/wards/beds/${bed1._id}/status`).send({ status: 'Available' }))
        .status,
      200
    );

    // PHI Masking: Accountant & Receptionist see null for admittingDiagnosis & dischargeSummary
    const accView = await accountant.get(`/api/v1/admissions/${wonAdmId}`);
    assert.equal(accView.status, 200);
    assert.equal(accView.body.data.admission.admittingDiagnosis, null);

    // Discharge initiate (Doctor) -> nursing-clear (Nurse)
    const discInit = await doctor
      .patch(`/api/v1/admissions/${wonAdmId}/discharge-initiate`)
      .send({ dischargeSummary: 'Sensitive Discharge Summary: recovered well.' });
    assert.equal(discInit.status, 200);
    assert.equal(discInit.body.data.admission.status, 'Discharge_Initiated');

    const nurseClear = await nurse.patch(`/api/v1/admissions/${wonAdmId}/nursing-clear`);
    assert.equal(nurseClear.status, 200);
    assert.equal(nurseClear.body.data.admission.status, 'Billing_Clearance_Pending');

    // Discharge blocked before billing clearance (409)
    assert.equal((await receptionist.patch(`/api/v1/admissions/${wonAdmId}/discharge`)).status, 409);

    // Billing clearance blocked with 0 linked invoices (409)
    assert.equal((await accountant.patch(`/api/v1/admissions/${wonAdmId}/billing-clear`)).status, 409);

    // Create linked invoice for 10000 minor and pay 4000 partial
    const bedSvc = await ServiceCatalog.findOne({ code: 'BED-GEN-DAY' }).lean();
    const invRes = await accountant.post('/api/v1/invoices').send({
      patientId: String(wonPatientId),
      admissionId: wonAdmId,
      items: [{ serviceId: String(bedSvc._id), quantity: 1 }],
    });
    assert.equal(invRes.status, 201);
    const invId = invRes.body.data.invoice.id;

    await receptionist
      .post(`/api/v1/invoices/${invId}/payments`)
      .send({ amountMinor: 4000, currencyCode: 'USD', method: 'Cash' });

    // With allowPartialPaymentDischarge=false, billing-clear is blocked (409)
    assert.equal((await accountant.patch(`/api/v1/admissions/${wonAdmId}/billing-clear`)).status, 409);

    // Enable allowPartialPaymentDischarge=true and disable requireBedCleaning=false
    await accountant
      .patch('/api/v1/settings')
      .send({ allowPartialPaymentDischarge: true });
    await admin.patch('/api/v1/settings').send({ requireBedCleaning: false });

    const billClear = await accountant.patch(`/api/v1/admissions/${wonAdmId}/billing-clear`);
    assert.equal(billClear.status, 200);
    assert.ok(billClear.body.data.admission.billingClearedAt);

    // Finalize discharge -> Discharged, bed2 released directly to Available (requireBedCleaning=false)
    const discharged = await receptionist.patch(`/api/v1/admissions/${wonAdmId}/discharge`);
    assert.equal(discharged.status, 200);
    assert.equal(discharged.body.data.admission.status, 'Discharged');
    assert.equal((await Bed.findById(bed2._id).lean()).status, 'Available');

    // Patient ownership check
    const pat1List = await patient1.get('/api/v1/admissions');
    assert.equal(pat1List.status, 200);

    // Non-PHI AuditLog check
    const admAudits = await AuditLog.find({ domain: AUDIT_DOMAINS.ADMISSION }).lean();
    assert.ok(admAudits.length >= 6);
    const serialized = JSON.stringify(admAudits);
    assert.equal(serialized.includes('Sensitive Clinical Diagnosis'), false);
    assert.equal(serialized.includes('Sensitive Discharge Summary'), false);
  });

  it('3. enforces Ward Creation validation (name, bed_charge service, inactive/invalid service, duplicate code, RBAC) and persistence', async () => {
    await createSeededUser({
      fullName: 'Super Admin',
      email: 'admin@adm.test',
      role: ROLES.SUPER_ADMIN,
    });
    await createSeededUser({
      fullName: 'Nurse',
      email: 'nurse@adm.test',
      role: ROLES.NURSE,
    });

    const admin = await loginAgent('admin@adm.test');
    const nurse = await loginAgent('nurse@adm.test');

    const activeBedSvc = await ServiceCatalog.create({
      code: 'BED-ICU-TEST',
      name: 'ICU Daily Bed Charge',
      category: 'bed_charge',
      unitPrice: { amountMinor: 50000, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: true,
    });
    const inactiveBedSvc = await ServiceCatalog.create({
      code: 'BED-OLD-TEST',
      name: 'Inactive Bed Charge',
      category: 'bed_charge',
      unitPrice: { amountMinor: 10000, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: false,
    });
    const labSvc = await ServiceCatalog.create({
      code: 'LAB-NON-BED',
      name: 'CBC Panel',
      category: 'laboratory',
      unitPrice: { amountMinor: 2500, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: true,
    });

    // Unauthorized role rejected (403)
    const unauthCreate = await nurse.post('/api/v1/wards').send({
      code: 'WARD-NUR-1',
      name: 'Nurse Blocked Ward',
      wardType: 'ICU',
      dailyRateServiceId: String(activeBedSvc._id),
    });
    assert.equal(unauthCreate.status, 403);

    // Missing / whitespace-only Ward Name rejected (400)
    assert.equal(
      (
        await admin.post('/api/v1/wards').send({
          code: 'WARD-NO-NAME',
          name: '',
          wardType: 'ICU',
          dailyRateServiceId: String(activeBedSvc._id),
        })
      ).status,
      400
    );
    assert.equal(
      (
        await admin.post('/api/v1/wards').send({
          code: 'WARD-WS-NAME',
          name: '   ',
          wardType: 'ICU',
          dailyRateServiceId: String(activeBedSvc._id),
        })
      ).status,
      400
    );

    // Missing / invalid / non-bed_charge / inactive service rejected
    assert.equal(
      (
        await admin.post('/api/v1/wards').send({
          code: 'WARD-NO-SVC',
          name: 'General WARD B',
          wardType: 'ICU',
        })
      ).status,
      400
    );
    assert.equal(
      (
        await admin.post('/api/v1/wards').send({
          code: 'WARD-BAD-SVC',
          name: 'General WARD B',
          wardType: 'ICU',
          dailyRateServiceId: 'not-an-object-id',
        })
      ).status,
      400
    );
    assert.equal(
      (
        await admin.post('/api/v1/wards').send({
          code: 'WARD-LAB-SVC',
          name: 'General WARD B',
          wardType: 'ICU',
          dailyRateServiceId: String(labSvc._id),
        })
      ).status,
      400
    );
    assert.equal(
      (
        await admin.post('/api/v1/wards').send({
          code: 'WARD-INACT-SVC',
          name: 'General WARD B',
          wardType: 'ICU',
          dailyRateServiceId: String(inactiveBedSvc._id),
        })
      ).status,
      409
    );

    // Valid Ward creation succeeds & persists
    const validRes = await admin.post('/api/v1/wards').send({
      code: 'ward-gen-2',
      name: 'General WARD B',
      wardType: 'ICU',
      floor: '1st Floor',
      dailyRateServiceId: String(activeBedSvc._id),
    });
    assert.equal(validRes.status, 201);
    assert.equal(validRes.body.data.ward.code, 'WARD-GEN-2');
    assert.equal(validRes.body.data.ward.name, 'General WARD B');
    assert.equal(validRes.body.data.ward.dailyRateService.id, String(activeBedSvc._id));

    // Duplicate Ward Code rejected (409)
    const dupRes = await admin.post('/api/v1/wards').send({
      code: 'WARD-GEN-2',
      name: 'Another Ward Name',
      wardType: 'ICU',
      dailyRateServiceId: String(activeBedSvc._id),
    });
    assert.equal(dupRes.status, 409);

    // Ward list refresh includes newly created Ward
    const listRes = await admin.get('/api/v1/wards/beds');
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.data.wards.some((w) => w.code === 'WARD-GEN-2' && w.name === 'General WARD B'));
  });
});
