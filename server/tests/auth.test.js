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
import { requestPasswordReset, resetUserPassword } from '../src/services/auth.service.js';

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

describe('MediCare HMS Auth, HTTP-Only Cookies, Validation & RBAC', () => {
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

  it('GET /api/v1/health returns 200 and uniform envelope', async () => {
    const res = await request(app).get('/api/v1/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, 'ok');
    assert.ok(res.headers['x-request-id']);
  });

  it('registers a patient with HttpOnly cookie and strips/rejects role escalation', async () => {
    const escalationRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Hacker User',
      email: 'hacker@medicare.local',
      password: 'Password123',
      role: 'super_admin',
    });
    assert.equal(escalationRes.status, 400);
    assert.equal(escalationRes.body.success, false);
    assert.equal(escalationRes.body.error.code, 'BAD_REQUEST');

    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Tariq Hasan',
      email: 'tariq@medicare.local',
      password: 'Password123',
      phone: '+1-555-0199',
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.role, ROLES.PATIENT);
    assert.equal(res.body.data.user.passwordHash, undefined);
    assert.equal(res.body.data.token, undefined);

    const setCookie = res.headers['set-cookie']?.[0] || '';
    assert.match(setCookie, /medicare_token=/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Tariq Clone',
      email: 'tariq@medicare.local',
      password: 'Password123',
    });
    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.body.error.code, 'CONFLICT');
  });

  it('rejects malformed payloads and NoSQL operator injection attempts', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: { $gt: '' },
        password: 'Password123',
      });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'BAD_REQUEST');
    assert.ok(Array.isArray(res.body.error.details));
  });

  it('logs in active users, blocks wrong passwords and deactivated accounts, and supports /me and /logout', async () => {
    await createSeededUser({
      fullName: 'Dr. Ayesha Rahman',
      email: 'doctor@medicare.local',
      role: ROLES.DOCTOR,
    });
    await createSeededUser({
      fullName: 'Inactive Nurse',
      email: 'inactive@medicare.local',
      role: ROLES.NURSE,
      isActive: false,
    });

    const badPass = await request(app).post('/api/v1/auth/login').send({
      email: 'doctor@medicare.local',
      password: 'WrongPassword1',
    });
    assert.equal(badPass.status, 401);

    const inactiveRes = await request(app).post('/api/v1/auth/login').send({
      email: 'inactive@medicare.local',
      password: 'Password123',
    });
    assert.equal(inactiveRes.status, 403);

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: 'doctor@medicare.local',
      password: 'Password123',
    });
    assert.equal(loginRes.status, 200);
    assert.equal(loginRes.body.data.user.role, ROLES.DOCTOR);

    const meRes = await agent.get('/api/v1/auth/me');
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.user.email, 'doctor@medicare.local');

    const staleCookie = loginRes.headers['set-cookie'][0].split(';')[0];
    const logoutRes = await agent.post('/api/v1/auth/logout');
    assert.equal(logoutRes.status, 200);

    const afterLogoutMe = await agent.get('/api/v1/auth/me');
    assert.equal(afterLogoutMe.status, 401);
    assert.equal(
      (await request(app).get('/api/v1/auth/me').set('Cookie', staleCookie)).status,
      401
    );
  });

  it('invalidates prior sessions immediately when password changes or user is deactivated', async () => {
    const user = await createSeededUser({
      fullName: 'Sarah Karim',
      email: 'nurse@medicare.local',
      role: ROLES.NURSE,
    });

    const oldAgent = request.agent(app);
    await oldAgent.post('/api/v1/auth/login').send({
      email: 'nurse@medicare.local',
      password: 'Password123',
    });

    // Capture the original session cookie before rotating password
    const originalMe = await oldAgent.get('/api/v1/auth/me');
    assert.equal(originalMe.status, 200);
    const staleCookieAgent = request.agent(app);
    const firstLogin = await staleCookieAgent.post('/api/v1/auth/login').send({
      email: 'nurse@medicare.local',
      password: 'Password123',
    });
    const staleCookie = firstLogin.headers['set-cookie'][0].split(';')[0];

    const changeRes = await oldAgent.patch('/api/v1/auth/change-password').send({
      currentPassword: 'Password123',
      newPassword: 'NewPassword456',
    });
    assert.equal(changeRes.status, 200);

    // New cookie works
    const freshMe = await oldAgent.get('/api/v1/auth/me');
    assert.equal(freshMe.status, 200);

    // Stale cookie from before password rotation is rejected due to tokenVersion mismatch
    const staleMe = await request(app).get('/api/v1/auth/me').set('Cookie', staleCookie);
    assert.equal(staleMe.status, 401);

    // Deactivating account invalidates active session immediately
    await User.findByIdAndUpdate(user._id, { isActive: false });
    const deactivatedMe = await oldAgent.get('/api/v1/auth/me');
    assert.equal(deactivatedMe.status, 401);
  });

  it('sends one-time reset links only when configured and invalidates the link and existing sessions after reset', async () => {
    const user = await createSeededUser({
      fullName: 'Reset Test',
      email: 'reset@medicare.local',
      role: ROLES.PATIENT,
    });
    const oldAgent = request.agent(app);
    await oldAgent.post('/api/v1/auth/login').send({
      email: user.email,
      password: 'Password123',
    });

    const previousSmtpEnv = Object.fromEntries(
      ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_SECURE']
        .map((key) => [key, process.env[key]])
    );
    let capturedResetUrl = '';
    try {
      Object.assign(process.env, {
        SMTP_HOST: 'smtp.example.test',
        SMTP_PORT: '587',
        SMTP_USER: 'mailer@example.test',
        SMTP_PASSWORD: 'test-only-mail-password',
        SMTP_FROM: 'MediCare HMS <no-reply@example.test>',
        SMTP_SECURE: 'false',
      });

      const requestResult = await requestPasswordReset(
        { email: user.email },
        async ({ to, resetUrl }) => {
          assert.equal(to, user.email);
          capturedResetUrl = resetUrl;
        }
      );
      assert.deepEqual(requestResult, { requested: true });
      let unknownEmailSent = false;
      assert.deepEqual(
        await requestPasswordReset(
          { email: 'unknown@medicare.local' },
          async () => {
            unknownEmailSent = true;
          }
        ),
        { requested: true }
      );
      assert.equal(unknownEmailSent, false);

      const token = new URL(capturedResetUrl).searchParams.get('token');
      assert.ok(token);
      const withToken = await User.findById(user._id).select('+passwordResetTokenHash');
      assert.notEqual(withToken.passwordResetTokenHash, token);

      await resetUserPassword({ token, newPassword: 'NewPassword456' });
      assert.equal((await oldAgent.get('/api/v1/auth/me')).status, 401);
      await assert.rejects(
        resetUserPassword({ token, newPassword: 'AnotherPassword789' }),
        /অকার্যকর বা মেয়াদোত্তীর্ণ/
      );

      const newLogin = await request(app).post('/api/v1/auth/login').send({
        email: user.email,
        password: 'NewPassword456',
      });
      assert.equal(newLogin.status, 200);
    } finally {
      for (const [key, value] of Object.entries(previousSmtpEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it('does not expose account existence when reset email is not configured', async () => {
    const previousSmtpEnv = Object.fromEntries(
      ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'SMTP_SECURE']
        .map((key) => [key, process.env[key]])
    );
    for (const key of Object.keys(previousSmtpEnv)) delete process.env[key];
    try {
      const res = await request(app).post('/api/v1/auth/forgot-password').send({
        email: 'unknown@medicare.local',
      });
      assert.equal(res.status, 503);
      assert.doesNotMatch(JSON.stringify(res.body), /unknown@medicare\.local/);
    } finally {
      for (const [key, value] of Object.entries(previousSmtpEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it('allows safe profile updates on /users/me and blocks role mutation', async () => {
    await createSeededUser({
      fullName: 'Rafi Ahmed',
      email: 'receptionist@medicare.local',
      role: ROLES.RECEPTIONIST,
    });

    const agent = request.agent(app);
    await agent.post('/api/v1/auth/login').send({
      email: 'receptionist@medicare.local',
      password: 'Password123',
    });

    const blockedRoleUpdate = await agent.patch('/api/v1/users/me').send({
      fullName: 'Rafi Admin',
      role: ROLES.SUPER_ADMIN,
    });
    assert.equal(blockedRoleUpdate.status, 400);

    const validUpdate = await agent.patch('/api/v1/users/me').send({
      fullName: 'Rafi Ahmed Updated',
      phone: '+1-555-0144',
    });
    assert.equal(validUpdate.status, 200);
    assert.equal(validUpdate.body.data.user.fullName, 'Rafi Ahmed Updated');
    assert.equal(validUpdate.body.data.user.role, ROLES.RECEPTIONIST);
  });

  it('enforces least-privilege RBAC across all 6 roles on protected routes', async () => {
    const roleAccounts = [
      { role: ROLES.SUPER_ADMIN, email: 'admin@medicare.local', allowed: '/admin', denied: ['/clinical', '/front-desk', '/finance', '/patient'] },
      { role: ROLES.DOCTOR, email: 'doctor@medicare.local', allowed: '/clinical', denied: ['/admin', '/front-desk', '/finance', '/patient'] },
      { role: ROLES.NURSE, email: 'nurse@medicare.local', allowed: '/clinical', denied: ['/admin', '/front-desk', '/finance', '/patient'] },
      { role: ROLES.RECEPTIONIST, email: 'recep@medicare.local', allowed: '/front-desk', denied: ['/admin', '/clinical', '/finance', '/patient'] },
      { role: ROLES.ACCOUNTANT, email: 'acct@medicare.local', allowed: '/finance', denied: ['/admin', '/clinical', '/front-desk', '/patient'] },
      { role: ROLES.PATIENT, email: 'patient@medicare.local', allowed: '/patient', denied: ['/admin', '/clinical', '/front-desk', '/finance'] },
    ];

    // Unauthenticated call must fail with 401
    const unauth = await request(app).get('/api/v1/protected/dashboard');
    assert.equal(unauth.status, 401);

    for (const account of roleAccounts) {
      await createSeededUser({
        fullName: `User ${account.role}`,
        email: account.email,
        role: account.role,
      });

      const agent = request.agent(app);
      const login = await agent.post('/api/v1/auth/login').send({
        email: account.email,
        password: 'Password123',
      });
      assert.equal(login.status, 200);

      const dashRes = await agent.get('/api/v1/protected/dashboard');
      assert.equal(dashRes.status, 200);
      assert.equal(dashRes.body.data.role, account.role);

      const allowedRes = await agent.get(`/api/v1/protected${account.allowed}`);
      assert.equal(allowedRes.status, 200);

      for (const deniedPath of account.denied) {
        const deniedRes = await agent.get(`/api/v1/protected${deniedPath}`);
        assert.equal(
          deniedRes.status,
          403,
          `Expected 403 for ${account.role} accessing ${deniedPath}, got ${deniedRes.status}`
        );
      }
    }

    const unknownRes = await request(app).get('/api/v1/does-not-exist');
    assert.equal(unknownRes.status, 404);
    assert.equal(unknownRes.body.error.code, 'NOT_FOUND');
    assert.ok(unknownRes.body.requestId);
  });

  it('creates linked Patient MRN record on self-registration, supports /patients/me & subsequent login, and rejects invalid payloads', async () => {
    const invalidRes = await request(app).post('/api/v1/auth/register').send({
      fullName: 'A',
      email: 'not-an-email',
      password: 'short',
    });
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidRes.body.error.code, 'BAD_REQUEST');

    const agent = request.agent(app);
    const regRes = await agent.post('/api/v1/auth/register').send({
      fullName: 'SelfReg Patient',
      email: 'selfreg@medicare.local',
      password: 'Password123',
      phone: '+8801711223344',
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.body.data.user.role, ROLES.PATIENT);

    const mePatientRes = await agent.get('/api/v1/patients/me');
    assert.equal(mePatientRes.status, 200);
    assert.match(mePatientRes.body.data.patient.mrn, /^MRN-\d{4}-\d{4}$/);
    assert.equal(mePatientRes.body.data.patient.userId, regRes.body.data.user.id);

    await agent.post('/api/v1/auth/logout');
    const loginAgent = request.agent(app);
    const loginRes = await loginAgent.post('/api/v1/auth/login').send({
      email: 'selfreg@medicare.local',
      password: 'Password123',
    });
    assert.equal(loginRes.status, 200);
    const loginCookie = loginRes.headers['set-cookie']?.[0] || '';
    assert.match(loginCookie, /medicare_token=/);
    assert.match(loginCookie, /HttpOnly/i);
  });
});
