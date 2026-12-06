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
import { Counter, generateSequenceId } from '../src/models/Counter.js';
import { Patient } from '../src/models/Patient.js';
import { User } from '../src/models/User.js';
import { assertClinicalPatientAccess } from '../src/services/patient.service.js';
import { seedDevPatients } from '../src/seeds/seedPatients.js';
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

describe('Module 2: Patient Management Backend, MRN Counter, Portal Transactions & RBAC', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  beforeEach(async () => {
    await Promise.all([
      Patient.deleteMany({}),
      Counter.deleteMany({}),
      User.deleteMany({}),
      AuditLog.collection.deleteMany({}),
    ]);
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('validates Patient schema rules and generates sequential atomic MRNs via Counter', async () => {
    const receptionist = await createSeededUser({
      fullName: 'Rafi Reception',
      email: 'recep@medicare.local',
      role: ROLES.RECEPTIONIST,
    });

    const mrn1 = await generateSequenceId('MRN', { year: 2026 });
    const mrn2 = await generateSequenceId('MRN', { year: 2026 });
    assert.equal(mrn1, 'MRN-2026-0001');
    assert.equal(mrn2, 'MRN-2026-0002');

    // Reject future date of birth at Mongoose level
    await assert.rejects(
      Patient.create({
        mrn: mrn1,
        firstName: 'Future',
        lastName: 'Patient',
        dateOfBirth: new Date(Date.now() + 86_400_000),
        gender: 'male',
        phone: '+1-555-0100',
        registeredBy: receptionist._id,
      }),
      /Date of birth cannot be in the future/i
    );
  });

  it('allows receptionist to register patient without portal account and assigns sequential MRN', async () => {
    await createSeededUser({
      fullName: 'Rafi Reception',
      email: 'recep@medicare.local',
      role: ROLES.RECEPTIONIST,
    });
    const recepAgent = await loginAs('recep@medicare.local');

    const res = await recepAgent.post('/api/v1/patients').send({
      firstName: 'Omar',
      lastName: 'Khan',
      dateOfBirth: '1989-07-12',
      gender: 'male',
      bloodGroup: 'B+',
      phone: '+1-555-0123',
      email: 'omar.khan@synthetic.local',
      address: { line1: '45 Pine St', city: 'Springfield', state: 'IL', postalCode: '62702' },
      emergencyContact: { name: 'Zara Khan', relationship: 'Sister', phone: '+1-555-0124' },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.match(res.body.data.patient.mrn, /^MRN-\d{4}-0001$/);
    assert.equal(res.body.data.patient.userId, null);
    // Receptionist never receives clinical PHI fields
    assert.equal(res.body.data.patient.allergies, undefined);
    assert.equal(res.body.data.patient.chronicConditions, undefined);

    const audit = await AuditLog.findOne({ action: 'PATIENT_CREATED' });
    assert.ok(audit);
    assert.equal(audit.metadata.portalAccountCreated, false);
  });

  it('provisions linked Patient + User cleanly when createPortalAccount is true and avoids orphans on conflict/failure', async () => {
    await createSeededUser({
      fullName: 'Rafi Reception',
      email: 'recep@medicare.local',
      role: ROLES.RECEPTIONIST,
    });
    await createSeededUser({
      fullName: 'Existing User',
      email: 'taken@medicare.local',
      role: ROLES.DOCTOR,
    });

    const recepAgent = await loginAs('recep@medicare.local');

    // Duplicate portal email must return 409 and leave zero new patients or users
    const conflictRes = await recepAgent.post('/api/v1/patients').send({
      firstName: 'Nadia',
      lastName: 'Karim',
      dateOfBirth: '1993-03-10',
      gender: 'female',
      phone: '+1-555-0177',
      email: 'taken@medicare.local',
      createPortalAccount: true,
      portalPassword: 'Password123',
    });

    assert.equal(conflictRes.status, 409);
    assert.equal(await Patient.countDocuments({}), 0);
    assert.equal(await User.countDocuments({}), 2);

    // Valid portal provisioning succeeds and allows patient login
    const okRes = await recepAgent.post('/api/v1/patients').send({
      firstName: 'Nadia',
      lastName: 'Karim',
      dateOfBirth: '1993-03-10',
      gender: 'female',
      phone: '+1-555-0177',
      email: 'nadia.karim@synthetic.local',
      createPortalAccount: true,
      portalPassword: 'Password123',
    });

    assert.equal(okRes.status, 201);
    assert.ok(okRes.body.data.portalUserId);
    assert.equal(okRes.body.data.patient.userId, okRes.body.data.portalUserId);

    const createdUser = await User.findById(okRes.body.data.portalUserId);
    assert.equal(createdUser.role, ROLES.PATIENT);

    // Verify compensating rollback cleans up created User if Patient insert throws mid-flow
    const originalCounterUpdate = Counter.findOneAndUpdate;
    Counter.findOneAndUpdate = () => {
      throw new Error('Simulated DB error before patient save');
    };
    try {
      const rollbackRes = await recepAgent.post('/api/v1/patients').send({
        firstName: 'Rollback',
        lastName: 'Tester',
        dateOfBirth: '1990-01-01',
        gender: 'other',
        phone: '+1-555-0199',
        email: 'rollback.tester@synthetic.local',
        createPortalAccount: true,
        portalPassword: 'Password123',
      });
      assert.equal(rollbackRes.status, 500);
    } finally {
      Counter.findOneAndUpdate = originalCounterUpdate;
    }

    assert.equal(
      await User.findOne({ email: 'rollback.tester@synthetic.local' }),
      null,
      'Compensating rollback must remove orphaned User on Patient creation failure'
    );

    // Portal user can log in and view/update /api/v1/patients/me
    const patientAgent = await loginAs('nadia.karim@synthetic.local', 'Password123');
    const meRes = await patientAgent.get('/api/v1/patients/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.patient.firstName, 'Nadia');

    const selfUpdateRes = await patientAgent.patch('/api/v1/patients/me').send({
      phone: '+1-555-0999',
      emergencyContact: { name: 'Tariq Karim', relationship: 'Brother', phone: '+1-555-0888' },
    });
    assert.equal(selfUpdateRes.status, 200);
    assert.equal(selfUpdateRes.body.data.patient.phone, '+1-555-0999');

    // Patient cannot tamper with MRN or clinical allergies via /patients/me
    const tamperRes = await patientAgent.patch('/api/v1/patients/me').send({
      mrn: 'MRN-9999-9999',
    });
    assert.equal(tamperRes.status, 400);
  });

  it('enforces deny-by-default clinical access, role-masked projections, and patient IDOR protection', async () => {
    const receptionist = await createSeededUser({
      fullName: 'Rafi Reception',
      email: 'recep@medicare.local',
      role: ROLES.RECEPTIONIST,
    });
    const doctorAssigned = await createSeededUser({
      fullName: 'Dr. Ayesha',
      email: 'doctor@medicare.local',
      role: ROLES.DOCTOR,
    });
    const doctorOther = await createSeededUser({
      fullName: 'Dr. Stranger',
      email: 'otherdoc@medicare.local',
      role: ROLES.DOCTOR,
    });
    const nurseAssigned = await createSeededUser({
      fullName: 'Nurse Sarah',
      email: 'nurse@medicare.local',
      role: ROLES.NURSE,
    });
    await createSeededUser({
      fullName: 'Nadia Accountant',
      email: 'accountant@medicare.local',
      role: ROLES.ACCOUNTANT,
    });

    const recepAgent = await loginAs('recep@medicare.local');
    const docAgent = await loginAs('doctor@medicare.local');
    const otherDocAgent = await loginAs('otherdoc@medicare.local');
    const nurseAgent = await loginAs('nurse@medicare.local');
    const accountantAgent = await loginAs('accountant@medicare.local');

    // Create Patient A assigned to Dr. Ayesha & Nurse Sarah + portal account
    const createARes = await recepAgent.post('/api/v1/patients').send({
      firstName: 'Tariq',
      lastName: 'Hasan',
      dateOfBirth: '1991-05-14',
      gender: 'male',
      phone: '+1-555-0142',
      email: 'tariq@synthetic.local',
      createPortalAccount: true,
      portalPassword: 'Password123',
      assignedClinicianIds: [String(doctorAssigned._id), String(nurseAssigned._id)],
    });
    assert.equal(createARes.status, 201);
    const patientAId = createARes.body.data.patient.id;

    // Create Patient B unassigned (with portal account)
    const createBRes = await recepAgent.post('/api/v1/patients').send({
      firstName: 'Sara',
      lastName: 'Ali',
      dateOfBirth: '1988-02-01',
      gender: 'female',
      phone: '+1-555-0188',
      email: 'sara@synthetic.local',
      createPortalAccount: true,
      portalPassword: 'Password123',
    });
    assert.equal(createBRes.status, 201);
    const patientBId = createBRes.body.data.patient.id;

    // Unit-check assertClinicalPatientAccess deny-by-default helper
    const patientADoc = await Patient.findById(patientAId);
    const patientBDoc = await Patient.findById(patientBId);

    await assertClinicalPatientAccess(
      { id: String(doctorAssigned._id), role: ROLES.DOCTOR },
      patientADoc
    );
    await assert.rejects(
      assertClinicalPatientAccess(
        { id: String(doctorOther._id), role: ROLES.DOCTOR },
        patientADoc
      ),
      /assigned clinical care scope/i
    );
    await assert.rejects(
      assertClinicalPatientAccess(
        { id: String(receptionist._id), role: ROLES.RECEPTIONIST },
        patientADoc
      ),
      /Access denied/i
    );
    await assert.rejects(
      assertClinicalPatientAccess(
        { id: String(doctorAssigned._id), role: ROLES.DOCTOR },
        patientBDoc
      ),
      /assigned clinical care scope/i
    );

    // Unassigned doctor cannot view Patient A or see Patient A in list
    const otherDocList = await otherDocAgent.get('/api/v1/patients');
    assert.equal(otherDocList.status, 200);
    assert.equal(otherDocList.body.data.patients.length, 0);

    const otherDocGetA = await otherDocAgent.get(`/api/v1/patients/${patientAId}`);
    assert.equal(otherDocGetA.status, 403);

    // Assigned doctor & nurse can view Patient A and update clinical background
    const docClinicalPatch = await docAgent.patch(`/api/v1/patients/${patientAId}`).send({
      allergies: [{ substance: 'Sulfa', reaction: 'Hives', severity: 'moderate' }],
      chronicConditions: ['Mild Asthma'],
    });
    assert.equal(docClinicalPatch.status, 200);
    assert.equal(docClinicalPatch.body.data.patient.allergies[0].substance, 'Sulfa');

    // Doctor cannot modify demographic fields (403)
    const docDemoPatch = await docAgent.patch(`/api/v1/patients/${patientAId}`).send({
      phone: '+1-555-9999',
    });
    assert.equal(docDemoPatch.status, 403);

    // Assigned nurse can read & update clinical background
    const nurseGetA = await nurseAgent.get(`/api/v1/patients/${patientAId}`);
    assert.equal(nurseGetA.status, 200);
    assert.equal(nurseGetA.body.data.patient.allergies[0].substance, 'Sulfa');

    // Receptionist cannot read or modify allergies/chronicConditions
    const recepGetA = await recepAgent.get(`/api/v1/patients/${patientAId}`);
    assert.equal(recepGetA.status, 200);
    assert.equal(recepGetA.body.data.patient.allergies, undefined);
    assert.equal(recepGetA.body.data.patient.chronicConditions, undefined);

    const recepPhiPatch = await recepAgent.patch(`/api/v1/patients/${patientAId}`).send({
      allergies: [{ substance: 'Latex', severity: 'mild' }],
    });
    assert.equal(recepPhiPatch.status, 403);

    // Accountant receives billing contact fields only (no allergies, chronicConditions, bloodGroup, gender, DOB)
    const accList = await accountantAgent.get('/api/v1/patients');
    assert.equal(accList.status, 200);
    assert.equal(accList.body.data.patients[0].allergies, undefined);
    assert.equal(accList.body.data.patients[0].gender, undefined);
    assert.equal(accList.body.data.patients[0].dateOfBirth, undefined);
    assert.ok(accList.body.data.patients[0].mrn);

    // Patient role isolation: denied directory search, denied Patient B, allowed Patient A own record
    const patientAgentA = await loginAs('tariq@synthetic.local', 'Password123');
    const patientDir = await patientAgentA.get('/api/v1/patients');
    assert.equal(patientDir.status, 403);

    const patientCrossRead = await patientAgentA.get(`/api/v1/patients/${patientBId}`);
    assert.equal(patientCrossRead.status, 403);

    const patientOwnRead = await patientAgentA.get(`/api/v1/patients/${patientAId}`);
    assert.equal(patientOwnRead.status, 200);
    assert.equal(patientOwnRead.body.data.patient.allergies[0].substance, 'Sulfa');
  });

  it('supports search, gender, bloodGroup, and isActive filtering with pagination metadata', async () => {
    await createSeededUser({
      fullName: 'Rafi Reception',
      email: 'recep@medicare.local',
      role: ROLES.RECEPTIONIST,
    });
    const recepAgent = await loginAs('recep@medicare.local');

    await recepAgent.post('/api/v1/patients').send({
      firstName: 'Amina',
      lastName: 'Begum',
      dateOfBirth: '1980-04-20',
      gender: 'female',
      bloodGroup: 'A+',
      phone: '+1-555-1001',
    });
    await recepAgent.post('/api/v1/patients').send({
      firstName: 'Kamal',
      lastName: 'Hossain',
      dateOfBirth: '1975-09-12',
      gender: 'male',
      bloodGroup: 'O-',
      phone: '+1-555-2002',
    });

    const searchRes = await recepAgent.get('/api/v1/patients?search=Kamal&gender=male&bloodGroup=O-');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.patients.length, 1);
    assert.equal(searchRes.body.data.patients[0].lastName, 'Hossain');
    assert.equal(searchRes.body.meta.total, 1);
    assert.equal(searchRes.body.meta.activeCount, 2);
  });

  it('handles concurrent MRN generation, super_admin directory-only rules, 400/404 validation, and archive filter', async () => {
    // 5 concurrent first-time Counter increments yield 5 unique sequential MRNs
    const concurrentMrns = await Promise.all(
      Array.from({ length: 5 }, () => generateSequenceId('MRN', { year: 2026 }))
    );
    assert.equal(new Set(concurrentMrns).size, 5);

    await createSeededUser({
      fullName: 'Super Admin',
      email: 'admin@medicare.local',
      role: ROLES.SUPER_ADMIN,
    });
    await createSeededUser({
      fullName: 'Rafi Reception',
      email: 'recep@medicare.local',
      role: ROLES.RECEPTIONIST,
    });
    await createSeededUser({
      fullName: 'Unlinked Patient',
      email: 'unlinked@synthetic.local',
      role: ROLES.PATIENT,
    });

    const adminAgent = await loginAs('admin@medicare.local');
    const recepAgent = await loginAs('recep@medicare.local');
    const unlinkedPatientAgent = await loginAs('unlinked@synthetic.local');

    // Unlinked patient calling /patients/me gets clean 404
    const unlinkedMe = await unlinkedPatientAgent.get('/api/v1/patients/me');
    assert.equal(unlinkedMe.status, 404);

    // Invalid ObjectId -> 400, missing ObjectId -> 404
    const badIdRes = await recepAgent.get('/api/v1/patients/not-a-valid-id');
    assert.equal(badIdRes.status, 400);
    const missingIdRes = await recepAgent.get('/api/v1/patients/675300000000000000009999');
    assert.equal(missingIdRes.status, 404);

    // Super Admin can register patient (directory metadata summary only) and list directory
    const adminCreate = await adminAgent.post('/api/v1/patients').send({
      firstName: 'Zain',
      lastName: 'Mahmud',
      dateOfBirth: '1985-03-18',
      gender: 'male',
      phone: '+1-555-3333',
    });
    assert.equal(adminCreate.status, 201);
    const createdPatientId = adminCreate.body.data.patient.id;
    assert.equal(adminCreate.body.data.patient.emergencyContact, undefined);
    assert.equal(adminCreate.body.data.patient.allergies, undefined);

    const adminList = await adminAgent.get('/api/v1/patients');
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.data.patients[0].allergies, undefined);
    assert.equal(adminList.body.data.patients[0].dateOfBirth, undefined);

    // Per 03-roles-permissions & 07 §3.4-3.5: super_admin cannot read/edit individual patient details
    const adminDetail = await adminAgent.get(`/api/v1/patients/${createdPatientId}`);
    assert.equal(adminDetail.status, 403);
    const adminPatch = await adminAgent
      .patch(`/api/v1/patients/${createdPatientId}`)
      .send({ phone: '+1-555-4444' });
    assert.equal(adminPatch.status, 403);

    // Receptionist archives patient and filters by isActive=false
    const archiveRes = await recepAgent
      .patch(`/api/v1/patients/${createdPatientId}`)
      .send({ isActive: false });
    assert.equal(archiveRes.status, 200);
    assert.equal(archiveRes.body.data.patient.isActive, false);

    const archivedList = await recepAgent.get('/api/v1/patients?isActive=false');
    assert.equal(archivedList.status, 200);
    assert.equal(archivedList.body.data.patients.length, 1);
    assert.equal(archivedList.body.data.patients[0].id, createdPatientId);
  });

  it('executes seedDevPatients idempotently without duplicate records or counter regression', async () => {
    await createSeededUser({
      fullName: 'Rafi Reception',
      email: 'receptionist@medicare.local',
      role: ROLES.RECEPTIONIST,
    });
    await createSeededUser({
      fullName: 'Dr. Ayesha Rahman',
      email: 'doctor@medicare.local',
      role: ROLES.DOCTOR,
    });
    await createSeededUser({
      fullName: 'Sarah Karim',
      email: 'nurse@medicare.local',
      role: ROLES.NURSE,
    });
    await createSeededUser({
      fullName: 'Tariq Hasan',
      email: 'patient@medicare.local',
      role: ROLES.PATIENT,
    });

    const firstRun = await seedDevPatients({ skipConnection: true });
    assert.equal(firstRun.insertedCount, 2);
    assert.equal(firstRun.skippedCount, 0);

    const secondRun = await seedDevPatients({ skipConnection: true });
    assert.equal(secondRun.insertedCount, 0);
    assert.equal(secondRun.skippedCount, 2);
    assert.equal(await Patient.countDocuments({}), 2);

    const nextMrn = await generateSequenceId('MRN', { year: 2026 });
    assert.equal(nextMrn, 'MRN-2026-0003');
  });

  it('rejects unauthenticated requests (401), disallowed registration roles (403), pagination over-limits (400), and verifies full non-PHI audit logs', async () => {
    // 1. Unauthenticated 401 checks
    const unauthList = await request(app).get('/api/v1/patients');
    assert.equal(unauthList.status, 401);
    const unauthPost = await request(app).post('/api/v1/patients').send({});
    assert.equal(unauthPost.status, 401);
    const unauthMe = await request(app).get('/api/v1/patients/me');
    assert.equal(unauthMe.status, 401);

    // 2. Provision actors
    const recep = await createSeededUser({ fullName: 'Rafi', email: 'recep@medicare.local', role: ROLES.RECEPTIONIST });
    const doc = await createSeededUser({ fullName: 'Dr. A', email: 'doc@medicare.local', role: ROLES.DOCTOR });
    await createSeededUser({ fullName: 'Nurse S', email: 'nurse@medicare.local', role: ROLES.NURSE });
    await createSeededUser({ fullName: 'Acc N', email: 'acc@medicare.local', role: ROLES.ACCOUNTANT });

    const recepAgent = await loginAs('recep@medicare.local');
    const docAgent = await loginAs('doc@medicare.local');
    const nurseAgent = await loginAs('nurse@medicare.local');
    const accAgent = await loginAs('acc@medicare.local');

    // 3. Disallowed roles cannot register patients (403)
    for (const agent of [docAgent, nurseAgent, accAgent]) {
      const denyRes = await agent.post('/api/v1/patients').send({
        firstName: 'Test',
        lastName: 'Deny',
        dateOfBirth: '1990-01-01',
        gender: 'male',
        phone: '+1-555-0000',
      });
      assert.equal(denyRes.status, 403);
    }

    // 4. Intake staff cannot submit clinical PHI (allergies) on POST /patients (403)
    const intakePhiPost = await recepAgent.post('/api/v1/patients').send({
      firstName: 'Phi',
      lastName: 'Blocked',
      dateOfBirth: '1990-01-01',
      gender: 'female',
      phone: '+1-555-1111',
      allergies: [{ substance: 'Peanuts', severity: 'severe' }],
    });
    assert.equal(intakePhiPost.status, 403);

    // 5. Register 2 patients with portal on P1 and doc assigned to P1
    const p1Res = await recepAgent.post('/api/v1/patients').send({
      firstName: 'First',
      lastName: 'Patient',
      dateOfBirth: '1990-01-01',
      gender: 'male',
      phone: '+1-555-2222',
      email: 'p1@synthetic.local',
      createPortalAccount: true,
      portalPassword: 'Password123',
      assignedClinicianIds: [String(doc._id)],
    });
    assert.equal(p1Res.status, 201);
    const p1Id = p1Res.body.data.patient.id;

    const p2Res = await recepAgent.post('/api/v1/patients').send({
      firstName: 'Second',
      lastName: 'Patient',
      dateOfBirth: '1992-02-02',
      gender: 'female',
      phone: '+1-555-3333',
    });
    assert.equal(p2Res.status, 201);
    const p2Id = p2Res.body.data.patient.id;

    // 6. Pagination boundary checks (limit > 100 rejected 400; page=2&limit=1 returns 1 item)
    const overLimit = await recepAgent.get('/api/v1/patients?limit=101');
    assert.equal(overLimit.status, 400);
    const page2 = await recepAgent.get('/api/v1/patients?page=2&limit=1');
    assert.equal(page2.status, 200);
    assert.equal(page2.body.data.patients.length, 1);
    assert.equal(page2.body.meta.total, 2);
    assert.equal(page2.body.meta.totalPages, 2);

    // 7. MRN immutable (400) & chronicConditions > 50 rejected at schema level
    const mrnPatch = await recepAgent.patch(`/api/v1/patients/${p1Id}`).send({ mrn: 'MRN-2026-9999' });
    assert.equal(mrnPatch.status, 400);
    await assert.rejects(
      Patient.create({
        mrn: 'MRN-2026-8888',
        firstName: 'Over',
        lastName: 'Limit',
        dateOfBirth: new Date('1990-01-01'),
        gender: 'male',
        phone: '+1-555-4444',
        chronicConditions: Array.from({ length: 51 }, (_, i) => `Cond-${i}`),
        registeredBy: recep._id,
      }),
      /Chronic conditions cannot exceed 50 items/i
    );

    // 8. Trigger audited events across domains & verify non-PHI AuditLog entries
    await recepAgent.patch(`/api/v1/patients/${p1Id}`).send({ phone: '+1-555-2299' });
    await recepAgent.patch(`/api/v1/patients/${p1Id}`).send({ chronicConditions: ['Denied'] });
    await docAgent.patch(`/api/v1/patients/${p1Id}`).send({ chronicConditions: ['Hypertension'] });
    await docAgent.get(`/api/v1/patients/${p2Id}`); // denied unassigned read
    const p1Agent = await loginAs('p1@synthetic.local', 'Password123');
    await p1Agent.get(`/api/v1/patients/${p2Id}`); // IDOR denied
    await p1Agent.patch('/api/v1/patients/me').send({ phone: '+1-555-7777' });

    const actions = (await AuditLog.find({}).select('action metadata').lean()).map((a) => ({
      action: a.action,
      metaStr: JSON.stringify(a.metadata || {}),
    }));

    for (const expectedAction of [
      'PATIENT_CREATED',
      'PATIENT_PORTAL_ACCOUNT_CREATED',
      'PATIENT_UPDATED',
      'PATIENT_PHI_MUTATION_DENIED',
      'PATIENT_CLINICAL_BACKGROUND_UPDATED',
      'PATIENT_CLINICAL_ACCESS_DENIED',
      'PATIENT_IDOR_DENIED',
      'PATIENT_SELF_PROFILE_UPDATED',
    ]) {
      const entry = actions.find((a) => a.action === expectedAction);
      assert.ok(entry, `Expected AuditLog action ${expectedAction} to be recorded`);
      assert.equal(entry.metaStr.includes('Hypertension'), false, 'Audit metadata must not contain clinical PHI');
    }
  });
});
