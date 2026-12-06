import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { Counter } from '../models/Counter.js';
import { Patient } from '../models/Patient.js';
import { User } from '../models/User.js';
import { ROLES } from '../utils/constants.js';

/**
 * Idempotent synthetic Patient seed script for Module 2 verification.
 * Checks existing seed users and patients by MRN/userId before inserting
 * so repeated runs never create duplicate accounts or patient records.
 */
export async function seedDevPatients({ skipConnection = false } = {}) {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development dummy patient seed script cannot run in production.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  const [receptionistUser, doctorUser, nurseUser, patientPortalUser] = await Promise.all([
    User.findOne({ email: 'receptionist@medicare.local' }).lean(),
    User.findOne({ email: 'doctor@medicare.local' }).lean(),
    User.findOne({ email: 'nurse@medicare.local' }).lean(),
    User.findOne({ email: 'patient@medicare.local' }).lean(),
  ]);

  const fallbackActor =
    receptionistUser ||
    (await User.findOne({ role: ROLES.SUPER_ADMIN }).lean());

  if (!fallbackActor) {
    throw new Error('Run "npm run seed" first to provision base staff and portal users.');
  }

  const assignedClinicians = [doctorUser?._id, nurseUser?._id].filter(Boolean);

  const syntheticPatients = [
    {
      mrn: 'MRN-2026-0001',
      userId: patientPortalUser ? patientPortalUser._id : null,
      firstName: 'Tariq',
      lastName: 'Hasan',
      dateOfBirth: new Date('1991-05-14T00:00:00.000Z'),
      gender: 'male',
      bloodGroup: 'O+',
      phone: '+1-555-0142',
      email: 'patient@medicare.local',
      address: {
        line1: '214 Cedar Park Ave',
        city: 'Springfield',
        state: 'IL',
        postalCode: '62701',
      },
      emergencyContact: {
        name: 'Amina Hasan',
        relationship: 'Spouse',
        phone: '+1-555-0149',
      },
      allergies: [
        {
          substance: 'Penicillin',
          reaction: 'Mild rash',
          severity: 'mild',
        },
      ],
      chronicConditions: ['Seasonal allergic rhinitis'],
      assignedClinicianIds: assignedClinicians,
      registeredBy: fallbackActor._id,
      isActive: true,
    },
    {
      mrn: 'MRN-2026-0002',
      userId: null,
      firstName: 'Sara',
      lastName: 'Ali',
      dateOfBirth: new Date('1987-11-23T00:00:00.000Z'),
      gender: 'female',
      bloodGroup: 'A+',
      phone: '+1-555-0188',
      email: 'sara.ali.synthetic@medicare.local',
      address: {
        line1: '89 Oakridge Terrace',
        city: 'Springfield',
        state: 'IL',
        postalCode: '62704',
      },
      emergencyContact: {
        name: 'Imran Ali',
        relationship: 'Brother',
        phone: '+1-555-0190',
      },
      allergies: [],
      chronicConditions: [],
      // Intentionally unassigned to verify Module 2 deny-by-default clinical access
      assignedClinicianIds: [],
      registeredBy: fallbackActor._id,
      isActive: true,
    },
  ];

  let insertedCount = 0;

  for (const entry of syntheticPatients) {
    const existingByMrn = await Patient.findOne({ mrn: entry.mrn }).lean();
    if (existingByMrn) {
      continue;
    }

    if (entry.userId) {
      const existingByUser = await Patient.findOne({ userId: entry.userId }).lean();
      if (existingByUser) {
        continue;
      }
    }

    await Patient.create(entry);
    insertedCount += 1;
  }

  // Advance Counter cleanly so future API registrations start at MRN-2026-0003+
  await Counter.findOneAndUpdate(
    { key: 'MRN-2026' },
    { $max: { seq: 2 } },
    { upsert: true, new: true }
  );

  const summary = {
    insertedCount,
    skippedCount: syntheticPatients.length - insertedCount,
  };

  if (!skipConnection) {
    console.log(
      `Patient seed complete (inserted ${summary.insertedCount}, skipped ${summary.skippedCount} existing synthetic records).`
    );
    await disconnectDB();
  }

  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDevPatients().catch(async (err) => {
    console.error('Patient seed failed:', err.message);
    await disconnectDB();
    process.exit(1);
  });
}
