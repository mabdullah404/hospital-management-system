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
      phone: '+8801711005001',
      email: 'patient@medicare.local',
      address: {
        line1: 'বাড়ি ১২, রোড ৪',
        city: 'ধানমন্ডি',
        state: 'ঢাকা',
        postalCode: '১২০৯',
      },
      emergencyContact: {
        name: 'আমিনা হাসান',
        relationship: 'সঙ্গী',
        phone: '+8801711005010',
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

  const extraPatientUsers = await User.find({
    email: {
      $in: [
        'saria.patient@medicare.local',
        'imran.patient@medicare.local',
        'nafisa.patient@medicare.local',
      ],
    },
  }).lean();

  const extraProfiles = [
    {
      mrn: 'MRN-2026-0003',
      email: 'saria.patient@medicare.local',
      firstName: 'সারিয়া',
      lastName: 'আক্তার',
      dateOfBirth: new Date('1995-03-18T00:00:00.000Z'),
      gender: 'female',
      bloodGroup: 'B+',
      phone: '+8801711005002',
      line1: 'বাড়ি ২২, রোড ৭',
      city: 'উত্তরা',
      state: 'ঢাকা',
      postalCode: '১২৩০',
      emergencyName: 'তানভির খান',
      emergencyRelationship: 'ভাই',
      emergencyPhone: '+8801711005020',
    },
    {
      mrn: 'MRN-2026-0004',
      email: 'imran.patient@medicare.local',
      firstName: 'ইমরান',
      lastName: 'হোসেন',
      dateOfBirth: new Date('1983-07-09T00:00:00.000Z'),
      gender: 'male',
      bloodGroup: 'AB+',
      phone: '+8801711005003',
      line1: 'বাড়ি ৯, রোড ২',
      city: 'চট্টগ্রাম',
      state: 'চট্টগ্রাম',
      postalCode: '৪০০০',
      emergencyName: 'রুমানা হোসেন',
      emergencyRelationship: 'স্ত্রী',
      emergencyPhone: '+8801711005021',
    },
    {
      mrn: 'MRN-2026-0005',
      email: 'nafisa.patient@medicare.local',
      firstName: 'নাফিসা',
      lastName: 'ইসলাম',
      dateOfBirth: new Date('2001-12-02T00:00:00.000Z'),
      gender: 'female',
      bloodGroup: 'A-',
      phone: '+8801711005004',
      line1: 'বাড়ি ৪১, রোড ১১',
      city: 'সিলেট',
      state: 'সিলেট',
      postalCode: '৩১০০',
      emergencyName: 'সাইফুল ইসলাম',
      emergencyRelationship: 'পিতা',
      emergencyPhone: '+8801711005022',
    },
  ];

  for (const profile of extraProfiles) {
    const user = extraPatientUsers.find((entry) => entry.email === profile.email);
    if (!user) continue;
    syntheticPatients.push({
      mrn: profile.mrn,
      userId: user._id,
      firstName: profile.firstName,
      lastName: profile.lastName,
      dateOfBirth: profile.dateOfBirth,
      gender: profile.gender,
      bloodGroup: profile.bloodGroup,
      phone: profile.phone,
      email: profile.email,
      address: { line1: profile.line1, city: profile.city, state: profile.state, postalCode: profile.postalCode },
      emergencyContact: { name: profile.emergencyName, relationship: profile.emergencyRelationship, phone: profile.emergencyPhone },
      allergies: [],
      chronicConditions: [],
      assignedClinicianIds: assignedClinicians,
      registeredBy: fallbackActor._id,
      isActive: true,
    });
  }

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
    { $max: { seq: syntheticPatients.length } },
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
