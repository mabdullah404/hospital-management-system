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
import { AuditLog } from '../src/models/AuditLog.js';
import { Department } from '../src/models/Department.js';
import { User } from '../src/models/User.js';
import { assertDepartmentCanBeArchived } from '../src/services/department.service.js';
import { seedDevDepartments } from '../src/seeds/seedDepartments.js';
import { ROLE_LIST, ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;

async function createSeededUser({ fullName, email, password = 'Password123', role, isActive = true }) {
  const passwordHash = await bcrypt.hash(password, 6);
  return User.create({
    fullName,
    email,
    passwordHash,
    role,
    isActive,
    tokenVersion: 0,
  });
}

async function loginAs(email, password = 'Password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

function registerTempDoctorProfileModel() {
  if (mongoose.models.DoctorProfile) {
    return mongoose.models.DoctorProfile;
  }
  const tempSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    isActive: { type: Boolean, default: true },
  });
  return mongoose.model('DoctorProfile', tempSchema);
}

function cleanupTempDoctorProfileModel() {
  if (mongoose.models.DoctorProfile) {
    mongoose.deleteModel('DoctorProfile');
  }
}

describe('Sprint 3 (S3-QA-01): Department Management Backend QA', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  beforeEach(async () => {
    cleanupTempDoctorProfileModel();
    await Promise.all([
      Department.deleteMany({}),
      User.deleteMany({}),
      AuditLog.collection.deleteMany({}),
    ]);
  });

  after(async () => {
    cleanupTempDoctorProfileModel();
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('A. lists active departments for all 6 roles, restricts includeInactive=true to super_admin, supports search, and rejects invalid queries', async () => {
    await Department.create([
      { code: 'CARD', name: 'Cardiology', description: 'Heart care', isActive: true },
      { code: 'PED', name: 'Pediatrics', description: 'Child care', isActive: true },
      { code: 'OLD', name: 'Legacy Unit', description: 'Archived', isActive: false },
    ]);

    for (const role of ROLE_LIST) {
      const email = `${role}@medicare.local`;
      await createSeededUser({ fullName: `${role} User`, email, role });
      const agent = await loginAs(email);

      const listRes = await agent.get('/api/v1/departments');
      assert.equal(listRes.status, 200, `Expected 200 for ${role}`);
      assert.equal(listRes.body.success, true);
      assert.equal(listRes.body.data.departments.length, 2);
      assert.equal(
        listRes.body.data.departments.some((d) => d.code === 'OLD'),
        false,
        'Inactive departments must be excluded by default'
      );

      const inactiveRes = await agent.get('/api/v1/departments?includeInactive=true');
      if (role === ROLES.SUPER_ADMIN) {
        assert.equal(inactiveRes.status, 200);
        assert.equal(inactiveRes.body.data.departments.length, 3);
      } else {
        assert.equal(inactiveRes.status, 403, `Expected 403 on includeInactive=true for ${role}`);
        assert.equal(inactiveRes.body.success, false);
        assert.equal(inactiveRes.body.error.code, 'FORBIDDEN');
      }
    }

    const adminAgent = await loginAs('super_admin@medicare.local');

    // Search by name and by code
    const searchByName = await adminAgent.get('/api/v1/departments?search=Cardio');
    assert.equal(searchByName.status, 200);
    assert.equal(searchByName.body.data.departments.length, 1);
    assert.equal(searchByName.body.data.departments[0].code, 'CARD');

    const searchByCode = await adminAgent.get('/api/v1/departments?search=ped');
    assert.equal(searchByCode.status, 200);
    assert.equal(searchByCode.body.data.departments.length, 1);
    assert.equal(searchByCode.body.data.departments[0].name, 'Pediatrics');

    // Invalid query params rejected with 400
    const badInclude = await adminAgent.get('/api/v1/departments?includeInactive=maybe');
    assert.equal(badInclude.status, 400);
    const badLimit = await adminAgent.get('/api/v1/departments?limit=101');
    assert.equal(badLimit.status, 400);
    const badPage = await adminAgent.get('/api/v1/departments?page=0');
    assert.equal(badPage.status, 400);
  });

  it('B. creates departments as super_admin with uppercase code, blocks other roles, enforces 409 uniqueness, validates limits, and logs DEPARTMENT_CREATED', async () => {
    await createSeededUser({ fullName: 'Super Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    const adminAgent = await loginAs('admin@medicare.local');

    for (const role of ROLE_LIST.filter((r) => r !== ROLES.SUPER_ADMIN)) {
      const email = `${role}@medicare.local`;
      await createSeededUser({ fullName: `${role} User`, email, role });
      const agent = await loginAs(email);
      const denyRes = await agent.post('/api/v1/departments').send({
        code: 'NEUR',
        name: 'Neurology',
      });
      assert.equal(denyRes.status, 403, `Expected 403 on POST /departments for ${role}`);
    }

    // Create normalizes code to uppercase
    const createRes = await adminAgent.post('/api/v1/departments').send({
      code: 'card',
      name: 'Cardiology',
      description: 'Heart and vascular care',
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.success, true);
    assert.equal(createRes.body.data.department.code, 'CARD');
    assert.equal(createRes.body.data.department.isActive, true);
    assert.ok(createRes.body.data.department.id);

    // Duplicate code -> 409
    const dupCodeRes = await adminAgent.post('/api/v1/departments').send({
      code: 'CARD',
      name: 'Different Cardiology',
    });
    assert.equal(dupCodeRes.status, 409);
    assert.equal(dupCodeRes.body.error.code, 'CONFLICT');

    // Case-insensitive duplicate name -> 409
    const dupNameRes = await adminAgent.post('/api/v1/departments').send({
      code: 'CARD2',
      name: 'cardiology',
    });
    assert.equal(dupNameRes.status, 409);

    // Invalid code, name, description -> 400
    const badCode = await adminAgent.post('/api/v1/departments').send({ code: 'A', name: 'Valid Name' });
    assert.equal(badCode.status, 400);
    const badCodeChars = await adminAgent.post('/api/v1/departments').send({ code: 'BAD CODE!', name: 'Valid Name' });
    assert.equal(badCodeChars.status, 400);
    const badName = await adminAgent.post('/api/v1/departments').send({ code: 'GEN', name: 'X' });
    assert.equal(badName.status, 400);
    const badDesc = await adminAgent.post('/api/v1/departments').send({
      code: 'GEN',
      name: 'General Medicine',
      description: 'a'.repeat(501),
    });
    assert.equal(badDesc.status, 400);

    const audit = await AuditLog.findOne({ action: 'DEPARTMENT_CREATED' }).lean();
    assert.ok(audit);
    assert.equal(audit.metadata.code, 'CARD');
    assert.equal(audit.outcome, 'SUCCESS');
  });

  it('C. updates department name/description as super_admin, blocks other roles, rejects code/empty/bad-id/404/409, and logs DEPARTMENT_UPDATED', async () => {
    await createSeededUser({ fullName: 'Super Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    await createSeededUser({ fullName: 'Doctor', email: 'doc@medicare.local', role: ROLES.DOCTOR });
    const adminAgent = await loginAs('admin@medicare.local');
    const docAgent = await loginAs('doc@medicare.local');

    const dept1 = await Department.create({ code: 'CARD', name: 'Cardiology', description: 'Old desc' });
    await Department.create({ code: 'PED', name: 'Pediatrics' });

    const nonAdminPatch = await docAgent.patch(`/api/v1/departments/${dept1._id}`).send({ name: 'Updated' });
    assert.equal(nonAdminPatch.status, 403);

    const updateRes = await adminAgent.patch(`/api/v1/departments/${dept1._id}`).send({
      name: 'Cardiac Sciences',
      description: 'Updated cardiac care unit',
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.department.name, 'Cardiac Sciences');
    assert.equal(updateRes.body.data.department.description, 'Updated cardiac care unit');

    // Immutable code update rejected -> 400
    const codePatch = await adminAgent.patch(`/api/v1/departments/${dept1._id}`).send({ code: 'NEWC' });
    assert.equal(codePatch.status, 400);

    // Empty payload rejected -> 400
    const emptyPatch = await adminAgent.patch(`/api/v1/departments/${dept1._id}`).send({});
    assert.equal(emptyPatch.status, 400);

    // Invalid ObjectId -> 400
    const badIdPatch = await adminAgent.patch('/api/v1/departments/not-an-objectid').send({ name: 'Valid' });
    assert.equal(badIdPatch.status, 400);

    // Unknown ID -> 404
    const notFoundPatch = await adminAgent
      .patch('/api/v1/departments/675300000000000000009999')
      .send({ name: 'Valid' });
    assert.equal(notFoundPatch.status, 404);

    // Duplicate name (case-insensitive) -> 409
    const dupNamePatch = await adminAgent
      .patch(`/api/v1/departments/${dept1._id}`)
      .send({ name: 'pediatrics' });
    assert.equal(dupNamePatch.status, 409);

    const audit = await AuditLog.findOne({ action: 'DEPARTMENT_UPDATED' }).lean();
    assert.ok(audit);
    assert.equal(audit.metadata.code, 'CARD');
  });

  it('D. archives and reactivates a department without active doctors and logs DEPARTMENT_ARCHIVED / DEPARTMENT_REACTIVATED', async () => {
    await createSeededUser({ fullName: 'Super Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    const adminAgent = await loginAs('admin@medicare.local');
    const dept = await Department.create({ code: 'DERM', name: 'Dermatology' });

    const archiveRes = await adminAgent
      .patch(`/api/v1/departments/${dept._id}`)
      .send({ isActive: false });
    assert.equal(archiveRes.status, 200);
    assert.equal(archiveRes.body.data.department.isActive, false);

    // Excluded from default listing
    const activeList = await adminAgent.get('/api/v1/departments');
    assert.equal(activeList.status, 200);
    assert.equal(activeList.body.data.departments.length, 0);

    // Reactivate
    const reactivateRes = await adminAgent
      .patch(`/api/v1/departments/${dept._id}`)
      .send({ isActive: true });
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.body.data.department.isActive, true);

    const [archivedAudit, reactivatedAudit] = await Promise.all([
      AuditLog.findOne({ action: 'DEPARTMENT_ARCHIVED' }).lean(),
      AuditLog.findOne({ action: 'DEPARTMENT_REACTIVATED' }).lean(),
    ]);
    assert.ok(archivedAudit);
    assert.ok(reactivatedAudit);
  });

  it('E. enforces assertDepartmentCanBeArchived guard when DoctorProfile exists and allows archive when doctors/profiles are inactive', async () => {
    const admin = await createSeededUser({
      fullName: 'Super Admin',
      email: 'admin@medicare.local',
      role: ROLES.SUPER_ADMIN,
    });
    const adminAgent = await loginAs('admin@medicare.local');
    const dept = await Department.create({ code: 'CARD', name: 'Cardiology' });

    // 1. When DoctorProfile is NOT registered, archive guard allows deactivation
    assert.equal(mongoose.models.DoctorProfile, undefined);
    await assertDepartmentCanBeArchived(dept, { id: String(admin._id), role: ROLES.SUPER_ADMIN });

    // 2. Register temporary test-only DoctorProfile model cleanly
    const TempDoctorProfile = registerTempDoctorProfileModel();
    try {
      const activeDoctorUser = await createSeededUser({
        fullName: 'Dr. Active',
        email: 'active.doc@medicare.local',
        role: ROLES.DOCTOR,
        isActive: true,
      });
      const inactiveDoctorUser = await createSeededUser({
        fullName: 'Dr. Inactive',
        email: 'inactive.doc@medicare.local',
        role: ROLES.DOCTOR,
        isActive: false,
      });

      const activeProfile = await TempDoctorProfile.create({
        userId: activeDoctorUser._id,
        departmentId: dept._id,
        isActive: true,
      });

      // Guard throws 409 Conflict directly and via PATCH /departments/:id
      await assert.rejects(
        assertDepartmentCanBeArchived(dept, { id: String(admin._id), role: ROLES.SUPER_ADMIN }),
        /Cannot archive department while active doctors remain assigned/i
      );

      const blockedPatch = await adminAgent
        .patch(`/api/v1/departments/${dept._id}`)
        .send({ isActive: false });
      assert.equal(blockedPatch.status, 409);
      assert.equal(blockedPatch.body.error.code, 'CONFLICT');

      const deniedAudit = await AuditLog.findOne({ action: 'DEPARTMENT_ARCHIVE_DENIED' }).lean();
      assert.ok(deniedAudit);
      assert.equal(deniedAudit.outcome, 'DENIED');
      assert.equal(deniedAudit.metadata.activeDoctorCount, 1);

      // Inactive DoctorProfile does NOT block archiving
      activeProfile.isActive = false;
      await activeProfile.save();
      await assertDepartmentCanBeArchived(dept, { id: String(admin._id), role: ROLES.SUPER_ADMIN });

      // Active DoctorProfile linked to an inactive User does NOT block archiving
      await TempDoctorProfile.create({
        userId: inactiveDoctorUser._id,
        departmentId: dept._id,
        isActive: true,
      });
      const allowedPatch = await adminAgent
        .patch(`/api/v1/departments/${dept._id}`)
        .send({ isActive: false });
      assert.equal(allowedPatch.status, 200);
      assert.equal(allowedPatch.body.data.department.isActive, false);
    } finally {
      await TempDoctorProfile.deleteMany({});
      cleanupTempDoctorProfileModel();
    }
  });

  it('F. executes seedDevDepartments idempotently without duplicates or overwriting existing modifications', async () => {
    const first = await seedDevDepartments({ skipConnection: true });
    assert.equal(first.insertedCount, 4);
    assert.equal(first.skippedCount, 0);

    const seededCodes = (await Department.find({}).select('code').lean()).map((d) => d.code).sort();
    assert.deepEqual(seededCodes, ['CARD', 'GEN', 'ORTH', 'PED']);

    // Modify existing CARD record and verify second seed run does not overwrite it
    await Department.updateOne({ code: 'CARD' }, { $set: { name: 'Cardiology Care Unit' } });

    const second = await seedDevDepartments({ skipConnection: true });
    assert.equal(second.insertedCount, 0);
    assert.equal(second.skippedCount, 4);
    assert.equal(await Department.countDocuments({}), 4);

    const card = await Department.findOne({ code: 'CARD' }).lean();
    assert.equal(card.name, 'Cardiology Care Unit');
  });

  it('G. rejects unauthenticated requests (401) with standard error envelope', async () => {
    const dept = await Department.create({ code: 'ENT', name: 'ENT' });

    for (const reqPromise of [
      request(app).get('/api/v1/departments'),
      request(app).post('/api/v1/departments').send({ code: 'RAD', name: 'Radiology' }),
      request(app).patch(`/api/v1/departments/${dept._id}`).send({ name: 'Updated' }),
    ]) {
      const res = await reqPromise;
      assert.equal(res.status, 401);
      assert.equal(res.body.success, false);
      assert.equal(res.body.error.code, 'UNAUTHORIZED');
      assert.ok(res.body.requestId);
    }
  });
});
