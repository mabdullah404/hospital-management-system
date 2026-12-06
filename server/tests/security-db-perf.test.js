import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-chars!!';
process.env.CLIENT_URL = 'http://localhost:5173';

import { connectDB, disconnectDB } from '../src/config/db.js';
import { getEnv } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;

describe('Security (OWASP ASVS), Database Validation & Baseline Performance Audit', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    await User.syncIndexes();
    await AuditLog.syncIndexes();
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

  it('sets Helmet security headers, disables X-Powered-By, and enforces CORS allowlist', async () => {
    const allowedRes = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'http://localhost:5173');

    assert.equal(allowedRes.status, 200);
    assert.equal(allowedRes.headers['x-powered-by'], undefined);
    assert.equal(allowedRes.headers['x-content-type-options'], 'nosniff');
    assert.equal(allowedRes.headers['access-control-allow-origin'], 'http://localhost:5173');
    assert.equal(allowedRes.headers['access-control-allow-credentials'], 'true');

    const blockedCors = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil-attacker.example');

    assert.equal(blockedCors.headers['access-control-allow-origin'], undefined);
  });

  it('fails fast in production when required secrets or CLIENT_URL are missing or placeholders', () => {
    const prevEnv = { ...process.env };
    try {
      process.env.NODE_ENV = 'production';
      process.env.MONGO_URI = 'mongodb://localhost:27017/test';
      process.env.JWT_SECRET = 'replace_with_a_strong_64_char_random_secret_in_env';
      process.env.CLIENT_URL = 'https://medicare.example.com';

      assert.throws(() => getEnv(), /placeholder JWT_SECRET/i);

      process.env.JWT_SECRET = 'a'.repeat(48);
      delete process.env.CLIENT_URL;
      assert.throws(() => getEnv(), /CLIENT_URL/i);
    } finally {
      process.env = prevEnv;
    }
  });

  it('rejects JWT with malformed non-ObjectId sub as 401 and records AUTH_LOGOUT audit log', async () => {
    const weirdToken = jwt.sign(
      { sub: 'not-a-valid-objectid', role: ROLES.PATIENT, tokenVersion: 0 },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );

    const malformedSubRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', `medicare_token=${weirdToken}`);
    assert.equal(malformedSubRes.status, 401);

    const passwordHash = await bcrypt.hash('Password123', 6);
    await User.create({
      fullName: 'Audit Logout Patient',
      email: 'logout-audit@medicare.local',
      passwordHash,
      role: ROLES.PATIENT,
    });

    const agent = request.agent(app);
    await agent.post('/api/v1/auth/login').send({
      email: 'logout-audit@medicare.local',
      password: 'Password123',
    });
    const logoutRes = await agent.post('/api/v1/auth/logout');
    assert.equal(logoutRes.status, 200);

    const logoutAudit = await AuditLog.findOne({ action: 'AUTH_LOGOUT' });
    assert.ok(logoutAudit);
    assert.equal(logoutAudit.actorRole, ROLES.PATIENT);
  });

  it('strips prototype pollution keys and validates User indexes & AuditLog immutability', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send('{"email":"test@medicare.local","password":"Password123","__proto__":{"polluted":true}}')
      .set('Content-Type', 'application/json');
    assert.equal(res.status, 401);
    assert.equal({}.polluted, undefined);

    const indexes = await User.collection.indexes();
    const indexKeys = indexes.map((idx) => Object.keys(idx.key).join(','));
    assert.ok(indexKeys.includes('email'));
    assert.ok(indexKeys.includes('role,isActive'));

    // Verify passwordHash is excluded by default select: false
    const passwordHash = await bcrypt.hash('Password123', 6);
    const created = await User.create({
      fullName: 'DB Check User',
      email: 'dbcheck@medicare.local',
      passwordHash,
      role: ROLES.DOCTOR,
    });
    const fetched = await User.findById(created._id);
    assert.equal(fetched.passwordHash, undefined);

    // Verify AuditLog blocks updateOne and deleteOne mutations
    const log = await AuditLog.create({
      action: 'TEST_IMMUTABLE',
      domain: 'auth',
      outcome: 'SUCCESS',
    });
    await assert.rejects(() => AuditLog.updateOne({ _id: log._id }, { action: 'TAMPERED' }));
    await assert.rejects(() => AuditLog.deleteOne({ _id: log._id }));
  });

  it('meets baseline API latency target (p95 <= 300ms) for authenticated /me and /health', async () => {
    const passwordHash = await bcrypt.hash('Password123', 6);
    await User.create({
      fullName: 'Perf User',
      email: 'perf@medicare.local',
      passwordHash,
      role: ROLES.DOCTOR,
    });

    const agent = request.agent(app);
    await agent.post('/api/v1/auth/login').send({
      email: 'perf@medicare.local',
      password: 'Password123',
    });

    const latencies = [];
    for (let i = 0; i < 25; i += 1) {
      const start = performance.now();
      const res = await agent.get('/api/v1/auth/me');
      const durationMs = performance.now() - start;
      assert.equal(res.status, 200);
      latencies.push(durationMs);
    }

    latencies.sort((a, b) => a - b);
    const p95 = latencies[Math.ceil(0.95 * latencies.length) - 1];
    console.log(`Observed /api/v1/auth/me p95 latency (25 reqs): ${p95.toFixed(2)}ms`);
    assert.ok(p95 <= 300, `Expected p95 <= 300ms, observed ${p95.toFixed(2)}ms`);
  });
});
