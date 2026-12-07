import { pathToFileURL } from 'node:url';
import { getEnv } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { Appointment } from '../models/Appointment.js';
import { Counter } from '../models/Counter.js';
import { DoctorProfile } from '../models/DoctorProfile.js';
import { Patient } from '../models/Patient.js';
import { User } from '../models/User.js';
import { ROLES } from '../utils/constants.js';
import { addDaysToDateString, facilityLocalToUtcDate, getFacilityTimeZone, utcDateToFacilityLocal } from '../utils/timezone.js';

/**
 * Idempotent synthetic Appointment seed script.
 * Execution order:
 *   1. npm run seed
 *   2. npm run seed:patients
 *   3. npm run seed:departments
 *   4. npm run seed:doctors
 *   5. npm run seed:appointments
 *
 * Strictly uses existing Patient (`MRN-2026-0001`) and DoctorProfile (`doctor@medicare.local`)
 * without creating or modifying User, Patient, or DoctorProfile records.
 */
export async function seedDevAppointments({ skipConnection = false } = {}) {
  const env = getEnv();
  if (env.isProd) {
    throw new Error('Development dummy appointment seed script cannot run in production.');
  }

  if (!skipConnection) {
    await connectDB(env.mongoUri);
  }

  try {
    const existingSeeded = await Appointment.findOne({ appointmentNo: 'APT-2026-0001' }).lean();
    if (existingSeeded) {
      if (!skipConnection) {
        console.log('Appointment seed complete (inserted 0, skipped 1 existing record).');
      }
      return { insertedCount: 0, skippedCount: 1 };
    }

    const patient = await Patient.findOne({ mrn: 'MRN-2026-0001', isActive: true }).lean();
    if (!patient) {
      throw new Error(
        'Prerequisite missing: Patient "MRN-2026-0001" not found. Run "npm run seed:patients" first.'
      );
    }

    const doctorUser = await User.findOne({
      email: 'doctor@medicare.local',
      role: ROLES.DOCTOR,
      isActive: true,
    }).lean();
    if (!doctorUser) {
      throw new Error(
        'Prerequisite missing: active doctor@medicare.local not found. Run "npm run seed" first.'
      );
    }

    const doctorProfile = await DoctorProfile.findOne({
      userId: doctorUser._id,
      isActive: true,
    }).lean();
    if (!doctorProfile) {
      throw new Error(
        'Prerequisite missing: active DoctorProfile for doctor@medicare.local not found. Run "npm run seed:doctors" first.'
      );
    }

    const actor =
      (await User.findOne({ email: 'receptionist@medicare.local', isActive: true }).lean()) ||
      doctorUser;

    const timeZone = getFacilityTimeZone();
    const todayLocal = utcDateToFacilityLocal(new Date(), timeZone).dateStr;

    // Pick next available schedule day within the next 7 days
    let chosenSlot = null;
    for (let offset = 1; offset <= 7; offset += 1) {
      const candidateDate = addDaysToDateString(todayLocal, offset);
      const dayOfWeek = new Date(`${candidateDate}T00:00:00Z`).getUTCDay();
      const slotDef = (doctorProfile.weeklySchedule || []).find(
        (s) => s.dayOfWeek === dayOfWeek && s.isAvailable
      );
      if (slotDef) {
        const start = facilityLocalToUtcDate(candidateDate, slotDef.startTime, timeZone);
        const end = new Date(start.getTime() + doctorProfile.slotDurationMinutes * 60 * 1000);
        chosenSlot = { start, end };
        break;
      }
    }

    if (!chosenSlot) {
      const fallbackDate = addDaysToDateString(todayLocal, 1);
      const start = facilityLocalToUtcDate(fallbackDate, '09:00', timeZone);
      const end = new Date(start.getTime() + (doctorProfile.slotDurationMinutes || 20) * 60 * 1000);
      chosenSlot = { start, end };
    }

    await Appointment.findOneAndUpdate(
      { appointmentNo: 'APT-2026-0001' },
      {
        $setOnInsert: {
          appointmentNo: 'APT-2026-0001',
          patientId: patient._id,
          doctorId: doctorUser._id,
          departmentId: doctorProfile.departmentId,
          scheduledStart: chosenSlot.start,
          scheduledEnd: chosenSlot.end,
          visitType: 'new_consultation',
          reason: 'Routine cardiac consultation',
          intakePreScreenSummary: '',
          status: 'Scheduled',
          statusUpdatedAt: new Date(),
          statusUpdatedBy: actor._id,
          createdBy: actor._id,
        },
      },
      { upsert: true, new: true }
    );

    const year = new Date().getUTCFullYear();
    await Counter.findOneAndUpdate(
      { key: `APT-${year}` },
      { $max: { seq: 1 } },
      { upsert: true }
    );

    if (!skipConnection) {
      console.log('Appointment seed complete (inserted 1, skipped 0 existing records).');
    }
    return { insertedCount: 1, skippedCount: 0 };
  } finally {
    if (!skipConnection) {
      await disconnectDB();
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedDevAppointments().catch(async (err) => {
    console.error('Appointment seed failed:', err.message);
    await disconnectDB();
    process.exit(1);
  });
}
