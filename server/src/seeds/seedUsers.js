import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { ROLES } from '../utils/constants.js';
import { PRIMARY_SUPER_ADMIN_EMAIL } from '../utils/primarySuperAdmin.js';

const PRIMARY_SUPER_ADMIN = {
  fullName: 'M. Abdullah',
  email: PRIMARY_SUPER_ADMIN_EMAIL,
  role: ROLES.SUPER_ADMIN,
};

const LEGACY_DEMO_ADMIN_EMAILS = ['admin@medicare.local', 'nabila.admin@medicare.local'];

const DEV_USERS = [
  { fullName: 'ডা. আরিফ হাসান', email: 'doctor@medicare.local', role: ROLES.DOCTOR, phone: '+8801711001001' },
  { fullName: 'ডা. ফারিহা ইসলাম', email: 'farhana.cardiology@medicare.local', role: ROLES.DOCTOR, phone: '+8801711001002' },
  { fullName: 'ডা. মাহমুদুল হক', email: 'mahmud.orthopedic@medicare.local', role: ROLES.DOCTOR, phone: '+8801711001003' },
  { fullName: 'ডা. তাসনিম জাহান', email: 'tasnim.pediatrics@medicare.local', role: ROLES.DOCTOR, phone: '+8801711001004' },
  { fullName: 'সারা করিম', email: 'nurse@medicare.local', role: ROLES.NURSE, phone: '+8801711002001' },
  { fullName: 'নুসরাত জাহান', email: 'nusrat.nurse@medicare.local', role: ROLES.NURSE, phone: '+8801711002002' },
  { fullName: 'রাফি আহমেদ', email: 'receptionist@medicare.local', role: ROLES.RECEPTIONIST, phone: '+8801711003001' },
  { fullName: 'মেহরিন আক্তার', email: 'mehrin.reception@medicare.local', role: ROLES.RECEPTIONIST, phone: '+8801711003002' },
  { fullName: 'নাদিয়া চৌধুরী', email: 'accountant@medicare.local', role: ROLES.ACCOUNTANT, phone: '+8801711004001' },
  { fullName: 'সাকিব রহমান', email: 'sakib.accountant@medicare.local', role: ROLES.ACCOUNTANT, phone: '+8801711004002' },
  { fullName: 'তরিক হাসান', email: 'patient@medicare.local', role: ROLES.PATIENT, phone: '+8801711005001' },
  { fullName: 'সারিয়া আক্তার', email: 'saria.patient@medicare.local', role: ROLES.PATIENT, phone: '+8801711005002' },
  { fullName: 'ইমরান হোসেন', email: 'imran.patient@medicare.local', role: ROLES.PATIENT, phone: '+8801711005003' },
  { fullName: 'নাফিসা ইসলাম', email: 'nafisa.patient@medicare.local', role: ROLES.PATIENT, phone: '+8801711005004' },
];

export async function seedDevUsers({ skipConnection = false } = {}) {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development dummy seed script cannot run in production.');
  }

  const primaryPassword = process.env.SUPER_ADMIN_PASSWORD;
  const demoPassword = process.env.SEED_DEFAULT_PASSWORD;
  if (!primaryPassword || primaryPassword.length < 8) {
    throw new Error('SUPER_ADMIN_PASSWORD is required and must be at least 8 characters.');
  }
  if (!demoPassword || demoPassword.length < 8) {
    throw new Error('SEED_DEFAULT_PASSWORD is required and must be at least 8 characters.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  try {
    const existingPrimary = await User.findOne({ email: PRIMARY_SUPER_ADMIN.email }).lean();
    if (existingPrimary && existingPrimary.role !== ROLES.SUPER_ADMIN) {
      throw new Error('The configured primary Super Admin email is already assigned to another role.');
    }

    if (!existingPrimary) {
      const passwordHash = await bcrypt.hash(primaryPassword, 12);
      await User.findOneAndUpdate(
        { email: PRIMARY_SUPER_ADMIN.email },
        {
          $setOnInsert: {
            ...PRIMARY_SUPER_ADMIN,
            passwordHash,
            isActive: true,
            tokenVersion: 0,
          },
        },
        { upsert: true, new: true }
      );
    } else if (!existingPrimary.isActive) {
      await User.updateOne(
        { _id: existingPrimary._id, isActive: false },
        { $set: { isActive: true }, $inc: { tokenVersion: 1 } }
      );
    }

    await User.updateMany(
      {
        email: { $in: LEGACY_DEMO_ADMIN_EMAILS },
        role: ROLES.SUPER_ADMIN,
        isActive: true,
      },
      { $set: { isActive: false }, $inc: { tokenVersion: 1 } }
    );

    const additionalActiveSuperAdmin = await User.findOne({
      role: ROLES.SUPER_ADMIN,
      isActive: true,
      email: {
        $ne: PRIMARY_SUPER_ADMIN.email,
        $nin: LEGACY_DEMO_ADMIN_EMAILS,
      },
    })
      .select('email')
      .lean();
    if (additionalActiveSuperAdmin) {
      throw new Error('Another active Super Admin exists; resolve it before running the development seed.');
    }

    const demoPasswordHash = await bcrypt.hash(demoPassword, 12);
    for (const entry of DEV_USERS) {
      await User.findOneAndUpdate(
        { email: entry.email },
        {
          $setOnInsert: {
            ...entry,
            passwordHash: demoPasswordHash,
            isActive: true,
            tokenVersion: 0,
          },
        },
        { upsert: true, new: true }
      );
    }

    if (!skipConnection) {
      console.log(`Seeded primary Super Admin and ${DEV_USERS.length} synthetic non-admin accounts.`);
    }
    return { primaryAdminCreated: !existingPrimary, demoAccountsProcessed: DEV_USERS.length };
  } finally {
    if (!skipConnection) {
      await disconnectDB();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDevUsers().catch(async (err) => {
    console.error('Seed failed:', err.message);
    await disconnectDB();
    process.exit(1);
  });
}
