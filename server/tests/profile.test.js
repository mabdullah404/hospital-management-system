import { after, before, beforeEach, describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-chars!!';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.IMGBB_API_KEY = 'test-imgbb-key-for-unit-tests';

import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { Department } from '../src/models/Department.js';
import { DoctorProfile } from '../src/models/DoctorProfile.js';
import { HospitalSettings } from '../src/models/HospitalSettings.js';
import { User } from '../src/models/User.js';
import { ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;

describe('Session, Extended Profile, ImgBB Avatar, Public Settings & Public Doctor Detail', () => {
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
      HospitalSettings.deleteMany({}),
      Department.deleteMany({}),
      DoctorProfile.deleteMany({}),
    ]);
  });

  it('returns 200 authenticated:false for unauthenticated /auth/session and authenticated:true after login', async () => {
    const anonRes = await request(app).get('/api/v1/auth/session');
    assert.equal(anonRes.status, 200);
    assert.equal(anonRes.body.data.authenticated, false);
    assert.equal(anonRes.body.data.user, null);

    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    await User.create({
      fullName: 'Test Patient',
      email: 'patient@medicare.test',
      passwordHash,
      role: ROLES.PATIENT,
      isActive: true,
    });

    const agent = request.agent(app);
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .send({ email: 'patient@medicare.test', password: 'TestPass123!' });
    assert.equal(loginRes.status, 200);

    const sessionRes = await agent.get('/api/v1/auth/session');
    assert.equal(sessionRes.status, 200);
    assert.equal(sessionRes.body.data.authenticated, true);
    assert.equal(sessionRes.body.data.user.email, 'patient@medicare.test');
  });

  it('updates extended profile fields, returns activity, and uploads avatar to mocked ImgBB', async () => {
    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    await User.create({
      fullName: 'Moin Islam',
      email: 'moin@medicare.test',
      passwordHash,
      role: ROLES.PATIENT,
      isActive: true,
    });

    const agent = request.agent(app);
    await agent
      .post('/api/v1/auth/login')
      .send({ email: 'moin@medicare.test', password: 'TestPass123!' });

    const patchRes = await agent.patch('/api/v1/users/me').send({
      fullName: 'MD MOIN ISLAM',
      phone: '+8801712345678',
      dateOfBirth: '2000-01-01',
      gender: 'male',
      address: 'Mirpur-12, Dhaka-1216',
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.user.gender, 'male');
    assert.equal(patchRes.body.data.user.address, 'Mirpur-12, Dhaka-1216');

    const nullAddressRes = await agent.patch('/api/v1/users/me').send({
      fullName: 'MD MOIN ISLAM',
      phone: null,
      dateOfBirth: null,
      gender: null,
      address: null,
    });
    assert.equal(nullAddressRes.status, 200);
    assert.equal(nullAddressRes.body.data.user.address, '');

    const activityRes = await agent.get('/api/v1/users/me/activity');
    assert.equal(activityRes.status, 200);
    assert.ok(Array.isArray(activityRes.body.data.activities));
    assert.ok(activityRes.body.data.activities.length >= 1);

    // Reject invalid file mime type
    const badFileRes = await agent
      .post('/api/v1/users/me/avatar')
      .attach('avatar', Buffer.from('plain text'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    assert.equal(badFileRes.status, 400);

    // Mock ImgBB upload response
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock.fn(async () => ({
      ok: true,
      json: async () => ({
        success: true,
        data: { url: 'https://i.ibb.co/mock/avatar.png', display_url: 'https://i.ibb.co/mock/avatar.png' },
      }),
    }));

    try {
      const avatarRes = await agent
        .post('/api/v1/users/me/avatar')
        .attach('avatar', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
          filename: 'avatar.png',
          contentType: 'image/png',
        });
      assert.equal(avatarRes.status, 200);
      assert.equal(avatarRes.body.data.user.avatarUrl, 'https://i.ibb.co/mock/avatar.png');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('serves unauthenticated /settings/public and /doctors/public/:id', async () => {
    const pubSettings = await request(app).get('/api/v1/settings/public');
    assert.equal(pubSettings.status, 200);
    assert.equal(pubSettings.body.data.settings.currencyCode, 'USD');
    assert.equal(pubSettings.body.data.settings.stripeEnabled, false);

    const passwordHash = await bcrypt.hash('DocPass123!', 10);
    const docUser = await User.create({
      fullName: 'Dr. Ayesha Rahman',
      email: 'ayesha@medicare.test',
      passwordHash,
      role: ROLES.DOCTOR,
      avatarUrl: 'https://i.ibb.co/mock/ayesha.png',
      isActive: true,
    });
    const dept = await Department.create({
      code: 'CARD',
      name: 'Cardiology',
      isActive: true,
    });
    const profile = await DoctorProfile.create({
      userId: docUser._id,
      departmentId: dept._id,
      specialization: 'Interventional Cardiology',
      licenseNumber: 'BMDC-9001',
      qualification: 'MBBS, FCPS',
      slotDurationMinutes: 20,
      isActive: true,
    });

    const docRes = await request(app).get(`/api/v1/doctors/public/${profile._id}`);
    assert.equal(docRes.status, 200);
    assert.equal(docRes.body.data.doctor.fullName, 'Dr. Ayesha Rahman');
    assert.equal(docRes.body.data.doctor.avatarUrl, 'https://i.ibb.co/mock/ayesha.png');
  });
});
