import bcrypt from 'bcryptjs';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.js';
import { ROLES } from '../utils/constants.js';

const DEV_USERS = [
  { fullName: 'Super Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN },
  { fullName: 'Dr. Ayesha Rahman', email: 'doctor@medicare.local', role: ROLES.DOCTOR },
  { fullName: 'Sarah Karim', email: 'nurse@medicare.local', role: ROLES.NURSE },
  { fullName: 'Rafi Ahmed', email: 'receptionist@medicare.local', role: ROLES.RECEPTIONIST },
  { fullName: 'Nadia Chowdhury', email: 'accountant@medicare.local', role: ROLES.ACCOUNTANT },
  { fullName: 'Tariq Hasan', email: 'patient@medicare.local', role: ROLES.PATIENT },
];

async function seedDevUsers() {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development dummy seed script cannot run in production.');
  }

  await connectDB(env.mongoUri);
  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || 'MediCare@2026';
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  for (const entry of DEV_USERS) {
    await User.findOneAndUpdate(
      { email: entry.email },
      {
        $setOnInsert: {
          fullName: entry.fullName,
          email: entry.email,
          passwordHash,
          role: entry.role,
          isActive: true,
          tokenVersion: 0,
        },
      },
      { upsert: true, new: true }
    );
  }

  console.log(`Seeded ${DEV_USERS.length} synthetic development user accounts.`);
  await disconnectDB();
}

seedDevUsers().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await disconnectDB();
  process.exit(1);
});
