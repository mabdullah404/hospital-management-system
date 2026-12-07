import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-chars!!';
process.env.CLIENT_URL = 'http://localhost:5173';

import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { Appointment } from '../src/models/Appointment.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Counter } from '../src/models/Counter.js';
import { Department } from '../src/models/Department.js';
import { Encounter } from '../src/models/Encounter.js';
import { Patient } from '../src/models/Patient.js';
import { Prescription } from '../src/models/Prescription.js';
import { User } from '../src/models/User.js';
import { Vitals } from '../src/models/Vitals.js';
import { ROLES } from '../src/utils/constants.js';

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

async function loginAs(email, password = 'Password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

const SAMPLE_MED = {
  name: 'Amlodipine',
  dosage: '5 mg',
  frequency: 'Once daily',
  duration: '14 days',
  route: 'Oral',
  instructions: 'Take after breakfast',
  quantityPrescribed: 14,
};

describe('Sprint 7 (Stage 03 Backend QA): Prescription Management (Module 7)', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  beforeEach(async () => {
    await Promise.all([
      Prescription.deleteMany({}),
      Vitals.deleteMany({}),
      Encounter.deleteMany({}),
      Appointment.deleteMany({}),
      Counter.deleteMany({}),
      Patient.deleteMany({}),
      Department.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  async function seedClinicalContext() {
    const admin = await createSeededUser({ fullName: 'Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    await createSeededUser({ fullName: 'Recep', email: 'receptionist@medicare.local', role: ROLES.RECEPTIONIST });
    await createSeededUser({ fullName: 'Acc', email: 'accountant@medicare.local', role: ROLES.ACCOUNTANT });
    const doc1 = await createSeededUser({ fullName: 'Dr. One', email: 'doc1@medicare.local', role: ROLES.DOCTOR });
    const doc2 = await createSeededUser({ fullName: 'Dr. Two', email: 'doc2@medicare.local', role: ROLES.DOCTOR });
    const nurse = await createSeededUser({ fullName: 'Nurse One', email: 'nurse@medicare.local', role: ROLES.NURSE });
    const pat1User = await createSeededUser({ fullName: 'Pat One', email: 'pat1@medicare.local', role: ROLES.PATIENT });
    const pat2User = await createSeededUser({ fullName: 'Pat Two', email: 'pat2@medicare.local', role: ROLES.PATIENT });

    const dept = await Department.create({ code: 'CARD', name: 'Cardiology', isActive: true });

    const pat1 = await Patient.create({
      mrn: 'MRN-2026-0101',
      userId: pat1User._id,
      firstName: 'Pat',
      lastName: 'One',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'male',
      phone: '+8801700000101',
      assignedClinicianIds: [doc1._id, doc2._id, nurse._id],
      registeredBy: admin._id,
      isActive: true,
    });

    const patOutOfScope = await Patient.create({
      mrn: 'MRN-2026-0199',
      userId: pat2User._id,
      firstName: 'Other',
      lastName: 'Patient',
      dateOfBirth: new Date('1991-01-01'),
      gender: 'female',
      phone: '+8801700000199',
      assignedClinicianIds: [doc2._id],
      registeredBy: admin._id,
      isActive: true,
    });

    const patInactive = await Patient.create({
      mrn: 'MRN-2026-0188',
      firstName: 'Inactive',
      lastName: 'Patient',
      dateOfBirth: new Date('1988-01-01'),
      gender: 'male',
      phone: '+8801700000188',
      assignedClinicianIds: [doc1._id],
      registeredBy: admin._id,
      isActive: false,
    });

    const encDoc1Draft = await Encounter.create({
      encounterNo: 'ENC-2026-0001',
      patientId: pat1._id,
      doctorId: doc1._id,
      encounterType: 'outpatient',
      chiefComplaint: 'Headache',
      clinicalNotes: 'Mild tension headache',
      status: 'Draft',
    });

    const encDoc1Final = await Encounter.create({
      encounterNo: 'ENC-2026-0002',
      patientId: pat1._id,
      doctorId: doc1._id,
      encounterType: 'outpatient',
      chiefComplaint: 'BP follow-up',
      clinicalNotes: 'Stable hypertension',
      diagnosis: 'Essential hypertension',
      status: 'Finalized',
      finalizedAt: new Date(),
      finalizedBy: doc1._id,
    });

    const encDoc2Draft = await Encounter.create({
      encounterNo: 'ENC-2026-0003',
      patientId: pat1._id,
      doctorId: doc2._id,
      encounterType: 'outpatient',
      chiefComplaint: 'Other draft',
      clinicalNotes: 'Draft by doc2',
      status: 'Draft',
    });

    const encOutOfScope = await Encounter.create({
      encounterNo: 'ENC-2026-0004',
      patientId: patOutOfScope._id,
      doctorId: doc2._id,
      encounterType: 'outpatient',
      chiefComplaint: 'Out of scope',
      clinicalNotes: 'Belongs to doc2 patient',
      status: 'Finalized',
      finalizedAt: new Date(),
      finalizedBy: doc2._id,
    });

    const encInactivePat = await Encounter.create({
      encounterNo: 'ENC-2026-0005',
      patientId: patInactive._id,
      doctorId: doc1._id,
      encounterType: 'outpatient',
      chiefComplaint: 'Inactive patient visit',
      clinicalNotes: 'Historical',
      status: 'Finalized',
      finalizedAt: new Date(),
      finalizedBy: doc1._id,
    });

    return {
      admin,
      doc1,
      doc2,
      nurse,
      pat1User,
      pat2User,
      dept,
      pat1,
      patOutOfScope,
      patInactive,
      encDoc1Draft,
      encDoc1Final,
      encDoc2Draft,
      encOutOfScope,
      encInactivePat,
    };
  }

  it('A & B. enforces prescription creation rules, RX-YYYY-NNNN numbering, Draft/Finalized encounters, TD-02 scope, and strict Zod validation', async () => {
    const ctx = await seedClinicalContext();
    const doc1Agent = await loginAs('doc1@medicare.local');

    // 1. Create Draft prescription against Draft Encounter
    const rx1Res = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Draft._id),
      medications: [SAMPLE_MED],
      notes: 'Monitor blood pressure daily.',
    });
    assert.equal(rx1Res.status, 201);
    const rx1 = rx1Res.body.data.prescription;
    assert.match(rx1.prescriptionNo, /^RX-\d{4}-0001$/);
    assert.equal(rx1.status, 'Draft');
    assert.equal(rx1.finalizedAt, null);
    assert.equal(rx1.doctorId, String(ctx.doc1._id));
    assert.equal(rx1.patientId, String(ctx.pat1._id));

    // 2. Create Finalized prescription (finalize: true) against Finalized Encounter
    const rx2Res = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: [SAMPLE_MED],
      finalize: true,
    });
    assert.equal(rx2Res.status, 201);
    const rx2 = rx2Res.body.data.prescription;
    assert.match(rx2.prescriptionNo, /^RX-\d{4}-0002$/);
    assert.equal(rx2.status, 'Finalized');
    assert.ok(rx2.finalizedAt);
    assert.notEqual(rx1.prescriptionNo, rx2.prescriptionNo);

    // 3. Reject creating prescription outside TD-02 care scope
    const outScopeRes = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encOutOfScope._id),
      medications: [SAMPLE_MED],
    });
    assert.equal(outScopeRes.status, 403);

    // 4. Reject prescribing against another doctor's Draft encounter
    const otherDraftEncRes = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc2Draft._id),
      medications: [SAMPLE_MED],
    });
    assert.equal(otherDraftEncRes.status, 403);

    // 5. Reject nonexistent encounter (404) & inactive patient (400)
    const missingEncRes = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(new mongoose.Types.ObjectId()),
      medications: [SAMPLE_MED],
    });
    assert.equal(missingEncRes.status, 404);

    const inactivePatRes = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encInactivePat._id),
      medications: [SAMPLE_MED],
    });
    assert.equal(inactivePatRes.status, 400);

    // 6. Strict Zod validation checks
    const emptyMeds = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: [],
    });
    assert.equal(emptyMeds.status, 400);

    const tooManyMeds = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: Array.from({ length: 21 }, (_, idx) => ({
        ...SAMPLE_MED,
        name: `Med-${idx}`,
      })),
    });
    assert.equal(tooManyMeds.status, 400);

    const missingMedField = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: [{ name: 'Aspirin', dosage: '75mg' }],
    });
    assert.equal(missingMedField.status, 400);

    const longInstructions = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: [{ ...SAMPLE_MED, instructions: 'x'.repeat(501) }],
    });
    assert.equal(longInstructions.status, 400);

    const longNotes = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: [SAMPLE_MED],
      notes: 'n'.repeat(1001),
    });
    assert.equal(longNotes.status, 400);

    const badQty = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: [{ ...SAMPLE_MED, quantityPrescribed: 0 }],
    });
    assert.equal(badQty.status, 400);

    // Reject client-controlled & unknown fields
    for (const badPayload of [
      { encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED], prescriptionNo: 'RX-9999-9999' },
      { encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED], doctorId: String(ctx.doc2._id) },
      { encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED], patientId: String(ctx.pat1._id) },
      { encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED], status: 'Finalized' },
      { encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED], dispenseStatus: 'Dispensed' },
      { encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED], finalizedAt: new Date().toISOString() },
      { encounterId: String(ctx.encDoc1Final._id), medications: [{ ...SAMPLE_MED, quantityDispensed: 5 }] },
      { encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED], extraField: 'nope' },
    ]) {
      const r = await doc1Agent.post('/api/v1/prescriptions').send(badPayload);
      assert.equal(r.status, 400);
    }

    // Invalid IDs and query parameters
    assert.equal((await doc1Agent.get('/api/v1/prescriptions/not-an-id')).status, 400);
    assert.equal((await doc1Agent.get('/api/v1/prescriptions?status=Bogus')).status, 400);
    assert.equal((await doc1Agent.get('/api/v1/prescriptions?limit=999')).status, 400);
  });

  it('C. enforces Doctor RBAC, ownership, continuity-of-care reads, Draft edits, and 409 immutability on Finalized prescriptions', async () => {
    const ctx = await seedClinicalContext();
    const doc1Agent = await loginAs('doc1@medicare.local');
    const doc2Agent = await loginAs('doc2@medicare.local');

    const d1DraftRes = await doc1Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: [SAMPLE_MED],
    });
    const d1Draft = d1DraftRes.body.data.prescription;

    const d2DraftRes = await doc2Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: [{ ...SAMPLE_MED, name: 'Atorvastatin' }],
    });
    const d2Draft = d2DraftRes.body.data.prescription;

    const d2FinalRes = await doc2Agent.post('/api/v1/prescriptions').send({
      encounterId: String(ctx.encDoc1Final._id),
      medications: [{ ...SAMPLE_MED, name: 'Metformin' }],
      finalize: true,
    });
    const d2Final = d2FinalRes.body.data.prescription;

    // Doc1 lists care-scope Finalized + own Drafts (never Doc2's Draft)
    const doc1List = await doc1Agent.get(`/api/v1/prescriptions?patientId=${ctx.pat1._id}`);
    assert.equal(doc1List.status, 200);
    const listIds = doc1List.body.data.prescriptions.map((p) => p.id);
    assert.ok(listIds.includes(d1Draft.id));
    assert.ok(listIds.includes(d2Final.id));
    assert.ok(!listIds.includes(d2Draft.id));

    // Doc1 cannot view, update, or finalize Doc2's Draft
    assert.equal((await doc1Agent.get(`/api/v1/prescriptions/${d2Draft.id}`)).status, 403);
    assert.equal(
      (await doc1Agent.patch(`/api/v1/prescriptions/${d2Draft.id}`).send({ notes: 'Hijack' })).status,
      403
    );
    assert.equal((await doc1Agent.patch(`/api/v1/prescriptions/${d2Draft.id}/finalize`)).status, 403);

    // Doc1 updates own Draft, then finalizes it
    const updateRes = await doc1Agent.patch(`/api/v1/prescriptions/${d1Draft.id}`).send({
      notes: 'Updated guidance',
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.prescription.notes, 'Updated guidance');

    const finRes = await doc1Agent.patch(`/api/v1/prescriptions/${d1Draft.id}/finalize`);
    assert.equal(finRes.status, 200);
    assert.equal(finRes.body.data.prescription.status, 'Finalized');
    assert.ok(finRes.body.data.prescription.finalizedAt);

    // Finalized prescription cannot be updated or re-finalized (409 Conflict)
    assert.equal(
      (await doc1Agent.patch(`/api/v1/prescriptions/${d1Draft.id}`).send({ notes: 'Post-lock' })).status,
      409
    );
    assert.equal((await doc1Agent.patch(`/api/v1/prescriptions/${d1Draft.id}/finalize`)).status, 409);
  });

  it('D, E & F. enforces Nurse, Patient, and Restricted-Role RBAC across list, detail, and write endpoints', async () => {
    const ctx = await seedClinicalContext();
    const doc1Agent = await loginAs('doc1@medicare.local');
    const doc2Agent = await loginAs('doc2@medicare.local');
    const nurseAgent = await loginAs('nurse@medicare.local');
    const pat1Agent = await loginAs('pat1@medicare.local');
    const adminAgent = await loginAs('admin@medicare.local');
    const recAgent = await loginAs('receptionist@medicare.local');
    const accAgent = await loginAs('accountant@medicare.local');

    const draftRx = (
      await doc1Agent.post('/api/v1/prescriptions').send({
        encounterId: String(ctx.encDoc1Final._id),
        medications: [SAMPLE_MED],
      })
    ).body.data.prescription;

    const finalRx = (
      await doc1Agent.post('/api/v1/prescriptions').send({
        encounterId: String(ctx.encDoc1Final._id),
        medications: [{ ...SAMPLE_MED, name: 'Losartan' }],
        finalize: true,
      })
    ).body.data.prescription;

    const otherPatFinalRx = (
      await doc2Agent.post('/api/v1/prescriptions').send({
        encounterId: String(ctx.encOutOfScope._id),
        medications: [{ ...SAMPLE_MED, name: 'OtherPatMed' }],
        finalize: true,
      })
    ).body.data.prescription;

    // Nurse: sees care-scope Finalized only; never Drafts; cannot write
    const nurseList = await nurseAgent.get('/api/v1/prescriptions');
    assert.equal(nurseList.status, 200);
    assert.deepEqual(
      nurseList.body.data.prescriptions.map((p) => p.id),
      [finalRx.id]
    );
    const nurseDraftFilter = await nurseAgent.get('/api/v1/prescriptions?status=Draft');
    assert.equal(nurseDraftFilter.status, 200);
    assert.equal(nurseDraftFilter.body.data.prescriptions.length, 0);

    assert.equal((await nurseAgent.get(`/api/v1/prescriptions/${finalRx.id}`)).status, 200);
    assert.equal((await nurseAgent.get(`/api/v1/prescriptions/${draftRx.id}`)).status, 403);
    assert.equal((await nurseAgent.get(`/api/v1/prescriptions/${otherPatFinalRx.id}`)).status, 403);
    assert.equal(
      (await nurseAgent.post('/api/v1/prescriptions').send({ encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED] })).status,
      403
    );
    assert.equal((await nurseAgent.patch(`/api/v1/prescriptions/${draftRx.id}`).send({ notes: 'x' })).status, 403);
    assert.equal((await nurseAgent.patch(`/api/v1/prescriptions/${draftRx.id}/finalize`)).status, 403);

    // Patient: own Finalized only; never Drafts or other patients; cannot write
    const patList = await pat1Agent.get('/api/v1/prescriptions');
    assert.equal(patList.status, 200);
    assert.deepEqual(
      patList.body.data.prescriptions.map((p) => p.id),
      [finalRx.id]
    );
    assert.equal((await pat1Agent.get(`/api/v1/prescriptions?patientId=${ctx.patOutOfScope._id}`)).status, 403);
    assert.equal((await pat1Agent.get(`/api/v1/prescriptions/${finalRx.id}`)).status, 200);
    assert.equal((await pat1Agent.get(`/api/v1/prescriptions/${draftRx.id}`)).status, 403);
    assert.equal((await pat1Agent.get(`/api/v1/prescriptions/${otherPatFinalRx.id}`)).status, 403);
    assert.equal(
      (await pat1Agent.post('/api/v1/prescriptions').send({ encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED] })).status,
      403
    );
    assert.equal((await pat1Agent.patch(`/api/v1/prescriptions/${draftRx.id}`).send({ notes: 'x' })).status, 403);
    assert.equal((await pat1Agent.patch(`/api/v1/prescriptions/${draftRx.id}/finalize`)).status, 403);

    // Restricted roles: super_admin, receptionist, accountant -> 403 on all 5 endpoints
    for (const agent of [adminAgent, recAgent, accAgent]) {
      assert.equal((await agent.get('/api/v1/prescriptions')).status, 403);
      assert.equal(
        (await agent.post('/api/v1/prescriptions').send({ encounterId: String(ctx.encDoc1Final._id), medications: [SAMPLE_MED] })).status,
        403
      );
      assert.equal((await agent.get(`/api/v1/prescriptions/${finalRx.id}`)).status, 403);
      assert.equal((await agent.patch(`/api/v1/prescriptions/${draftRx.id}`).send({ notes: 'x' })).status, 403);
      assert.equal((await agent.patch(`/api/v1/prescriptions/${draftRx.id}/finalize`)).status, 403);
    }
  });

  it('G & H. integrates prescriptions[] into TD-03 EMR cleanly and records non-PHI AuditLogs', async () => {
    const ctx = await seedClinicalContext();
    const doc1Agent = await loginAs('doc1@medicare.local');
    const doc2Agent = await loginAs('doc2@medicare.local');
    const nurseAgent = await loginAs('nurse@medicare.local');
    const pat1Agent = await loginAs('pat1@medicare.local');
    const adminAgent = await loginAs('admin@medicare.local');

    await Vitals.create({
      patientId: ctx.pat1._id,
      systolicBp: 120,
      diastolicBp: 80,
      recordedBy: ctx.nurse._id,
    });

    const d1Draft = (
      await doc1Agent.post('/api/v1/prescriptions').send({
        encounterId: String(ctx.encDoc1Final._id),
        medications: [{ ...SAMPLE_MED, name: 'SecretDraftMed' }],
        notes: 'Secret clinical note',
      })
    ).body.data.prescription;

    await doc1Agent.patch(`/api/v1/prescriptions/${d1Draft.id}`).send({ notes: 'Updated secret note' });
    await doc1Agent.patch(`/api/v1/prescriptions/${d1Draft.id}/finalize`);

    const d2Draft = (
      await doc2Agent.post('/api/v1/prescriptions').send({
        encounterId: String(ctx.encDoc1Final._id),
        medications: [{ ...SAMPLE_MED, name: 'Doc2DraftMed' }],
      })
    ).body.data.prescription;

    const d1StillDraft = (
      await doc1Agent.post('/api/v1/prescriptions').send({
        encounterId: String(ctx.encDoc1Final._id),
        medications: [{ ...SAMPLE_MED, name: 'Doc1OpenDraftMed' }],
      })
    ).body.data.prescription;

    // Doctor EMR sees Finalized + own Draft (never Doc2's Draft) + recentVitals & encounters
    const docEmr = await doc1Agent.get(`/api/v1/patients/${ctx.pat1._id}/emr`);
    assert.equal(docEmr.status, 200);
    assert.equal(docEmr.body.data.recentVitals.length, 1);
    assert.ok(docEmr.body.data.encounters.length >= 1);
    const docRxIds = docEmr.body.data.prescriptions.map((p) => p.id);
    assert.deepEqual(docRxIds, [d1StillDraft.id, d1Draft.id]); // newest first
    assert.ok(!docRxIds.includes(d2Draft.id));

    // Nurse & Patient EMR see Finalized only
    const nurseEmr = await nurseAgent.get(`/api/v1/patients/${ctx.pat1._id}/emr`);
    assert.equal(nurseEmr.status, 200);
    assert.deepEqual(
      nurseEmr.body.data.prescriptions.map((p) => p.id),
      [d1Draft.id]
    );

    const patEmr = await pat1Agent.get(`/api/v1/patients/${ctx.pat1._id}/emr`);
    assert.equal(patEmr.status, 200);
    assert.deepEqual(
      patEmr.body.data.prescriptions.map((p) => p.id),
      [d1Draft.id]
    );

    // Cross-patient & restricted-role EMR remain denied
    assert.equal((await pat1Agent.get(`/api/v1/patients/${ctx.patOutOfScope._id}/emr`)).status, 403);
    assert.equal((await adminAgent.get(`/api/v1/patients/${ctx.pat1._id}/emr`)).status, 403);

    // AuditLog verification (non-PHI metadata only)
    await doc1Agent.get(`/api/v1/prescriptions/${d2Draft.id}`); // triggers AUTH_RBAC_DENIED
    const logs = await AuditLog.find({
      action: {
        $in: ['PRESCRIPTION_CREATED', 'PRESCRIPTION_UPDATED', 'PRESCRIPTION_FINALIZED', 'AUTH_RBAC_DENIED'],
      },
    }).lean();
    const actions = new Set(logs.map((l) => l.action));
    assert.ok(actions.has('PRESCRIPTION_CREATED'));
    assert.ok(actions.has('PRESCRIPTION_UPDATED'));
    assert.ok(actions.has('PRESCRIPTION_FINALIZED'));
    assert.ok(actions.has('AUTH_RBAC_DENIED'));

    const serializedMeta = JSON.stringify(logs.map((l) => l.metadata));
    assert.ok(!serializedMeta.includes('SecretDraftMed'));
    assert.ok(!serializedMeta.includes('5 mg'));
    assert.ok(!serializedMeta.includes('Once daily'));
    assert.ok(!serializedMeta.includes('Take after breakfast'));
    assert.ok(!serializedMeta.includes('Updated secret note'));
  });
});
