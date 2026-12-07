import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { Department } from '../models/Department.js';
import { DoctorProfile } from '../models/DoctorProfile.js';
import { User } from '../models/User.js';
import { ROLES } from '../utils/constants.js';

const DEFAULT_WEEKLY_SCHEDULE = [
  { dayOfWeek: 1, startTime: '09:00', endTime: '13:00', isAvailable: true },
  { dayOfWeek: 2, startTime: '09:00', endTime: '13:00', isAvailable: true },
  { dayOfWeek: 3, startTime: '14:00', endTime: '18:00', isAvailable: true },
  { dayOfWeek: 4, startTime: '09:00', endTime: '13:00', isAvailable: true },
];

/**
 * Idempotent synthetic DoctorProfile seed script.
 * Execution order:
 *   1. npm run seed
 *   2. npm run seed:departments
 *   3. npm run seed:doctors
 *
 * Strictly looks up existing User (`doctor@medicare.local`, role `doctor`) and
 * Department (`CARD`) without creating or modifying User accounts.
 */
export async function seedDevDoctors({ skipConnection = false } = {}) {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development dummy doctor seed script cannot run in production.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  try {
    const doctorUser = await User.findOne({
      email: 'doctor@medicare.local',
      role: ROLES.DOCTOR,
    }).lean();

    if (!doctorUser) {
      throw new Error(
        'Prerequisite missing: doctor@medicare.local with role "doctor" not found. Run "npm run seed" first.'
      );
    }

    const cardDepartment = await Department.findOne({ code: 'CARD' }).lean();
    if (!cardDepartment) {
      throw new Error(
        'Prerequisite missing: Department "CARD" not found. Run "npm run seed:departments" first.'
      );
    }

    const existing = await DoctorProfile.findOne({ userId: doctorUser._id }).lean();
    if (existing) {
      if (!skipConnection) {
        console.log('Doctor seed complete (inserted 0, skipped 1 existing record).');
      }
      return { insertedCount: 0, skippedCount: 1 };
    }

    await DoctorProfile.findOneAndUpdate(
      { userId: doctorUser._id },
      {
        $setOnInsert: {
          userId: doctorUser._id,
          departmentId: cardDepartment._id,
          specialization: 'Cardiologist',
          licenseNumber: 'BMDC-CARD-1001',
          qualification: 'MBBS, MD (Cardiology)',
          consultationServiceId: null,
          slotDurationMinutes: 20,
          weeklySchedule: DEFAULT_WEEKLY_SCHEDULE,
          bio: 'Senior consultant specializing in preventive and interventional cardiology.',
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );

    if (!skipConnection) {
      console.log('Doctor seed complete (inserted 1, skipped 0 existing records).');
    }
    return { insertedCount: 1, skippedCount: 0 };
  } finally {
    if (!skipConnection) {
      await disconnectDB();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDevDoctors().catch(async (err) => {
    console.error('Doctor seed failed:', err.message);
    await disconnectDB();
    process.exit(1);
  });
}
