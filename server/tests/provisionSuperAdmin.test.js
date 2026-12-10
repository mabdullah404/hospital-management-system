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
import { provisionPrimarySuperAdmin } from '../src/seeds/provisionSuperAdmin.js';
import { resetPrimarySuperAdminPassword } from '../src/seeds/resetSuperAdminPassword.js';
import { ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;

const productionEnv = {
  NODE_ENV: 'production',
  MONGO_URI: 'mongodb://127.0.0.1:27017/provision-test',
  JWT_SECRET: 'test-production-jwt-secret-with-more-than-32-characters',
  CLIENT_URL: 'https://medicare.example.test',
  GEMINI_API_KEY: 'test-gemini-key',
  SUPER_ADMIN_EMAIL: 'mabdullah539629@gmail.com',
};

async function withProductionEnv(callback) {
  const previous = {};
  for (const key of [...Object.keys(productionEnv), 'SUPER_ADMIN_PASSWORD']) {
    previous[key] = process.env[key];
  }
  Object.assign(process.env, productionEnv);
  try {
    return await callback();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

describe('Explicit Super Admin provisioning', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('hashes the initial password, preserves it on repeat, and grants the admin route', async () => {
    const initialPassword = 'PrimaryTest#9274';
    const first = await withProductionEnv(async () => {
      process.env.SUPER_ADMIN_PASSWORD = initialPassword;
      return provisionPrimarySuperAdmin({ skipConnection: true });
    });
    assert.deepEqual(first, { created: true });

    const account = await User.findOne({
      email: productionEnv.SUPER_ADMIN_EMAIL,
    }).select('+passwordHash');
    assert.equal(account.role, ROLES.SUPER_ADMIN);
    assert.notEqual(account.passwordHash, initialPassword);
    assert.equal(await bcrypt.compare(initialPassword, account.passwordHash), true);

    const originalHash = account.passwordHash;
    const second = await withProductionEnv(async () => {
      process.env.SUPER_ADMIN_PASSWORD = 'ChangedButMustNotReset#9274';
      return provisionPrimarySuperAdmin({ skipConnection: true });
    });
    assert.deepEqual(second, { created: false });
    assert.equal(
      (await User.findOne({ email: productionEnv.SUPER_ADMIN_EMAIL }).select('+passwordHash'))
        .passwordHash,
      originalHash
    );

    const agent = request.agent(app);
    const login = await agent.post('/api/v1/auth/login').send({
      email: productionEnv.SUPER_ADMIN_EMAIL,
      password: initialPassword,
    });
    assert.equal(login.status, 200);
    assert.equal(login.body.data.user.role, ROLES.SUPER_ADMIN);
    const adminDashboard = await agent.get('/api/v1/protected/admin');
    assert.equal(adminDashboard.status, 200);
    assert.equal(adminDashboard.body.data.scope, 'system_governance');
  });

  it('resets the primary password only through the explicit reset workflow and invalidates old sessions', async () => {
    await withProductionEnv(async () => {
      process.env.SUPER_ADMIN_PASSWORD = 'InitialPassword#9274';
      await provisionPrimarySuperAdmin({ skipConnection: true });

      const oldAgent = request.agent(app);
      await oldAgent.post('/api/v1/auth/login').send({
        email: productionEnv.SUPER_ADMIN_EMAIL,
        password: 'InitialPassword#9274',
      });

      process.env.SUPER_ADMIN_PASSWORD = 'NewSecurePassword#9274';
      assert.deepEqual(await resetPrimarySuperAdminPassword({ skipConnection: true }), { reset: true });
      assert.equal((await oldAgent.get('/api/v1/auth/me')).status, 401);

      const account = await User.findOne({ email: productionEnv.SUPER_ADMIN_EMAIL }).select('+passwordHash');
      assert.equal(await bcrypt.compare('NewSecurePassword#9274', account.passwordHash), true);
      assert.equal(await bcrypt.compare('InitialPassword#9274', account.passwordHash), false);

      const newLogin = await request(app).post('/api/v1/auth/login').send({
        email: productionEnv.SUPER_ADMIN_EMAIL,
        password: 'NewSecurePassword#9274',
      });
      assert.equal(newLogin.status, 200);
      assert.equal(newLogin.body.data.user.role, ROLES.SUPER_ADMIN);
    });
  });

  it('refuses to take over the primary email when it belongs to another role', async () => {
    await User.create({
      fullName: 'Existing Doctor',
      email: productionEnv.SUPER_ADMIN_EMAIL,
      passwordHash: await bcrypt.hash('ExistingPassword#9274', 6),
      role: ROLES.DOCTOR,
      isActive: true,
    });

    await withProductionEnv(async () => {
      process.env.SUPER_ADMIN_PASSWORD = 'PrimaryTest#9274';
      await assert.rejects(
        provisionPrimarySuperAdmin({ skipConnection: true }),
        /already assigned to a non-Super Admin role/
      );
    });

    const unchanged = await User.findOne({ email: productionEnv.SUPER_ADMIN_EMAIL });
    assert.equal(unchanged.role, ROLES.DOCTOR);
  });

  it('rejects configuration that targets a different Super Admin email', async () => {
    await withProductionEnv(async () => {
      process.env.SUPER_ADMIN_EMAIL = 'other.admin@medicare.test';
      process.env.SUPER_ADMIN_PASSWORD = 'PrimaryTest#9274';
      await assert.rejects(
        provisionPrimarySuperAdmin({ skipConnection: true }),
        /must match the configured primary/
      );
    });
    assert.equal(await User.countDocuments({ role: ROLES.SUPER_ADMIN }), 0);
  });

  it('refuses to provision alongside another Super Admin account', async () => {
    await User.create({
      fullName: 'Additional Admin',
      email: 'additional.admin@medicare.test',
      passwordHash: await bcrypt.hash('ExistingPassword#9274', 6),
      role: ROLES.SUPER_ADMIN,
      isActive: true,
    });

    await withProductionEnv(async () => {
      process.env.SUPER_ADMIN_PASSWORD = 'PrimaryTest#9274';
      await assert.rejects(
        provisionPrimarySuperAdmin({ skipConnection: true }),
        /Another Super Admin account exists/
      );
    });

    assert.equal(await User.countDocuments({ email: productionEnv.SUPER_ADMIN_EMAIL }), 0);
  });
});
