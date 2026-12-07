import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-chars!!';
process.env.CLIENT_URL = 'http://localhost:5173';

import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Counter } from '../src/models/Counter.js';
import { Encounter } from '../src/models/Encounter.js';
import { LabOrder } from '../src/models/LabOrder.js';
import { Patient } from '../src/models/Patient.js';
import { Prescription } from '../src/models/Prescription.js';
import { ServiceCatalog } from '../src/models/ServiceCatalog.js';
import { StoredFile } from '../src/models/StoredFile.js';
import { User } from '../src/models/User.js';
import { Vitals } from '../src/models/Vitals.js';
import { seedDevServices } from '../src/seeds/seedServices.js';
import { resolveSafeStoragePath } from '../src/services/fileStorage.service.js';
import { ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;
let tempStorageDir;

const VALID_PDF_BUF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
const VALID_PNG_BUF = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_JPEG_BUF = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

async function createSeededUser({ fullName, email, password = 'Password123', role, permissions }) {
  const passwordHash = await bcrypt.hash(password, 6);
  return User.create({
    fullName,
    email,
    passwordHash,
    role,
    isActive: true,
    tokenVersion: 0,
    ...(permissions ? { permissions } : {}),
  });
}

async function loginAs(email, password = 'Password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

describe('Sprint 8 (Stage 03 Backend QA): Laboratory Management (Module 8)', () => {
  before(async () => {
    tempStorageDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hms-lab-qa-'));
    process.env.FILE_STORAGE_DIR = tempStorageDir;
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  beforeEach(async () => {
    await Promise.all([
      LabOrder.deleteMany({}),
      StoredFile.deleteMany({}),
      ServiceCatalog.deleteMany({}),
      Prescription.deleteMany({}),
      Vitals.deleteMany({}),
      Encounter.deleteMany({}),
      Counter.deleteMany({}),
      Patient.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
    if (tempStorageDir) {
      await fs.rm(tempStorageDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  async function seedContext() {
    const admin = await createSeededUser({ fullName: 'Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    await createSeededUser({ fullName: 'Recep', email: 'receptionist@medicare.local', role: ROLES.RECEPTIONIST });
    await createSeededUser({ fullName: 'Acc', email: 'accountant@medicare.local', role: ROLES.ACCOUNTANT });
    const doc1 = await createSeededUser({ fullName: 'Dr. One', email: 'doc1@medicare.local', role: ROLES.DOCTOR });
    const doc2 = await createSeededUser({ fullName: 'Dr. Two', email: 'doc2@medicare.local', role: ROLES.DOCTOR });
    const nurseBasic = await createSeededUser({ fullName: 'Nurse Basic', email: 'nurse1@medicare.local', role: ROLES.NURSE });
    const nursePub = await createSeededUser({
      fullName: 'Nurse Publisher',
      email: 'nursepub@medicare.local',
      role: ROLES.NURSE,
      permissions: { canPublishLabResults: true },
    });
    const pat1User = await createSeededUser({ fullName: 'Pat One', email: 'pat1@medicare.local', role: ROLES.PATIENT });
    const pat2User = await createSeededUser({ fullName: 'Pat Two', email: 'pat2@medicare.local', role: ROLES.PATIENT });

    const pat1 = await Patient.create({
      mrn: 'MRN-2026-0101',
      userId: pat1User._id,
      firstName: 'Pat',
      lastName: 'One',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'male',
      phone: '+8801700000101',
      assignedClinicianIds: [doc1._id, nurseBasic._id, nursePub._id],
      registeredBy: admin._id,
      isActive: true,
    });

    const pat2 = await Patient.create({
      mrn: 'MRN-2026-0199',
      userId: pat2User._id,
      firstName: 'Pat',
      lastName: 'Two',
      dateOfBirth: new Date('1992-01-01'),
      gender: 'female',
      phone: '+8801700000199',
      assignedClinicianIds: [doc2._id],
      registeredBy: admin._id,
      isActive: true,
    });

    const enc1 = await Encounter.create({
      encounterNo: 'ENC-2026-0001',
      patientId: pat1._id,
      doctorId: doc1._id,
      encounterType: 'outpatient',
      chiefComplaint: 'Fatigue',
      clinicalNotes: 'Check CBC',
      status: 'Finalized',
      finalizedAt: new Date(),
      finalizedBy: doc1._id,
    });

    const cbcService = await ServiceCatalog.create({
      code: 'LAB-CBC',
      name: 'Complete Blood Count (CBC)',
      category: 'laboratory',
      unitPrice: { amountMinor: 2500, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: true,
    });

    const inactiveLabService = await ServiceCatalog.create({
      code: 'LAB-OLD',
      name: 'Deprecated Panel',
      category: 'laboratory',
      unitPrice: { amountMinor: 1000, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: false,
    });

    const consultService = await ServiceCatalog.create({
      code: 'CONS-GEN',
      name: 'General Consultation',
      category: 'consultation',
      unitPrice: { amountMinor: 5000, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: true,
    });

    return {
      admin,
      doc1,
      doc2,
      nurseBasic,
      nursePub,
      pat1User,
      pat2User,
      pat1,
      pat2,
      enc1,
      cbcService,
      inactiveLabService,
      consultService,
    };
  }

  it('Part 2 & 3. enforces TD-01 canPublishLabResults lifecycle/RBAC and ServiceCatalog validation & seeding', async () => {
    const ctx = await seedContext();
    const adminAgent = await loginAs('admin@medicare.local');
    const docAgent = await loginAs('doc1@medicare.local');
    const nurseAgent = await loginAs('nurse1@medicare.local');
    const patAgent = await loginAs('pat1@medicare.local');
    const accAgent = await loginAs('accountant@medicare.local');

    // TD-01 defaults false
    assert.equal(Boolean(ctx.nurseBasic.permissions?.canPublishLabResults), false);

    // Nurse cannot grant permission to themselves
    assert.equal(
      (await nurseAgent.patch(`/api/v1/users/${ctx.nurseBasic._id}/permissions`).send({ canPublishLabResults: true })).status,
      403
    );

    // Super Admin grants & revokes permission for Nurse
    const grantRes = await adminAgent
      .patch(`/api/v1/users/${ctx.nurseBasic._id}/permissions`)
      .send({ canPublishLabResults: true });
    assert.equal(grantRes.status, 200);
    assert.equal(grantRes.body.data.user.permissions.canPublishLabResults, true);
    assert.equal(grantRes.body.data.user.passwordHash, undefined);

    // Non-Nurse target rejected (400)
    assert.equal(
      (await adminAgent.patch(`/api/v1/users/${ctx.doc1._id}/permissions`).send({ canPublishLabResults: true })).status,
      400
    );

    // Role change away from Nurse resets canPublishLabResults to false
    const roleChangeRes = await adminAgent
      .patch(`/api/v1/users/${ctx.nurseBasic._id}/role`)
      .send({ role: ROLES.RECEPTIONIST });
    assert.equal(roleChangeRes.status, 200);
    assert.equal(roleChangeRes.body.data.user.permissions.canPublishLabResults, false);

    // AuditLog recorded USER_PERMISSION_CHANGED
    const permLogs = await AuditLog.find({ action: 'USER_PERMISSION_CHANGED', resourceId: ctx.nurseBasic._id }).lean();
    assert.equal(permLogs.length, 1);
    assert.equal(permLogs[0].metadata.newValue, true);

    // ServiceCatalog: Accountant can create; duplicate/invalid category/float/tax rejected; Patient denied
    const createSvc = await accAgent.post('/api/v1/services').send({
      code: 'LAB-TSH',
      name: 'Thyroid Stimulating Hormone',
      category: 'laboratory',
      unitPrice: { amountMinor: 3200, currencyCode: 'USD' },
      taxRatePercent: 5,
    });
    assert.equal(createSvc.status, 201);
    assert.equal(
      (await accAgent.post('/api/v1/services').send({
        code: 'LAB-TSH',
        name: 'Dup',
        category: 'laboratory',
        unitPrice: { amountMinor: 100, currencyCode: 'USD' },
      })).status,
      409
    );
    assert.equal(
      (await accAgent.post('/api/v1/services').send({
        code: 'LAB-BAD',
        name: 'Float Price',
        category: 'laboratory',
        unitPrice: { amountMinor: 12.5, currencyCode: 'USD' },
      })).status,
      400
    );
    assert.equal(
      (await accAgent.post('/api/v1/services').send({
        code: 'LAB-TAX',
        name: 'Bad Tax',
        category: 'laboratory',
        unitPrice: { amountMinor: 100, currencyCode: 'USD' },
        taxRatePercent: 120,
      })).status,
      400
    );
    assert.equal(
      (await accAgent.post('/api/v1/services').send({
        code: 'LAB-CAT',
        name: 'Bad Cat',
        category: 'invalid_cat',
        unitPrice: { amountMinor: 100, currencyCode: 'USD' },
      })).status,
      400
    );
    assert.equal((await docAgent.post('/api/v1/services').send({ code: 'X', name: 'X', category: 'laboratory', unitPrice: { amountMinor: 100 } })).status, 403);
    assert.equal((await patAgent.get('/api/v1/services')).status, 403);
    assert.equal((await docAgent.get('/api/v1/services?category=laboratory&isActive=true')).status, 200);

    // Inactive or non-lab service rejected for LabOrder
    assert.equal(
      (await docAgent.post('/api/v1/labs').send({ patientId: String(ctx.pat1._id), serviceId: String(ctx.inactiveLabService._id) })).status,
      400
    );
    assert.equal(
      (await docAgent.post('/api/v1/labs').send({ patientId: String(ctx.pat1._id), serviceId: String(ctx.consultService._id) })).status,
      400
    );

    // Idempotent seedServices
    const s1 = await seedDevServices({ skipConnection: true });
    const s2 = await seedDevServices({ skipConnection: true });
    assert.ok(s1.insertedCount >= 3);
    assert.equal(s2.insertedCount, 0);
  });

  it('Part 4 & 5. enforces LabOrder workflow, status transitions, Nurse canPublishLabResults gate, 409 lock, and non-PHI audits', async () => {
    const ctx = await seedContext();
    const doc1Agent = await loginAs('doc1@medicare.local');
    const doc2Agent = await loginAs('doc2@medicare.local');
    const nurseBasicAgent = await loginAs('nurse1@medicare.local');
    const nursePubAgent = await loginAs('nursepub@medicare.local');
    const pat1Agent = await loginAs('pat1@medicare.local');
    const pat2Agent = await loginAs('pat2@medicare.local');
    const adminAgent = await loginAs('admin@medicare.local');
    const recAgent = await loginAs('receptionist@medicare.local');
    const accAgent = await loginAs('accountant@medicare.local');

    // Doctor creates LabOrder
    const orderRes = await doc1Agent.post('/api/v1/labs').send({
      patientId: String(ctx.pat1._id),
      encounterId: String(ctx.enc1._id),
      serviceId: String(ctx.cbcService._id),
      priority: 'Urgent',
      clinicalIndication: 'Secret fatigue indication',
    });
    assert.equal(orderRes.status, 201);
    const lab = orderRes.body.data.labOrder;
    assert.match(lab.orderNo, /^LAB-\d{4}-0001$/);
    assert.equal(lab.testName, 'Complete Blood Count (CBC)');
    assert.equal(lab.status, 'Ordered');

    // Out-of-scope Doctor denied (403)
    assert.equal(
      (await doc2Agent.post('/api/v1/labs').send({
        patientId: String(ctx.pat1._id),
        serviceId: String(ctx.cbcService._id),
      })).status,
      403
    );

    // Restricted roles denied (403)
    for (const restricted of [adminAgent, recAgent, accAgent]) {
      assert.equal((await restricted.get('/api/v1/labs')).status, 403);
      assert.equal((await restricted.get(`/api/v1/labs/${lab.id}`)).status, 403);
      assert.equal((await restricted.post('/api/v1/labs').send({ patientId: String(ctx.pat1._id), serviceId: String(ctx.cbcService._id) })).status, 403);
    }

    // Doctor cannot collect sample; NurseBasic transitions Ordered -> Sample_Collected
    assert.equal((await doc1Agent.patch(`/api/v1/labs/${lab.id}/status`).send({ status: 'Sample_Collected' })).status, 403);
    const colRes = await nurseBasicAgent.patch(`/api/v1/labs/${lab.id}/status`).send({ status: 'Sample_Collected' });
    assert.equal(colRes.status, 200);
    assert.equal(colRes.body.data.labOrder.status, 'Sample_Collected');
    assert.equal(colRes.body.data.labOrder.sampleCollectedBy, String(ctx.nurseBasic._id));

    // NurseBasic transitions Sample_Collected -> In_Progress
    const progRes = await nurseBasicAgent.patch(`/api/v1/labs/${lab.id}/status`).send({ status: 'In_Progress' });
    assert.equal(progRes.status, 200);
    assert.equal(progRes.body.data.labOrder.status, 'In_Progress');

    // Unpublished order hidden from Patient
    const patUnpubList = await pat1Agent.get('/api/v1/labs');
    assert.equal(patUnpubList.status, 200);
    assert.equal(patUnpubList.body.data.labOrders.length, 0);
    assert.equal((await pat1Agent.get(`/api/v1/labs/${lab.id}`)).status, 403);

    // Nurse without canPublishLabResults cannot save/publish results (403)
    assert.equal(
      (await nurseBasicAgent.patch(`/api/v1/labs/${lab.id}/results`).send({
        results: [{ parameter: 'Hemoglobin', value: '13.5', unit: 'g/dL', flag: 'Normal' }],
        publish: true,
      })).status,
      403
    );

    // Cannot publish without any result or attachment (400)
    assert.equal(
      (await nursePubAgent.patch(`/api/v1/labs/${lab.id}/results`).send({ publish: true })).status,
      400
    );

    // Authorized Nurse saves draft results, then Doctor publishes
    const saveRes = await nursePubAgent.patch(`/api/v1/labs/${lab.id}/results`).send({
      results: [{ parameter: 'Hemoglobin', value: '13.5', unit: 'g/dL', referenceRange: '13-17', flag: 'Normal' }],
      interpretation: 'Secret normal hemoglobin interpretation',
      publish: false,
    });
    assert.equal(saveRes.status, 200);

    const pubRes = await doc1Agent.patch(`/api/v1/labs/${lab.id}/results`).send({ publish: true });
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.body.data.labOrder.status, 'Published');
    assert.ok(pubRes.body.data.labOrder.publishedAt);

    // Published order is immutable (409 on results, status, cancel)
    assert.equal((await doc1Agent.patch(`/api/v1/labs/${lab.id}/results`).send({ interpretation: 'Edit' })).status, 409);
    assert.equal((await doc1Agent.patch(`/api/v1/labs/${lab.id}/status`).send({ status: 'Cancelled' })).status, 409);

    // Patient 1 sees own Published; Patient 2 denied
    const pat1List = await pat1Agent.get('/api/v1/labs');
    assert.equal(pat1List.body.data.labOrders.length, 1);
    assert.equal((await pat1Agent.get(`/api/v1/labs/${lab.id}`)).status, 200);
    assert.equal((await pat2Agent.get(`/api/v1/labs/${lab.id}`)).status, 403);

    // Doctor can cancel a second order before Published
    const lab2 = (
      await doc1Agent.post('/api/v1/labs').send({
        patientId: String(ctx.pat1._id),
        serviceId: String(ctx.cbcService._id),
      })
    ).body.data.labOrder;
    const cancelRes = await doc1Agent.patch(`/api/v1/labs/${lab2.id}/status`).send({ status: 'Cancelled' });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.labOrder.status, 'Cancelled');

    // Audit logs exclude PHI
    const labLogs = await AuditLog.find({
      action: { $in: ['LAB_ORDER_CREATED', 'LAB_STATUS_UPDATED', 'LAB_RESULT_SAVED', 'LAB_RESULT_PUBLISHED'] },
    }).lean();
    assert.ok(labLogs.length >= 4);
    const metaDump = JSON.stringify(labLogs.map((l) => l.metadata));
    assert.ok(!metaDump.includes('Secret fatigue indication'));
    assert.ok(!metaDump.includes('Secret normal hemoglobin interpretation'));
    assert.ok(!metaDump.includes('13.5'));
  });

  it('Part 6, 7 & 8. enforces secure file uploads/downloads, orphan cleanup, RBAC proxy, and TD-03 EMR integration', async () => {
    const ctx = await seedContext();
    const doc1Agent = await loginAs('doc1@medicare.local');
    const doc2Agent = await loginAs('doc2@medicare.local');
    const nurseBasicAgent = await loginAs('nurse1@medicare.local');
    const nursePubAgent = await loginAs('nursepub@medicare.local');
    const pat1Agent = await loginAs('pat1@medicare.local');
    const pat2Agent = await loginAs('pat2@medicare.local');
    const adminAgent = await loginAs('admin@medicare.local');

    const lab = (
      await doc1Agent.post('/api/v1/labs').send({
        patientId: String(ctx.pat1._id),
        serviceId: String(ctx.cbcService._id),
      })
    ).body.data.labOrder;

    // Reject empty, spoofed MIME, invalid magic bytes, > 5 MB, and unauthorized nurse
    assert.equal(
      (await doc1Agent.post(`/api/v1/labs/${lab.id}/attachments`).attach('file', Buffer.alloc(0), 'empty.pdf')).status,
      400
    );
    assert.equal(
      (await doc1Agent.post(`/api/v1/labs/${lab.id}/attachments`).attach('file', Buffer.from('not-a-pdf'), { filename: 'fake.pdf', contentType: 'application/pdf' })).status,
      400
    );
    assert.equal(
      (await doc1Agent.post(`/api/v1/labs/${lab.id}/attachments`).attach('file', VALID_PNG_BUF, { filename: 'spoof.pdf', contentType: 'application/pdf' })).status,
      400
    );
    assert.equal(
      (await doc1Agent.post(`/api/v1/labs/${lab.id}/attachments`).attach('file', Buffer.alloc(5 * 1024 * 1024 + 10, 0x25), { filename: 'huge.pdf', contentType: 'application/pdf' })).status,
      400
    );
    assert.equal(
      (await nurseBasicAgent.post(`/api/v1/labs/${lab.id}/attachments`).attach('file', VALID_PDF_BUF, { filename: 'report.pdf', contentType: 'application/pdf' })).status,
      403
    );

    // Valid PDF, PNG, and JPEG uploads succeed with UUID storageKey hidden from DTO
    const pdfUp = await doc1Agent
      .post(`/api/v1/labs/${lab.id}/attachments`)
      .attach('file', VALID_PDF_BUF, { filename: '../../evil/report.pdf', contentType: 'application/pdf' });
    assert.equal(pdfUp.status, 201);
    const pdfFile = pdfUp.body.data.file;
    assert.equal(pdfFile.storageKey, undefined);
    assert.equal(pdfFile.originalName, 'report.pdf');

    const pngUp = await nursePubAgent
      .post(`/api/v1/labs/${lab.id}/attachments`)
      .attach('file', VALID_PNG_BUF, { filename: 'scan.png', contentType: 'image/png' });
    assert.equal(pngUp.status, 201);

    const jpgUp = await doc1Agent
      .post(`/api/v1/labs/${lab.id}/attachments`)
      .attach('file', VALID_JPEG_BUF, { filename: 'slide.jpg', contentType: 'image/jpeg' });
    assert.equal(jpgUp.status, 201);

    // Unpublished attachment: Doctor & care-scope Nurse can download; Patient & out-of-scope/admin denied
    const docDl = await doc1Agent.get(`/api/v1/files/${pdfFile.id}`);
    assert.equal(docDl.status, 200);
    assert.match(docDl.headers['content-disposition'], /^attachment;/);
    assert.equal(docDl.headers['x-content-type-options'], 'nosniff');

    assert.equal((await nurseBasicAgent.get(`/api/v1/files/${pdfFile.id}`)).status, 200);
    assert.equal((await pat1Agent.get(`/api/v1/files/${pdfFile.id}`)).status, 403);
    assert.equal((await doc2Agent.get(`/api/v1/files/${pdfFile.id}`)).status, 403);
    assert.equal((await adminAgent.get(`/api/v1/files/${pdfFile.id}`)).status, 403);

    // Publish lab -> Patient 1 can now download; Patient 2 still denied
    assert.equal((await doc1Agent.patch(`/api/v1/labs/${lab.id}/results`).send({ publish: true })).status, 200);
    assert.equal((await pat1Agent.get(`/api/v1/files/${pdfFile.id}`)).status, 200);
    assert.equal((await pat2Agent.get(`/api/v1/files/${pdfFile.id}`)).status, 403);

    // TD-03 EMR verification (vitals + encounters + prescriptions + labOrders)
    const unpubLab = (
      await doc1Agent.post('/api/v1/labs').send({
        patientId: String(ctx.pat1._id),
        serviceId: String(ctx.cbcService._id),
      })
    ).body.data.labOrder;

    const docEmr = await doc1Agent.get(`/api/v1/patients/${ctx.pat1._id}/emr`);
    assert.equal(docEmr.status, 200);
    assert.equal(docEmr.body.data.labOrders.length, 2);
    assert.ok(Array.isArray(docEmr.body.data.recentVitals));
    assert.ok(Array.isArray(docEmr.body.data.encounters));
    assert.ok(Array.isArray(docEmr.body.data.prescriptions));

    const patEmr = await pat1Agent.get(`/api/v1/patients/${ctx.pat1._id}/emr`);
    assert.equal(patEmr.status, 200);
    assert.deepEqual(
      patEmr.body.data.labOrders.map((o) => o.id),
      [lab.id]
    );
    assert.ok(!patEmr.body.data.labOrders.some((o) => o.id === unpubLab.id));

    // Audit logs for FILE_UPLOADED & FILE_DOWNLOADED exist without physical paths
    const fileLogs = await AuditLog.find({ action: { $in: ['FILE_UPLOADED', 'FILE_DOWNLOADED'] } }).lean();
    assert.ok(fileLogs.length >= 2);
    assert.ok(!JSON.stringify(fileLogs).includes(tempStorageDir));
  });

  it('Supplementary QA. cleans up orphan files on DB failure, blocks unsupported types & path traversal, and leaves zero incomplete StoredFile records', async () => {
    const ctx = await seedContext();
    const doc1Agent = await loginAs('doc1@medicare.local');
    const doc2Agent = await loginAs('doc2@medicare.local');
    const pat1Agent = await loginAs('pat1@medicare.local');

    const lab = (
      await doc1Agent.post('/api/v1/labs').send({
        patientId: String(ctx.pat1._id),
        serviceId: String(ctx.cbcService._id),
      })
    ).body.data.labOrder;

    // 2 & 5. Unsupported file types rejected & zero StoredFile metadata created
    const txtRes = await doc1Agent
      .post(`/api/v1/labs/${lab.id}/attachments`)
      .attach('file', Buffer.from('plain text payload'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    assert.equal(txtRes.status, 400);
    assert.equal(await StoredFile.countDocuments({}), 0);

    // 3. Storage path traversal protection
    assert.throws(() => resolveSafeStoragePath('../../../etc/passwd'), /Invalid file storage key/);
    assert.throws(() => resolveSafeStoragePath('..\\..\\evil.pdf'), /Invalid file storage key/);

    // 1 & 5. Simulated DB failure after file write -> cleans up orphan file & zero StoredFile rows
    const filesBefore = await fs.readdir(tempStorageDir);
    const origCreate = StoredFile.create.bind(StoredFile);
    StoredFile.create = async () => {
      throw new Error('Simulated DB failure');
    };
    try {
      const failRes = await doc1Agent
        .post(`/api/v1/labs/${lab.id}/attachments`)
        .attach('file', VALID_PDF_BUF, { filename: 'db-fail.pdf', contentType: 'application/pdf' });
      assert.equal(failRes.status, 500);
    } finally {
      StoredFile.create = origCreate;
    }
    const filesAfter = await fs.readdir(tempStorageDir);
    assert.equal(filesAfter.length, filesBefore.length);
    assert.equal(await StoredFile.countDocuments({}), 0);

    // 4. Missing & unauthorized file IDs reveal no file existence or metadata
    const missingId = new mongoose.Types.ObjectId();
    const missingRes = await doc1Agent.get(`/api/v1/files/${missingId}`);
    assert.equal(missingRes.status, 404);
    assert.equal(missingRes.body.error.message, 'File not found');

    const validUp = await doc1Agent
      .post(`/api/v1/labs/${lab.id}/attachments`)
      .attach('file', VALID_PDF_BUF, { filename: 'secret-report.pdf', contentType: 'application/pdf' });
    assert.equal(validUp.status, 201);
    const fileId = validUp.body.data.file.id;

    const unauthDoc = await doc2Agent.get(`/api/v1/files/${fileId}`);
    assert.equal(unauthDoc.status, 403);
    assert.ok(!JSON.stringify(unauthDoc.body).includes('secret-report.pdf'));

    const unauthPat = await pat1Agent.get(`/api/v1/files/${fileId}`);
    assert.equal(unauthPat.status, 403);
    assert.ok(!JSON.stringify(unauthPat.body).includes('secret-report.pdf'));
  });
});
