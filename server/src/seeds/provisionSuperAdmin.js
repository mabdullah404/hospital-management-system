import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { ROLES } from '../utils/constants.js';
import { PRIMARY_SUPER_ADMIN_EMAIL } from '../utils/primarySuperAdmin.js';

const DUPLICATE_KEY_ERROR = 11000;

function assertExistingPrimaryAdmin(user) {
  if (!user) {
    throw new Error('Primary Super Admin provisioning did not produce an account.');
  }
  if (user.role !== ROLES.SUPER_ADMIN) {
    throw new Error('SUPER_ADMIN_EMAIL is already assigned to a non-Super Admin role.');
  }
  if (!user.isActive) {
    throw new Error('The configured Super Admin account is inactive; reactivate it through user management.');
  }
}

export async function provisionPrimarySuperAdmin({ skipConnection = false } = {}) {
  const env = getEnv();
  if (!env.isProd) {
    throw new Error('Primary Super Admin provisioning is available only in production.');
  }

  const email = (process.env.SUPER_ADMIN_EMAIL || PRIMARY_SUPER_ADMIN_EMAIL).trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || '';
  if (email !== PRIMARY_SUPER_ADMIN_EMAIL) {
    throw new Error('SUPER_ADMIN_EMAIL must match the configured primary Super Admin account.');
  }
  if (password.length < 8) {
    throw new Error('SUPER_ADMIN_PASSWORD is required and must be at least 8 characters.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  try {
    const additionalSuperAdmin = await User.findOne({
      role: ROLES.SUPER_ADMIN,
      email: { $ne: email },
    })
      .select('email')
      .lean();
    if (additionalSuperAdmin) {
      throw new Error('Another Super Admin account exists; resolve it before provisioning the primary account.');
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      assertExistingPrimaryAdmin(existing);
      return { created: false };
    }

    const passwordHash = await bcrypt.hash(password, 12);
    let account;
    try {
      account = await User.findOneAndUpdate(
        { email },
        {
          $setOnInsert: {
            fullName: 'Primary Super Admin',
            email,
            passwordHash,
            role: ROLES.SUPER_ADMIN,
            isActive: true,
            tokenVersion: 0,
          },
        },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
      ).lean();
    } catch (error) {
      if (error.code !== DUPLICATE_KEY_ERROR) {
        throw error;
      }
      account = await User.findOne({ email }).lean();
      if (!account) {
        throw error;
      }
      assertExistingPrimaryAdmin(account);
      return { created: false };
    }

    assertExistingPrimaryAdmin(account);
    return { created: true };
  } finally {
    if (!skipConnection) {
      await disconnectDB();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  provisionPrimarySuperAdmin()
    .then(({ created }) => {
      console.log(
        created
          ? 'Primary Super Admin provisioned.'
          : 'Primary Super Admin already exists; no account changes were made.'
      );
    })
    .catch(async (err) => {
      console.error('Super Admin provisioning failed:', err.message);
      await disconnectDB();
      process.exit(1);
    });
}
