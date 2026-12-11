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
import { Counter } from '../src/models/Counter.js';
import { Department } from '../src/models/Department.js';
import { DoctorProfile } from '../src/models/DoctorProfile.js';
import { Patient } from '../src/models/Patient.js';
import { User } from '../src/models/User.js';
import { ROLES } from '../src/utils/constants.js';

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

describe('Registration, Super Admin User Creation & Doctor Linking Architecture', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  after(async () => {
    await disconnectDB();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Patient.deleteMany({}),
      Counter.deleteMany({}),
      Department.deleteMany({}),
      DoctorProfile.deleteMany({}),
    ]);
  });

  it('allows public patient self-registration and rejects role/status/permission escalation', async () => {
    const okRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Public Patient',
      email: 'public.patient@medicare.test',
      phone: '+8801711111111',
      password: 'Password123',
    });
    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.data.user.role, ROLES.PATIENT);

    // Duplicate email rejected
    const dupRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Public Patient 2',
      email: 'public.patient@medicare.test',
      password: 'Password123',
    });
    assert.equal(dupRes.status, 409);

    // Reject public doctor, receptionist, nurse, accountant, super_admin registration
    for (const disallowedRole of [
      ROLES.DOCTOR,
      ROLES.RECEPTIONIST,
      ROLES.NURSE,
      ROLES.ACCOUNTANT,
      ROLES.SUPER_ADMIN,
    ]) {
      const res = await request(app).post('/api/v1/auth/register').send({
        fullName: 'Escalation User',
        email: `escalate.${disallowedRole}@medicare.test`,
        password: 'Password123',
        role: disallowedRole,
      });
      assert.equal(res.status, 400);
    }

    // Reject permissions / isActive injection
    const statusRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Status Injection',
      email: 'status.inject@medicare.test',
      password: 'Password123',
      isActive: false,
    });
    assert.equal(statusRes.status, 400);
  });

  it('restricts user creation strictly to super_admin and allows creating all staff/admin roles', async () => {
    await createSeededUser({
      fullName: 'Primary Admin',
      email: 'admin@medicare.test',
      role: ROLES.SUPER_ADMIN,
    });

    // Unauthenticated rejected (401)
    const unauthRes = await request(app).post('/api/v1/users').send({
      fullName: 'Unauthorized',
      email: 'unauth@medicare.test',
      password: 'Password123',
      role: ROLES.DOCTOR,
    });
    assert.equal(unauthRes.status, 401);

    // Non-super_admin roles rejected (403)
    for (const role of [ROLES.PATIENT, ROLES.DOCTOR, ROLES.RECEPTIONIST, ROLES.NURSE, ROLES.ACCOUNTANT]) {
      await createSeededUser({
        fullName: `Role ${role}`,
        email: `${role}@medicare.test`,
        role,
      });
      const agent = await loginAs(`${role}@medicare.test`);
      const res = await agent.post('/api/v1/users').send({
        fullName: 'Blocked Staff',
        email: `blocked.by.${role}@medicare.test`,
        password: 'Password123',
        role: ROLES.NURSE,
      });
      assert.equal(res.status, 403);
    }

    // Authorized super_admin creates doctor, receptionist, nurse, accountant, super_admin
    const adminAgent = await loginAs('admin@medicare.test');
    for (const targetRole of [
      ROLES.DOCTOR,
      ROLES.RECEPTIONIST,
      ROLES.NURSE,
      ROLES.ACCOUNTANT,
      ROLES.SUPER_ADMIN,
    ]) {
      const res = await adminAgent.post('/api/v1/users').send({
        fullName: `Created ${targetRole}`,
        email: `created.${targetRole}@medicare.test`,
        password: 'Password123',
        role: targetRole,
      });
      assert.equal(res.status, 201);
      assert.equal(res.body.data.user.role, targetRole);
    }
  });

  it('links DoctorProfile only to active doctor user accounts and prevents duplicates', async () => {
    await createSeededUser({
      fullName: 'Primary Admin',
      email: 'admin@medicare.test',
      role: ROLES.SUPER_ADMIN,
    });
    const adminAgent = await loginAs('admin@medicare.test');

    const dept = await Department.create({
      code: 'CARD',
      name: 'Cardiology',
      isActive: true,
    });

    const docRes = await adminAgent.post('/api/v1/users').send({
      fullName: 'Dr. Kamal Uddin',
      email: 'kamal@medicare.test',
      password: 'Password123',
      role: ROLES.DOCTOR,
    });
    assert.equal(docRes.status, 201);
    const doctorUserId = docRes.body.data.user.id;

    // Link DoctorProfile
    const linkRes = await adminAgent.post('/api/v1/doctors').send({
      userId: doctorUserId,
      departmentId: String(dept._id),
      specialization: 'Cardiology',
      licenseNumber: 'BMDC-7788',
      slotDurationMinutes: 20,
    });
    assert.equal(linkRes.status, 201);
    assert.equal(linkRes.body.data.doctor.userId, doctorUserId);

    // Duplicate DoctorProfile for same user rejected (409)
    const dupProfileRes = await adminAgent.post('/api/v1/doctors').send({
      userId: doctorUserId,
      departmentId: String(dept._id),
      specialization: 'Cardiology',
      licenseNumber: 'BMDC-7799',
      slotDurationMinutes: 20,
    });
    assert.equal(dupProfileRes.status, 409);

    // Inactive doctor user rejected
    const inactiveDoc = await createSeededUser({
      fullName: 'Dr. Inactive',
      email: 'inactive.doc@medicare.test',
      role: ROLES.DOCTOR,
      isActive: false,
    });
    const inactiveLinkRes = await adminAgent.post('/api/v1/doctors').send({
      userId: String(inactiveDoc._id),
      departmentId: String(dept._id),
      specialization: 'Medicine',
      licenseNumber: 'BMDC-8800',
      slotDurationMinutes: 20,
    });
    assert.equal(inactiveLinkRes.status, 400);
  });
});
