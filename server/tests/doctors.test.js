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
import { DoctorProfile } from '../src/models/DoctorProfile.js';
import { User } from '../src/models/User.js';
import { seedDevDepartments } from '../src/seeds/seedDepartments.js';
import { seedDevDoctors } from '../src/seeds/seedDoctors.js';
import { ROLE_LIST, ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;

async function createSeededUser({
  fullName,
  email,
  password = 'Password123',
  role,
  isActive = true,
  phone = '+8801711000000',
}) {
  const passwordHash = await bcrypt.hash(password, 6);
  return User.create({
    fullName,
    email,
    passwordHash,
    role,
    phone,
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

describe('Sprint 4 (S4-QA-01): Doctor Management Backend QA', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  beforeEach(async () => {
    await Promise.all([
      DoctorProfile.deleteMany({}),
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

  it('A. validates DoctorProfile schema rules and rejects invalid user/department/conflict states on creation', async () => {
    await createSeededUser({ fullName: 'Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    const doctorUser = await createSeededUser({
      fullName: 'Dr. Ayesha Rahman',
      email: 'doctor@medicare.local',
      role: ROLES.DOCTOR,
    });
    const inactiveDoctorUser = await createSeededUser({
      fullName: 'Dr. Inactive User',
      email: 'inactive-doc@medicare.local',
      role: ROLES.DOCTOR,
      isActive: false,
    });
    const nurseUser = await createSeededUser({
      fullName: 'Nurse Karim',
      email: 'nurse@medicare.local',
      role: ROLES.NURSE,
    });

    const cardDept = await Department.create({ code: 'CARD', name: 'Cardiology', isActive: true });
    const inactiveDept = await Department.create({ code: 'OLD', name: 'Old Wing', isActive: false });

    // Mongoose model validation failure
    await assert.rejects(
      DoctorProfile.create({
        userId: doctorUser._id,
        departmentId: cardDept._id,
        specialization: 'C',
        licenseNumber: 'L',
        slotDurationMinutes: 5,
      })
    );

    const adminAgent = await loginAs('admin@medicare.local');

    // Non-super_admin cannot create
    const nurseAgent = await loginAs('nurse@medicare.local');
    const forbiddenCreate = await nurseAgent.post('/api/v1/doctors').send({
      userId: String(doctorUser._id),
      departmentId: String(cardDept._id),
      specialization: 'Cardiologist',
      licenseNumber: 'BMDC-1001',
    });
    assert.equal(forbiddenCreate.status, 403);

    // Missing User -> 404
    const missingUserRes = await adminAgent.post('/api/v1/doctors').send({
      userId: String(new mongoose.Types.ObjectId()),
      departmentId: String(cardDept._id),
      specialization: 'Cardiologist',
      licenseNumber: 'BMDC-1001',
    });
    assert.equal(missingUserRes.status, 404);

    // Non-doctor User -> 400
    const nonDoctorRes = await adminAgent.post('/api/v1/doctors').send({
      userId: String(nurseUser._id),
      departmentId: String(cardDept._id),
      specialization: 'Cardiologist',
      licenseNumber: 'BMDC-1001',
    });
    assert.equal(nonDoctorRes.status, 400);

    // Inactive User -> 400
    const inactiveUserRes = await adminAgent.post('/api/v1/doctors').send({
      userId: String(inactiveDoctorUser._id),
      departmentId: String(cardDept._id),
      specialization: 'Cardiologist',
      licenseNumber: 'BMDC-1001',
    });
    assert.equal(inactiveUserRes.status, 400);

    // Inactive Department -> 400
    const inactiveDeptRes = await adminAgent.post('/api/v1/doctors').send({
      userId: String(doctorUser._id),
      departmentId: String(inactiveDept._id),
      specialization: 'Cardiologist',
      licenseNumber: 'BMDC-1001',
    });
    assert.equal(inactiveDeptRes.status, 400);

    // Valid creation -> 201 + AuditLog
    const createdRes = await adminAgent.post('/api/v1/doctors').send({
      userId: String(doctorUser._id),
      departmentId: String(cardDept._id),
      specialization: 'Cardiologist',
      licenseNumber: 'BMDC-1001',
      qualification: 'MBBS, MD',
      slotDurationMinutes: 30,
      weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00', isAvailable: true }],
      bio: 'Senior cardiologist.',
    });
    assert.equal(createdRes.status, 201);
    assert.equal(createdRes.body.data.doctor.fullName, 'Dr. Ayesha Rahman');
    assert.equal(createdRes.body.data.doctor.department.code, 'CARD');

    // Duplicate userId -> 409
    const dupUserRes = await adminAgent.post('/api/v1/doctors').send({
      userId: String(doctorUser._id),
      departmentId: String(cardDept._id),
      specialization: 'Cardiologist',
      licenseNumber: 'BMDC-9999',
    });
    assert.equal(dupUserRes.status, 409);

    // Duplicate licenseNumber (case-insensitive) -> 409
    const secondDoctorUser = await createSeededUser({
      fullName: 'Dr. Second',
      email: 'doctor2@medicare.local',
      role: ROLES.DOCTOR,
    });
    const dupLicenseRes = await adminAgent.post('/api/v1/doctors').send({
      userId: String(secondDoctorUser._id),
      departmentId: String(cardDept._id),
      specialization: 'Cardiologist',
      licenseNumber: 'bmdc-1001',
    });
    assert.equal(dupLicenseRes.status, 409);

    const auditCreate = await AuditLog.findOne({ action: 'DOCTOR_CREATED' }).lean();
    assert.ok(auditCreate);
  });

  it('B. enforces active-only listing across profile/user/department, includeInactive RBAC, filters, and pagination', async () => {
    const users = {};
    for (const role of ROLE_LIST) {
      users[role] = await createSeededUser({
        fullName: role === ROLES.DOCTOR ? 'Dr. Active One' : `${role} user`,
        email: `${role}@medicare.local`,
        role,
      });
    }
    const docUserInactiveProfile = await createSeededUser({
      fullName: 'Dr. Profile Inactive',
      email: 'doc-prof-inactive@medicare.local',
      role: ROLES.DOCTOR,
    });
    const docUserInactiveAccount = await createSeededUser({
      fullName: 'Dr. Account Inactive',
      email: 'doc-acct-inactive@medicare.local',
      role: ROLES.DOCTOR,
      isActive: false,
    });
    const docUserInactiveDept = await createSeededUser({
      fullName: 'Dr. Dept Inactive',
      email: 'doc-dept-inactive@medicare.local',
      role: ROLES.DOCTOR,
    });
    const docUserTwo = await createSeededUser({
      fullName: 'Dr. Tariq Pediatrician',
      email: 'doc-ped@medicare.local',
      role: ROLES.DOCTOR,
    });

    const card = await Department.create({ code: 'CARD', name: 'Cardiology', isActive: true });
    const ped = await Department.create({ code: 'PED', name: 'Pediatrics', isActive: true });
    const archivedDept = await Department.create({ code: 'ARC', name: 'Archived', isActive: false });

    const activeDoc1 = await DoctorProfile.create({
      userId: users[ROLES.DOCTOR]._id,
      departmentId: card._id,
      specialization: 'Interventional Cardiology',
      licenseNumber: 'LIC-01',
      isActive: true,
    });
    const activeDoc2 = await DoctorProfile.create({
      userId: docUserTwo._id,
      departmentId: ped._id,
      specialization: 'Pediatric Care',
      licenseNumber: 'LIC-02',
      isActive: true,
    });
    await DoctorProfile.create({
      userId: docUserInactiveProfile._id,
      departmentId: card._id,
      specialization: 'Cardiology',
      licenseNumber: 'LIC-03',
      isActive: false,
    });
    await DoctorProfile.create({
      userId: docUserInactiveAccount._id,
      departmentId: card._id,
      specialization: 'Cardiology',
      licenseNumber: 'LIC-04',
      isActive: true,
    });
    await DoctorProfile.create({
      userId: docUserInactiveDept._id,
      departmentId: archivedDept._id,
      specialization: 'General',
      licenseNumber: 'LIC-05',
      isActive: true,
    });

    // Unauthenticated rejected
    const unauth = await request(app).get('/api/v1/doctors');
    assert.equal(unauth.status, 401);

    // All 6 roles can read active-only directory (only activeDoc1 & activeDoc2)
    for (const role of ROLE_LIST) {
      const agent = await loginAs(`${role}@medicare.local`);
      const res = await agent.get('/api/v1/doctors');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.doctors.length, 2);

      if (role !== ROLES.SUPER_ADMIN) {
        const denied = await agent.get('/api/v1/doctors?includeInactive=true');
        assert.equal(denied.status, 403);
      }
    }

    const adminAgent = await loginAs('super_admin@medicare.local');
    const allAdmin = await adminAgent.get('/api/v1/doctors?includeInactive=true');
    assert.equal(allAdmin.status, 200);
    assert.equal(allAdmin.body.data.doctors.length, 5);

    // Filters: departmentId, specialization, search, pagination
    const byDept = await adminAgent.get(`/api/v1/doctors?departmentId=${ped._id}`);
    assert.equal(byDept.status, 200);
    assert.equal(byDept.body.data.doctors.length, 1);
    assert.equal(byDept.body.data.doctors[0].id, String(activeDoc2._id));

    const bySpec = await adminAgent.get('/api/v1/doctors?specialization=Interventional');
    assert.equal(bySpec.status, 200);
    assert.equal(bySpec.body.data.doctors.length, 1);
    assert.equal(bySpec.body.data.doctors[0].id, String(activeDoc1._id));

    const bySearchName = await adminAgent.get('/api/v1/doctors?search=Tariq');
    assert.equal(bySearchName.status, 200);
    assert.equal(bySearchName.body.data.doctors.length, 1);

    const paginated = await adminAgent.get('/api/v1/doctors?page=1&limit=1');
    assert.equal(paginated.status, 200);
    assert.equal(paginated.body.data.doctors.length, 1);
    assert.equal(paginated.body.meta.total, 2);
    assert.equal(paginated.body.meta.totalPages, 2);

    // Detail endpoint
    const detail = await adminAgent.get(`/api/v1/doctors/${activeDoc1._id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.doctor.id, String(activeDoc1._id));
  });

  it('C. serves public doctor directory without authentication and leaks zero private User or internal fields', async () => {
    const activeDocUser = await createSeededUser({
      fullName: 'Dr. Public Safe',
      email: 'private-email@medicare.local',
      phone: '+8801999888777',
      role: ROLES.DOCTOR,
    });
    const inactiveDocUser = await createSeededUser({
      fullName: 'Dr. Hidden Inactive',
      email: 'hidden@medicare.local',
      role: ROLES.DOCTOR,
      isActive: false,
    });
    const card = await Department.create({ code: 'CARD', name: 'Cardiology', isActive: true });

    await DoctorProfile.create({
      userId: activeDocUser._id,
      departmentId: card._id,
      specialization: 'Cardiologist',
      licenseNumber: 'SECRET-LIC-999',
      qualification: 'MBBS, FCPS',
      bio: 'Public bio text',
      slotDurationMinutes: 25,
      weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '12:00', isAvailable: true }],
      isActive: true,
    });
    await DoctorProfile.create({
      userId: inactiveDocUser._id,
      departmentId: card._id,
      specialization: 'Cardiologist',
      licenseNumber: 'HIDDEN-LIC-111',
      isActive: true,
    });

    const res = await request(app).get('/api/v1/doctors/public');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.doctors.length, 1);

    const publicDoc = res.body.data.doctors[0];
    assert.deepEqual(Object.keys(publicDoc).sort(), [
      'avatarUrl',
      'bio',
      'department',
      'fullName',
      'id',
      'qualification',
      'slotDurationMinutes',
      'specialization',
      'weeklySchedule',
    ]);
    assert.equal(publicDoc.fullName, 'Dr. Public Safe');
    assert.equal(publicDoc.email, undefined);
    assert.equal(publicDoc.phone, undefined);
    assert.equal(publicDoc.passwordHash, undefined);
    assert.equal(publicDoc.tokenVersion, undefined);
    assert.equal(publicDoc.licenseNumber, undefined);
    assert.equal(publicDoc.userId, undefined);
    assert.equal(publicDoc.role, undefined);

    // Search by licenseNumber on public endpoint must not match internal licenseNumber
    const licenseSearch = await request(app).get('/api/v1/doctors/public?search=SECRET-LIC-999');
    assert.equal(licenseSearch.status, 200);
    assert.equal(licenseSearch.body.data.doctors.length, 0);
  });

  it('D. updates profile, prevents userId mutation, validates schedule rules, enforces doctor ownership, and logs audits', async () => {
    await createSeededUser({ fullName: 'Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    const doc1User = await createSeededUser({
      fullName: 'Dr. One',
      email: 'doc1@medicare.local',
      role: ROLES.DOCTOR,
    });
    const doc2User = await createSeededUser({
      fullName: 'Dr. Two',
      email: 'doc2@medicare.local',
      role: ROLES.DOCTOR,
    });
    const card = await Department.create({ code: 'CARD', name: 'Cardiology', isActive: true });
    const ped = await Department.create({ code: 'PED', name: 'Pediatrics', isActive: true });

    const profile1 = await DoctorProfile.create({
      userId: doc1User._id,
      departmentId: card._id,
      specialization: 'Cardiologist',
      licenseNumber: 'LIC-D1',
    });

    const adminAgent = await loginAs('admin@medicare.local');
    const doc1Agent = await loginAs('doc1@medicare.local');
    const doc2Agent = await loginAs('doc2@medicare.local');

    // PATCH rejects userId mutation
    const userIdMutation = await adminAgent.patch(`/api/v1/doctors/${profile1._id}`).send({
      userId: String(doc2User._id),
    });
    assert.equal(userIdMutation.status, 400);

    // PATCH updates departmentId, specialization & deactivates/reactivates
    const patched = await adminAgent.patch(`/api/v1/doctors/${profile1._id}`).send({
      departmentId: String(ped._id),
      specialization: 'Pediatric Cardiologist',
      isActive: false,
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.data.doctor.department.code, 'PED');
    assert.equal(patched.body.data.doctor.isActive, false);

    const reactivated = await adminAgent.patch(`/api/v1/doctors/${profile1._id}`).send({
      isActive: true,
    });
    assert.equal(reactivated.status, 200);
    assert.equal(reactivated.body.data.doctor.isActive, true);

    // Schedule validation: duplicate dayOfWeek -> 400
    const dupDay = await doc1Agent.put(`/api/v1/doctors/${profile1._id}/schedule`).send({
      slotDurationMinutes: 20,
      weeklySchedule: [
        { dayOfWeek: 1, startTime: '09:00', endTime: '12:00', isAvailable: true },
        { dayOfWeek: 1, startTime: '13:00', endTime: '16:00', isAvailable: true },
      ],
    });
    assert.equal(dupDay.status, 400);

    // Invalid HH:mm -> 400
    const badTime = await doc1Agent.put(`/api/v1/doctors/${profile1._id}/schedule`).send({
      slotDurationMinutes: 20,
      weeklySchedule: [{ dayOfWeek: 1, startTime: '25:00', endTime: '12:00', isAvailable: true }],
    });
    assert.equal(badTime.status, 400);

    // startTime >= endTime when available -> 400
    const invertedTime = await doc1Agent.put(`/api/v1/doctors/${profile1._id}/schedule`).send({
      slotDurationMinutes: 20,
      weeklySchedule: [{ dayOfWeek: 1, startTime: '14:00', endTime: '14:00', isAvailable: true }],
    });
    assert.equal(invertedTime.status, 400);

    // Other doctor cannot update someone else's schedule -> 403
    const otherDocForbidden = await doc2Agent.put(`/api/v1/doctors/${profile1._id}/schedule`).send({
      slotDurationMinutes: 30,
      weeklySchedule: [{ dayOfWeek: 2, startTime: '10:00', endTime: '14:00', isAvailable: true }],
    });
    assert.equal(otherDocForbidden.status, 403);

    // Owning doctor succeeds -> 200
    const ownScheduleOk = await doc1Agent.put(`/api/v1/doctors/${profile1._id}/schedule`).send({
      slotDurationMinutes: 30,
      weeklySchedule: [{ dayOfWeek: 2, startTime: '10:00', endTime: '14:00', isAvailable: true }],
      bio: 'Updated bio by doctor',
    });
    assert.equal(ownScheduleOk.status, 200);
    assert.equal(ownScheduleOk.body.data.doctor.slotDurationMinutes, 30);
    assert.equal(ownScheduleOk.body.data.doctor.weeklySchedule.length, 1);

    const actions = (await AuditLog.find({}).lean()).map((l) => l.action);
    assert.ok(actions.includes('DOCTOR_DEACTIVATED'));
    assert.ok(actions.includes('DOCTOR_ACTIVATED'));
    assert.ok(actions.includes('DOCTOR_SCHEDULE_UPDATED'));
    assert.ok(actions.includes('AUTH_RBAC_DENIED'));
  });

  it('E. integrates with Sprint 3 Department archive guard using the real DoctorProfile model', async () => {
    await createSeededUser({ fullName: 'Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    const docUser = await createSeededUser({
      fullName: 'Dr. Guarded',
      email: 'guarded-doc@medicare.local',
      role: ROLES.DOCTOR,
    });
    const dept = await Department.create({ code: 'NEUR', name: 'Neurology', isActive: true });
    const profile = await DoctorProfile.create({
      userId: docUser._id,
      departmentId: dept._id,
      specialization: 'Neurologist',
      licenseNumber: 'LIC-NEUR-1',
      isActive: true,
    });

    const adminAgent = await loginAs('admin@medicare.local');

    // Blocked (409) while active doctor profile + active doctor user remain assigned
    const blockedArchive = await adminAgent
      .patch(`/api/v1/departments/${dept._id}`)
      .send({ isActive: false });
    assert.equal(blockedArchive.status, 409);

    // Succeeds (200) once doctor profile is deactivated
    await adminAgent.patch(`/api/v1/doctors/${profile._id}`).send({ isActive: false });
    const allowedArchive = await adminAgent
      .patch(`/api/v1/departments/${dept._id}`)
      .send({ isActive: false });
    assert.equal(allowedArchive.status, 200);
    assert.equal(allowedArchive.body.data.department.isActive, false);
  });

  it('F. enforces seedDevDoctors prerequisite checks and idempotency without modifying User accounts', async () => {
    // Missing prerequisites -> throws clear error
    await assert.rejects(
      seedDevDoctors({ skipConnection: true }),
      /doctor@medicare\.local/
    );

    const doctorUser = await createSeededUser({
      fullName: 'Dr. Ayesha Rahman',
      email: 'doctor@medicare.local',
      role: ROLES.DOCTOR,
    });

    await assert.rejects(
      seedDevDoctors({ skipConnection: true }),
      /Department "CARD"/
    );

    await seedDevDepartments({ skipConnection: true });

    const firstRun = await seedDevDoctors({ skipConnection: true });
    assert.equal(firstRun.insertedCount, 1);
    assert.equal(firstRun.skippedCount, 0);

    // Modify existing DoctorProfile and re-run seed -> preserves edit & avoids duplicates
    await DoctorProfile.updateOne(
      { userId: doctorUser._id },
      { $set: { specialization: 'Interventional Cardiologist' } }
    );
    const secondRun = await seedDevDoctors({ skipConnection: true });
    assert.equal(secondRun.insertedCount, 0);
    assert.equal(secondRun.skippedCount, 1);

    const profile = await DoctorProfile.findOne({ userId: doctorUser._id }).lean();
    assert.equal(profile.specialization, 'Interventional Cardiologist');
    assert.equal(await User.countDocuments({ email: 'doctor@medicare.local' }), 1);
  });
});
