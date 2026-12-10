import { after, before, describe, it } from 'node:test';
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
import { ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;

const productionEnv = {
  NODE_ENV: 'production',
  MONGO_URI: 'mongodb://127.0.0.1:27017/provision-test',
  JWT_SECRET: 'test-production-jwt-secret-with-more-than-32-characters',
  CLIENT_URL: 'https://medicare.example.test',
  GEMINI_API_KEY: 'test-gemini-key',
  SUPER_ADMIN_EMAIL: 'primary.admin@medicare.test',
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

  it('refuses to take over an email assigned to another role', async () => {
    await User.create({
      fullName: 'Existing Doctor',
      email: 'existing.doctor@medicare.test',
      passwordHash: await bcrypt.hash('ExistingPassword#9274', 6),
      role: ROLES.DOCTOR,
      isActive: true,
    });

    await withProductionEnv(async () => {
      process.env.SUPER_ADMIN_EMAIL = 'existing.doctor@medicare.test';
      process.env.SUPER_ADMIN_PASSWORD = 'PrimaryTest#9274';
      await assert.rejects(
        provisionPrimarySuperAdmin({ skipConnection: true }),
        /already assigned to a non-Super Admin role/
      );
    });

    const unchanged = await User.findOne({ email: 'existing.doctor@medicare.test' });
    assert.equal(unchanged.role, ROLES.DOCTOR);
  });
});
