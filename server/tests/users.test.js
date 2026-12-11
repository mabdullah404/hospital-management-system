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
import { User } from '../src/models/User.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { ROLES } from '../src/utils/constants.js';
import { seedDevUsers } from '../src/seeds/seedUsers.js';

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

describe('Module 1: User and Staff Management CRUD & RBAC', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  beforeEach(async () => {
    await User.deleteMany({});
    await AuditLog.collection.deleteMany({});
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('denies non-super_admin roles from accessing /api/v1/users CRUD endpoints', async () => {
    const admin = await createSeededUser({
      fullName: 'Super Admin',
      email: 'admin@medicare.local',
      role: ROLES.SUPER_ADMIN,
    });

    const nonAdmins = [
      { role: ROLES.DOCTOR, email: 'doc@medicare.local' },
      { role: ROLES.NURSE, email: 'nurse@medicare.local' },
      { role: ROLES.RECEPTIONIST, email: 'recep@medicare.local' },
      { role: ROLES.ACCOUNTANT, email: 'acct@medicare.local' },
      { role: ROLES.PATIENT, email: 'pat@medicare.local' },
    ];

    for (const acc of nonAdmins) {
      await createSeededUser({ fullName: acc.role, email: acc.email, role: acc.role });
      const agent = await loginAs(acc.email);

      assert.equal((await agent.get('/api/v1/users')).status, 403);
      assert.equal((await agent.post('/api/v1/users').send({ fullName: 'X', email: 'x@medicare.local', password: 'Password123', role: ROLES.NURSE })).status, 403);
      assert.equal((await agent.get(`/api/v1/users/${admin._id}`)).status, 403);
      assert.equal((await agent.patch(`/api/v1/users/${admin._id}`).send({ fullName: 'Hack' })).status, 403);
      assert.equal((await agent.patch(`/api/v1/users/${admin._id}/role`).send({ role: ROLES.PATIENT })).status, 403);
      assert.equal((await agent.patch(`/api/v1/users/${admin._id}/status`).send({ isActive: false })).status, 403);
      assert.equal((await agent.delete(`/api/v1/users/${admin._id}`)).status, 403);
    }
  });

  it('supports Super Admin CRUD: create, list with filters/pagination, get by id, and update', async () => {
    await createSeededUser({
      fullName: 'Super Admin',
      email: 'admin@medicare.local',
      role: ROLES.SUPER_ADMIN,
    });

    const adminAgent = await loginAs('admin@medicare.local');

    // Create Doctor
    const createRes = await adminAgent.post('/api/v1/users').send({
      fullName: 'Dr. Ayesha Rahman',
      email: 'ayesha@medicare.local',
      password: 'Password123',
      role: ROLES.DOCTOR,
      phone: '+1-555-0102',
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.user.role, ROLES.DOCTOR);
    assert.equal(createRes.body.data.user.passwordHash, undefined);
    const createdId = createRes.body.data.user.id;

    const additionalAdminRes = await adminAgent.post('/api/v1/users').send({
      fullName: 'Second Super Admin',
      email: 'second-admin@medicare.local',
      password: 'Password123',
      role: ROLES.SUPER_ADMIN,
    });
    assert.equal(additionalAdminRes.status, 201);
    assert.equal(additionalAdminRes.body.data.user.role, ROLES.SUPER_ADMIN);

    // Duplicate email rejected
    const dupRes = await adminAgent.post('/api/v1/users').send({
      fullName: 'Duplicate',
      email: 'ayesha@medicare.local',
      password: 'Password123',
      role: ROLES.NURSE,
    });
    assert.equal(dupRes.status, 409);

    // Create Nurse for filter/pagination tests
    await adminAgent.post('/api/v1/users').send({
      fullName: 'Sarah Karim',
      email: 'sarah@medicare.local',
      password: 'Password123',
      role: ROLES.NURSE,
    });

    // Search + role filter + pagination
    const listDoc = await adminAgent.get('/api/v1/users?role=doctor&search=Ayesha&page=1&limit=10');
    assert.equal(listDoc.status, 200);
    assert.equal(listDoc.body.data.users.length, 1);
    assert.equal(listDoc.body.meta.total, 1);

    const pagedRes = await adminAgent.get('/api/v1/users?page=1&limit=2');
    assert.equal(pagedRes.status, 200);
    assert.equal(pagedRes.body.data.users.length, 2);
    assert.equal(pagedRes.body.meta.total, 4);
    assert.equal(pagedRes.body.meta.totalPages, 2);

    // Get by ID + invalid ID handling
    const getRes = await adminAgent.get(`/api/v1/users/${createdId}`);
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.data.user.email, 'ayesha@medicare.local');

    const badIdRes = await adminAgent.get('/api/v1/users/not-an-objectid');
    assert.equal(badIdRes.status, 400);

    // Update user details (and block role mutation via PATCH /:id)
    const badPatch = await adminAgent.patch(`/api/v1/users/${createdId}`).send({
      role: ROLES.SUPER_ADMIN,
    });
    assert.equal(badPatch.status, 400);

    const patchRes = await adminAgent.patch(`/api/v1/users/${createdId}`).send({
      fullName: 'Dr. Ayesha Rahman MD',
      phone: '+1-555-0199',
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.user.fullName, 'Dr. Ayesha Rahman MD');

    const auditEntries = await AuditLog.find({ action: { $in: ['USER_CREATED', 'USER_UPDATED'] } });
    assert.equal(auditEntries.length, 4);
  });

  it('seeds only the configured primary Super Admin, preserves its password, and grants admin dashboard access', async () => {
    const previousPrimaryPassword = process.env.SUPER_ADMIN_PASSWORD;
    const previousDemoPassword = process.env.SEED_DEFAULT_PASSWORD;
    process.env.SUPER_ADMIN_PASSWORD = 'PrimaryTest#9274';
    process.env.SEED_DEFAULT_PASSWORD = 'DemoTest#9274';

    try {
      await createSeededUser({
        fullName: 'Legacy Demo Admin',
        email: 'admin@medicare.local',
        role: ROLES.SUPER_ADMIN,
      });
      await createSeededUser({
        fullName: 'Legacy Demo Admin',
        email: 'nabila.admin@medicare.local',
        role: ROLES.SUPER_ADMIN,
      });
      const firstSeed = await seedDevUsers({ skipConnection: true });
      const secondSeed = await seedDevUsers({ skipConnection: true });
      assert.equal(firstSeed.primaryAdminCreated, true);
      assert.equal(secondSeed.primaryAdminCreated, false);

      const primaryAdmin = await User.findOne({
        email: 'mabdullah539629@gmail.com',
      }).select('+passwordHash');
      assert.ok(primaryAdmin);
      assert.equal(primaryAdmin.role, ROLES.SUPER_ADMIN);
      assert.equal(primaryAdmin.isActive, true);
      assert.equal(await bcrypt.compare('PrimaryTest#9274', primaryAdmin.passwordHash), true);
      assert.equal(await User.countDocuments({ role: ROLES.SUPER_ADMIN, isActive: true }), 1);
      assert.equal(
        await User.countDocuments({
          email: { $in: ['admin@medicare.local', 'nabila.admin@medicare.local'] },
          isActive: false,
        }),
        2
      );

      const changedHash = await bcrypt.hash('ChangedPrimary#9274', 6);
      await User.updateOne(
        { _id: primaryAdmin._id },
        { $set: { passwordHash: changedHash } }
      );
      await seedDevUsers({ skipConnection: true });

      const agent = request.agent(app);
      const login = await agent
        .post('/api/v1/auth/login')
        .send({ email: primaryAdmin.email, password: 'ChangedPrimary#9274' });
      assert.equal(login.status, 200);
      assert.equal(login.body.data.user.role, ROLES.SUPER_ADMIN);

      const dashboardAccess = await agent.get('/api/v1/protected/admin');
      assert.equal(dashboardAccess.status, 200);
      assert.equal(dashboardAccess.body.data.role, ROLES.SUPER_ADMIN);
      assert.equal((await agent.get('/api/v1/users')).status, 200);
    } finally {
      if (previousPrimaryPassword === undefined) delete process.env.SUPER_ADMIN_PASSWORD;
      else process.env.SUPER_ADMIN_PASSWORD = previousPrimaryPassword;
      if (previousDemoPassword === undefined) delete process.env.SEED_DEFAULT_PASSWORD;
      else process.env.SEED_DEFAULT_PASSWORD = previousDemoPassword;
    }
  });

  it('enforces role change session invalidation, soft deactivation/reactivation, and Last Super Admin guard', async () => {
    const soleAdmin = await createSeededUser({
      fullName: 'Sole Super Admin',
      email: 'soleadmin@medicare.local',
      role: ROLES.SUPER_ADMIN,
    });
    const staff = await createSeededUser({
      fullName: 'Rafi Ahmed',
      email: 'rafi@medicare.local',
      role: ROLES.RECEPTIONIST,
    });

    const adminAgent = await loginAs('soleadmin@medicare.local');
    const staffAgent = await loginAs('rafi@medicare.local');

    // Last Super Admin cannot be demoted or deactivated
    const demoteLastRes = await adminAgent
      .patch(`/api/v1/users/${soleAdmin._id}/role`)
      .send({ role: ROLES.ACCOUNTANT });
    assert.equal(demoteLastRes.status, 409);

    const deactivateLastRes = await adminAgent
      .patch(`/api/v1/users/${soleAdmin._id}/status`)
      .send({ isActive: false });
    assert.equal(deactivateLastRes.status, 409);

    const deleteLastRes = await adminAgent.delete(`/api/v1/users/${soleAdmin._id}`);
    assert.equal(deleteLastRes.status, 409);

    // Changing staff role invalidates their active session cookie immediately
    assert.equal((await staffAgent.get('/api/v1/auth/me')).status, 200);
    const roleChangeRes = await adminAgent
      .patch(`/api/v1/users/${staff._id}/role`)
      .send({ role: ROLES.ACCOUNTANT });
    assert.equal(roleChangeRes.status, 200);
    assert.equal(roleChangeRes.body.data.user.role, ROLES.ACCOUNTANT);
    assert.equal((await staffAgent.get('/api/v1/auth/me')).status, 401);

    // Staff logs in again under new role, then is soft-deleted via DELETE /:id
    const newStaffAgent = await loginAs('rafi@medicare.local');
    assert.equal((await newStaffAgent.get('/api/v1/protected/finance')).status, 200);

    const softDeleteRes = await adminAgent.delete(`/api/v1/users/${staff._id}`);
    assert.equal(softDeleteRes.status, 200);
    assert.equal(softDeleteRes.body.data.user.isActive, false);
    assert.equal((await newStaffAgent.get('/api/v1/auth/me')).status, 401);

    // Reactivate user
    const reactivateRes = await adminAgent
      .patch(`/api/v1/users/${staff._id}/status`)
      .send({ isActive: true });
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.body.data.user.isActive, true);
  });
});
