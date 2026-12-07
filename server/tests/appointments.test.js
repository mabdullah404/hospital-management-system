import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-chars!!';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.FACILITY_TIMEZONE = 'Asia/Dhaka';

import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { Appointment } from '../src/models/Appointment.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Counter } from '../src/models/Counter.js';
import { Department } from '../src/models/Department.js';
import { DoctorProfile } from '../src/models/DoctorProfile.js';
import { Patient } from '../src/models/Patient.js';
import { User } from '../src/models/User.js';
import { seedDevDepartments } from '../src/seeds/seedDepartments.js';
import { seedDevDoctors } from '../src/seeds/seedDoctors.js';
import { seedDevPatients } from '../src/seeds/seedPatients.js';
import { seedDevAppointments } from '../src/seeds/seedAppointments.js';
import { ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;

async function createSeededUser({ fullName, email, password = 'Password123', role, isActive = true }) {
  const passwordHash = await bcrypt.hash(password, 6);
  return User.create({
    fullName,
    email,
    passwordHash,
    role,
    isActive,
    tokenVersion: 0,
  });
}

async function loginAs(email, password = 'Password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

function getNextFutureDateForWeekday(targetDayOfWeek) {
  const now = new Date();
  for (let offset = 2; offset <= 14; offset += 1) {
    const candidate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
    if (candidate.getUTCDay() === targetDayOfWeek) {
      return candidate.toISOString().slice(0, 10);
    }
  }
  throw new Error('Could not resolve future date for weekday');
}

describe('Sprint 5 (Module 5): Appointment Management Backend QA', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    await Appointment.init();
    app = createApp();
  });

  beforeEach(async () => {
    await Promise.all([
      Appointment.deleteMany({}),
      Counter.deleteMany({}),
      DoctorProfile.deleteMany({}),
      Patient.deleteMany({}),
      Department.deleteMany({}),
      User.deleteMany({}),
    ]);
  });

  after(async () => {
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  it('A. computes availability slots in Asia/Dhaka, converts to UTC, excludes past & booked slots, and reopens cancelled slots', async () => {
    const adminUser = await createSeededUser({
      fullName: 'Super Admin',
      email: 'admin@medicare.local',
      role: ROLES.SUPER_ADMIN,
    });
    const doctorUser = await createSeededUser({
      fullName: 'Dr. Ayesha Rahman',
      email: 'doctor@medicare.local',
      role: ROLES.DOCTOR,
    });
    const patientUser = await createSeededUser({
      fullName: 'Tariq Hasan',
      email: 'patient@medicare.local',
      role: ROLES.PATIENT,
    });

    const dept = await Department.create({ code: 'CARD', name: 'Cardiology', isActive: true });
    const profile = await DoctorProfile.create({
      userId: doctorUser._id,
      departmentId: dept._id,
      specialization: 'Cardiologist',
      licenseNumber: 'BMDC-APT-1',
      slotDurationMinutes: 30,
      weeklySchedule: [
        { dayOfWeek: 1, startTime: '09:00', endTime: '10:30', isAvailable: true }, // Monday
        { dayOfWeek: 2, startTime: '09:00', endTime: '10:00', isAvailable: false }, // Tuesday unavailable
      ],
      isActive: true,
    });

    const patient = await Patient.create({
      mrn: 'MRN-2026-0001',
      userId: patientUser._id,
      firstName: 'Tariq',
      lastName: 'Hasan',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'male',
      phone: '+8801700000001',
      registeredBy: adminUser._id,
      isActive: true,
    });

    const patientAgent = await loginAs('patient@medicare.local');
    const receptionistUser = await createSeededUser({
      fullName: 'Rafi Ahmed',
      email: 'receptionist@medicare.local',
      role: ROLES.RECEPTIONIST,
    });
    assert.ok(receptionistUser);
    const receptionistAgent = await loginAs('receptionist@medicare.local');

    const mondayDate = getNextFutureDateForWeekday(1);
    const tuesdayDate = getNextFutureDateForWeekday(2);

    // 1. Available Monday -> 3 slots (09:00, 09:30, 10:00 Asia/Dhaka = 03:00Z, 03:30Z, 04:00Z)
    const availRes = await patientAgent.get(
      `/api/v1/doctors/${profile._id}/availability?date=${mondayDate}`
    );
    assert.equal(availRes.status, 200);
    assert.equal(availRes.body.data.timeZone, 'Asia/Dhaka');
    assert.equal(availRes.body.data.availableSlots.length, 3);
    assert.equal(availRes.body.data.availableSlots[0].localStart, '09:00');
    assert.equal(availRes.body.data.availableSlots[0].start, `${mondayDate}T03:00:00.000Z`);
    assert.equal(availRes.body.data.availableSlots[0].end, `${mondayDate}T03:30:00.000Z`);

    // 2. Unavailable Tuesday -> empty slots
    const tuesdayRes = await patientAgent.get(
      `/api/v1/doctors/${profile._id}/availability?date=${tuesdayDate}`
    );
    assert.equal(tuesdayRes.status, 200);
    assert.equal(tuesdayRes.body.data.availableSlots.length, 0);

    // 3. Past date -> 0 available slots
    const pastRes = await patientAgent.get(
      `/api/v1/doctors/${profile._id}/availability?date=2020-01-06`
    );
    assert.equal(pastRes.status, 200);
    assert.equal(pastRes.body.data.availableSlots.length, 0);

    // 4. Invalid calendar date -> 400
    const badDateRes = await patientAgent.get(
      `/api/v1/doctors/${profile._id}/availability?date=2026-02-30`
    );
    assert.equal(badDateRes.status, 400);

    // 5. Book slot 0 -> excluded from availability; cancel -> reopened immediately
    const slot0Start = availRes.body.data.availableSlots[0].start;
    const bookRes = await patientAgent.post('/api/v1/appointments').send({
      doctorProfileId: String(profile._id),
      scheduledStart: slot0Start,
      visitType: 'new_consultation',
      reason: 'Chest checkup',
    });
    assert.equal(bookRes.status, 201);
    const appointmentId = bookRes.body.data.appointment.id;

    const afterBookAvail = await patientAgent.get(
      `/api/v1/doctors/${profile._id}/availability?date=${mondayDate}`
    );
    assert.equal(afterBookAvail.body.data.availableSlots.length, 2);

    const cancelRes = await receptionistAgent
      .patch(`/api/v1/appointments/${appointmentId}/status`)
      .send({ status: 'Cancelled', cancellationReason: 'Patient requested cancel' });
    assert.equal(cancelRes.status, 200);

    const afterCancelAvail = await patientAgent.get(
      `/api/v1/doctors/${profile._id}/availability?date=${mondayDate}`
    );
    assert.equal(afterCancelAvail.body.data.availableSlots.length, 3);
    assert.ok(patient);
  });

  it('B. enforces booking validation, inactive entity checks, overlap prevention, and concurrent same-slot conflict (409)', async () => {
    const adminUser = await createSeededUser({
      fullName: 'Super Admin',
      email: 'admin@medicare.local',
      role: ROLES.SUPER_ADMIN,
    });
    const recepUser = await createSeededUser({
      fullName: 'Rafi Ahmed',
      email: 'receptionist@medicare.local',
      role: ROLES.RECEPTIONIST,
    });
    assert.ok(recepUser);
    const docUser = await createSeededUser({
      fullName: 'Dr. Active',
      email: 'doctor@medicare.local',
      role: ROLES.DOCTOR,
    });
    const inactiveDocUser = await createSeededUser({
      fullName: 'Dr. Inactive',
      email: 'inactive-doc@medicare.local',
      role: ROLES.DOCTOR,
      isActive: false,
    });
    const patientUser = await createSeededUser({
      fullName: 'Patient One',
      email: 'patient1@medicare.local',
      role: ROLES.PATIENT,
    });
    const patient2User = await createSeededUser({
      fullName: 'Patient Two',
      email: 'patient2@medicare.local',
      role: ROLES.PATIENT,
    });

    const activeDept = await Department.create({ code: 'CARD', name: 'Cardiology', isActive: true });
    const inactiveDept = await Department.create({ code: 'OLD', name: 'Old Dept', isActive: false });

    const profile = await DoctorProfile.create({
      userId: docUser._id,
      departmentId: activeDept._id,
      specialization: 'Cardiologist',
      licenseNumber: 'LIC-B1',
      slotDurationMinutes: 20,
      weeklySchedule: [{ dayOfWeek: 3, startTime: '14:00', endTime: '16:00', isAvailable: true }],
      isActive: true,
    });
    const inactiveDocProfile = await DoctorProfile.create({
      userId: inactiveDocUser._id,
      departmentId: activeDept._id,
      specialization: 'Cardiologist',
      licenseNumber: 'LIC-B2',
      isActive: true,
    });
    const inactiveDeptProfile = await DoctorProfile.create({
      userId: (
        await createSeededUser({
          fullName: 'Dr. Dept Inactive',
          email: 'doc-dept-off@medicare.local',
          role: ROLES.DOCTOR,
        })
      )._id,
      departmentId: inactiveDept._id,
      specialization: 'General',
      licenseNumber: 'LIC-B3',
      isActive: true,
    });

    const activePatient = await Patient.create({
      mrn: 'MRN-2026-0010',
      userId: patientUser._id,
      firstName: 'Patient',
      lastName: 'One',
      dateOfBirth: new Date('1992-05-10'),
      gender: 'female',
      phone: '+8801711111111',
      registeredBy: adminUser._id,
      isActive: true,
    });
    const activePatient2 = await Patient.create({
      mrn: 'MRN-2026-0011',
      userId: patient2User._id,
      firstName: 'Patient',
      lastName: 'Two',
      dateOfBirth: new Date('1993-06-11'),
      gender: 'male',
      phone: '+8801711111112',
      registeredBy: adminUser._id,
      isActive: true,
    });
    const inactivePatient = await Patient.create({
      mrn: 'MRN-2026-0012',
      firstName: 'Inactive',
      lastName: 'Patient',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'other',
      phone: '+8801711111113',
      registeredBy: adminUser._id,
      isActive: false,
    });

    const recepAgent = await loginAs('receptionist@medicare.local');
    const patient1Agent = await loginAs('patient1@medicare.local');
    const patient2Agent = await loginAs('patient2@medicare.local');

    const wednesdayDate = getNextFutureDateForWeekday(3);
    const validStart = `${wednesdayDate}T08:00:00.000Z`; // 14:00 Asia/Dhaka

    // Reject arbitrary client-supplied fields (mass assignment protection)
    const massAssignRes = await recepAgent.post('/api/v1/appointments').send({
      patientId: String(activePatient._id),
      doctorProfileId: String(profile._id),
      scheduledStart: validStart,
      scheduledEnd: `${wednesdayDate}T09:00:00.000Z`,
      visitType: 'new_consultation',
    });
    assert.equal(massAssignRes.status, 400);

    // Inactive patient -> 400
    const inactivePatientRes = await recepAgent.post('/api/v1/appointments').send({
      patientId: String(inactivePatient._id),
      doctorProfileId: String(profile._id),
      scheduledStart: validStart,
      visitType: 'new_consultation',
    });
    assert.equal(inactivePatientRes.status, 400);

    // Inactive doctor user -> 404
    const inactiveDocRes = await recepAgent.post('/api/v1/appointments').send({
      patientId: String(activePatient._id),
      doctorProfileId: String(inactiveDocProfile._id),
      scheduledStart: validStart,
      visitType: 'new_consultation',
    });
    assert.equal(inactiveDocRes.status, 404);

    // Inactive department -> 404
    const inactiveDeptRes = await recepAgent.post('/api/v1/appointments').send({
      patientId: String(activePatient._id),
      doctorProfileId: String(inactiveDeptProfile._id),
      scheduledStart: validStart,
      visitType: 'new_consultation',
    });
    assert.equal(inactiveDeptRes.status, 404);

    // Past appointment -> 400
    const pastRes = await recepAgent.post('/api/v1/appointments').send({
      patientId: String(activePatient._id),
      doctorProfileId: String(profile._id),
      scheduledStart: '2020-01-01T08:00:00.000Z',
      visitType: 'new_consultation',
    });
    assert.equal(pastRes.status, 400);

    // Out-of-schedule / unaligned slot -> 400
    const badSlotRes = await recepAgent.post('/api/v1/appointments').send({
      patientId: String(activePatient._id),
      doctorProfileId: String(profile._id),
      scheduledStart: `${wednesdayDate}T08:05:00.000Z`,
      visitType: 'new_consultation',
    });
    assert.equal(badSlotRes.status, 400);

    // Concurrent same-slot booking: exactly 1 succeeds (201) and 1 fails (409)
    const [r1, r2] = await Promise.all([
      patient1Agent.post('/api/v1/appointments').send({
        doctorProfileId: String(profile._id),
        scheduledStart: validStart,
        visitType: 'new_consultation',
      }),
      patient2Agent.post('/api/v1/appointments').send({
        doctorProfileId: String(profile._id),
        scheduledStart: validStart,
        visitType: 'follow_up',
      }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);
    const winner = r1.status === 201 ? r1 : r2;
    assert.match(winner.body.data.appointment.appointmentNo, /^APT-\d{4}-\d{4}$/);
    assert.equal(winner.body.data.appointment.doctorId, String(docUser._id));
    assert.equal(winner.body.data.appointment.departmentId, String(activeDept._id));

    // Receptionist books next slot for patient2 -> 201
    const nextSlotStart = `${wednesdayDate}T08:20:00.000Z`;
    const recepBook = await recepAgent.post('/api/v1/appointments').send({
      patientId: String(activePatient2._id),
      doctorProfileId: String(profile._id),
      scheduledStart: nextSlotStart,
      visitType: 'routine_checkup',
    });
    assert.equal(recepBook.status, 201);
    assert.equal(recepBook.body.data.appointment.patientId, String(activePatient2._id));
  });

  it('C. enforces reschedule rules, full lifecycle state transitions, RBAC, ownership, super_admin non-PHI summary, and AuditLogs', async () => {
    const adminUser = await createSeededUser({
      fullName: 'Super Admin',
      email: 'admin@medicare.local',
      role: ROLES.SUPER_ADMIN,
    });
    await createSeededUser({ fullName: 'Recep', email: 'receptionist@medicare.local', role: ROLES.RECEPTIONIST });
    await createSeededUser({ fullName: 'Nurse', email: 'nurse@medicare.local', role: ROLES.NURSE });
    await createSeededUser({ fullName: 'Accountant', email: 'accountant@medicare.local', role: ROLES.ACCOUNTANT });
    const doc1User = await createSeededUser({ fullName: 'Dr. One', email: 'doc1@medicare.local', role: ROLES.DOCTOR });
    await createSeededUser({ fullName: 'Dr. Two', email: 'doc2@medicare.local', role: ROLES.DOCTOR });
    const pat1User = await createSeededUser({ fullName: 'Pat One', email: 'pat1@medicare.local', role: ROLES.PATIENT });
    const pat2User = await createSeededUser({ fullName: 'Pat Two', email: 'pat2@medicare.local', role: ROLES.PATIENT });

    const dept = await Department.create({ code: 'GEN', name: 'General Medicine', isActive: true });
    const profile1 = await DoctorProfile.create({
      userId: doc1User._id,
      departmentId: dept._id,
      specialization: 'General Physician',
      licenseNumber: 'LIC-C1',
      slotDurationMinutes: 30,
      weeklySchedule: [{ dayOfWeek: 4, startTime: '09:00', endTime: '11:00', isAvailable: true }],
      isActive: true,
    });

    const pat1 = await Patient.create({
      mrn: 'MRN-2026-0021',
      userId: pat1User._id,
      firstName: 'Pat',
      lastName: 'One',
      dateOfBirth: new Date('1991-01-01'),
      gender: 'male',
      phone: '+8801722222221',
      registeredBy: adminUser._id,
      isActive: true,
    });
    await Patient.create({
      mrn: 'MRN-2026-0022',
      userId: pat2User._id,
      firstName: 'Pat',
      lastName: 'Two',
      dateOfBirth: new Date('1991-02-02'),
      gender: 'female',
      phone: '+8801722222222',
      registeredBy: adminUser._id,
      isActive: true,
    });

    const adminAgent = await loginAs('admin@medicare.local');
    const recepAgent = await loginAs('receptionist@medicare.local');
    const nurseAgent = await loginAs('nurse@medicare.local');
    const accAgent = await loginAs('accountant@medicare.local');
    const doc1Agent = await loginAs('doc1@medicare.local');
    const doc2Agent = await loginAs('doc2@medicare.local');
    const pat1Agent = await loginAs('pat1@medicare.local');
    const pat2Agent = await loginAs('pat2@medicare.local');

    const thursdayDate = getNextFutureDateForWeekday(4);
    const slot0 = `${thursdayDate}T03:00:00.000Z`;
    const slot1 = `${thursdayDate}T03:30:00.000Z`;

    const bookRes = await pat1Agent.post('/api/v1/appointments').send({
      doctorProfileId: String(profile1._id),
      scheduledStart: slot0,
      visitType: 'new_consultation',
      reason: 'Private clinical reason',
      intakePreScreenSummary: 'AI triage summary',
    });
    assert.equal(bookRes.status, 201);
    const aptId = bookRes.body.data.appointment.id;

    // Accountant denied everywhere -> 403
    assert.equal((await accAgent.get('/api/v1/appointments')).status, 403);
    assert.equal((await accAgent.get(`/api/v1/appointments/${aptId}`)).status, 403);

    // Super admin read-only summary (strips reason & intakePreScreenSummary), denied on detail/mutations
    const adminList = await adminAgent.get('/api/v1/appointments');
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.data.appointments[0].reason, undefined);
    assert.equal(adminList.body.data.appointments[0].intakePreScreenSummary, undefined);
    assert.equal((await adminAgent.get(`/api/v1/appointments/${aptId}`)).status, 403);
    assert.equal(
      (
        await adminAgent
          .patch(`/api/v1/appointments/${aptId}/status`)
          .send({ status: 'Checked_In' })
      ).status,
      403
    );

    // Other patient cannot view, reschedule, or cancel -> 403
    assert.equal((await pat2Agent.get(`/api/v1/appointments/${aptId}`)).status, 403);
    assert.equal(
      (await pat2Agent.patch(`/api/v1/appointments/${aptId}`).send({ scheduledStart: slot1 })).status,
      403
    );
    assert.equal(
      (
        await pat2Agent
          .patch(`/api/v1/appointments/${aptId}/status`)
          .send({ status: 'Cancelled', cancellationReason: 'Not mine' })
      ).status,
      403
    );

    // Owning patient reschedules Scheduled appointment -> 200
    const reschedOk = await pat1Agent
      .patch(`/api/v1/appointments/${aptId}`)
      .send({ scheduledStart: slot1, reason: 'Moved 30 mins later' });
    assert.equal(reschedOk.status, 200);
    assert.equal(reschedOk.body.data.appointment.scheduledStart, slot1);

    // Patient cannot cancel without cancellationReason -> 400
    const missingReason = await pat1Agent
      .patch(`/api/v1/appointments/${aptId}/status`)
      .send({ status: 'Cancelled' });
    assert.equal(missingReason.status, 400);

    // Patient cannot transition to Checked_In -> 409
    const invalidPatTrans = await pat1Agent
      .patch(`/api/v1/appointments/${aptId}/status`)
      .send({ status: 'Checked_In' });
    assert.equal(invalidPatTrans.status, 409);

    // Full clinical lifecycle: Checked_In -> In_Triage -> Ready_For_Doctor -> In_Consultation -> Completed
    assert.equal(
      (
        await recepAgent
          .patch(`/api/v1/appointments/${aptId}/status`)
          .send({ status: 'Checked_In' })
      ).status,
      200
    );

    // Cannot reschedule once Checked_In -> 409
    assert.equal(
      (await recepAgent.patch(`/api/v1/appointments/${aptId}`).send({ scheduledStart: slot0 })).status,
      409
    );

    // Nurse queue includes Checked_In
    const nurseQueue = await nurseAgent.get('/api/v1/appointments');
    assert.equal(nurseQueue.status, 200);
    assert.equal(nurseQueue.body.data.appointments.length, 1);

    assert.equal(
      (
        await nurseAgent
          .patch(`/api/v1/appointments/${aptId}/status`)
          .send({ status: 'In_Triage' })
      ).status,
      200
    );
    assert.equal(
      (
        await nurseAgent
          .patch(`/api/v1/appointments/${aptId}/status`)
          .send({ status: 'Ready_For_Doctor' })
      ).status,
      200
    );

    // Other doctor denied -> 403
    assert.equal(
      (
        await doc2Agent
          .patch(`/api/v1/appointments/${aptId}/status`)
          .send({ status: 'In_Consultation' })
      ).status,
      403
    );
    assert.equal((await doc2Agent.get('/api/v1/appointments')).body.data.appointments.length, 0);

    // Owning doctor completes encounter
    assert.equal(
      (
        await doc1Agent
          .patch(`/api/v1/appointments/${aptId}/status`)
          .send({ status: 'In_Consultation' })
      ).status,
      200
    );
    assert.equal(
      (
        await doc1Agent
          .patch(`/api/v1/appointments/${aptId}/status`)
          .send({ status: 'Completed' })
      ).status,
      200
    );

    // Filter by status, date, and pagination
    const completedList = await recepAgent.get(
      `/api/v1/appointments?status=Completed&date=${thursdayDate}&patientId=${pat1._id}&page=1&limit=10`
    );
    assert.equal(completedList.status, 200);
    assert.equal(completedList.body.data.appointments.length, 1);

    const actions = (await AuditLog.find({}).lean()).map((l) => l.action);
    assert.ok(actions.includes('APPOINTMENT_CREATED'));
    assert.ok(actions.includes('APPOINTMENT_RESCHEDULED'));
    assert.ok(actions.includes('APPOINTMENT_STATUS_CHANGED'));
    assert.ok(actions.includes('AUTH_RBAC_DENIED'));
  });

  it('D. runs seedDevAppointments idempotently on top of seeded users, patients, departments, and doctors', async () => {
    await createSeededUser({ fullName: 'Super Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    await createSeededUser({ fullName: 'Dr. Ayesha Rahman', email: 'doctor@medicare.local', role: ROLES.DOCTOR });
    await createSeededUser({ fullName: 'Rafi Ahmed', email: 'receptionist@medicare.local', role: ROLES.RECEPTIONIST });
    await createSeededUser({ fullName: 'Sarah Karim', email: 'nurse@medicare.local', role: ROLES.NURSE });
    await createSeededUser({ fullName: 'Tariq Hasan', email: 'patient@medicare.local', role: ROLES.PATIENT });

    await seedDevPatients({ skipConnection: true });
    await seedDevDepartments({ skipConnection: true });
    await seedDevDoctors({ skipConnection: true });

    const first = await seedDevAppointments({ skipConnection: true });
    assert.equal(first.insertedCount, 1);
    assert.equal(first.skippedCount, 0);

    const second = await seedDevAppointments({ skipConnection: true });
    assert.equal(second.insertedCount, 0);
    assert.equal(second.skippedCount, 1);
    assert.equal(await Appointment.countDocuments({}), 1);
  });
});
