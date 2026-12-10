import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { ROLES } from '../utils/constants.js';
import { PRIMARY_SUPER_ADMIN_EMAIL } from '../utils/primarySuperAdmin.js';

export async function resetPrimarySuperAdminPassword({ skipConnection = false } = {}) {
  const env = getEnv();
  if (!env.isProd) {
    throw new Error('Primary Super Admin password reset is available only in production.');
  }

  const password = process.env.SUPER_ADMIN_PASSWORD || '';
  if (
    password.length < 8 ||
    password.length > 128 ||
    !/[A-Za-z]/.test(password) ||
    !/\d/.test(password)
  ) {
    throw new Error('SUPER_ADMIN_PASSWORD must be 8-128 characters and contain a letter and a number.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  try {
    const additionalSuperAdmin = await User.findOne({
      role: ROLES.SUPER_ADMIN,
      email: { $ne: PRIMARY_SUPER_ADMIN_EMAIL },
    })
      .select('email')
      .lean();
    if (additionalSuperAdmin) {
      throw new Error('Another Super Admin account exists; resolve it before resetting the primary password.');
    }

    const user = await User.findOne({ email: PRIMARY_SUPER_ADMIN_EMAIL }).select('+passwordHash');
    if (!user || user.role !== ROLES.SUPER_ADMIN) {
      throw new Error('The primary Super Admin account is missing or has an invalid role; provision it first.');
    }
    if (!user.isActive) {
      throw new Error('The primary Super Admin account is inactive; reactivate it before resetting its password.');
    }

    user.passwordHash = await bcrypt.hash(password, 12);
    user.tokenVersion += 1;
    await user.save();
    return { reset: true };
  } finally {
    if (!skipConnection) {
      await disconnectDB();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  resetPrimarySuperAdminPassword()
    .then(() => {
      console.log('Primary Super Admin password reset; active sessions invalidated.');
    })
    .catch(async (err) => {
      console.error('Super Admin password reset failed:', err.message);
      await disconnectDB();
      process.exit(1);
    });
}
