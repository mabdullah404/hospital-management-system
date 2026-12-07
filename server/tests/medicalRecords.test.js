import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-chars!!';
process.env.CLIENT_URL = 'http://localhost:5173';

import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { Appointment } from '../src/models/Appointment.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Counter } from '../src/models/Counter.js';
import { Department } from '../src/models/Department.js';
import { Encounter } from '../src/models/Encounter.js';
import { Patient } from '../src/models/Patient.js';
import { User } from '../src/models/User.js';
import { Vitals } from '../src/models/Vitals.js';
import { ROLES } from '../src/utils/constants.js';

let mongoServer;
let app;

async function createSeededUser({ fullName, email, password = 'Password123', role }) {
  const passwordHash = await bcrypt.hash(password, 6);
  return User.create({
    fullName,
    email,
    passwordHash,
    role,
    isActive: true,
    tokenVersion: 0,
  });
}

async function loginAs(email, password = 'Password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

describe('Sprint 6 (Stage 03 Backend QA): Medical Records (Vitals, Encounters, TD-02, TD-03)', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  beforeEach(async () => {
    await Promise.all([
      Vitals.deleteMany({}),
      Encounter.deleteMany({}),
      Appointment.deleteMany({}),
      Counter.deleteMany({}),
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

  it('A. validates all physiological bounds, descending recordedAt sort, unauthorized field rejection, and Tier 2 PHI denials on Vitals', async () => {
    const admin = await createSeededUser({ fullName: 'Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    await createSeededUser({ fullName: 'Recep', email: 'receptionist@medicare.local', role: ROLES.RECEPTIONIST });
    await createSeededUser({ fullName: 'Acc', email: 'accountant@medicare.local', role: ROLES.ACCOUNTANT });
    const doc1 = await createSeededUser({ fullName: 'Dr. One', email: 'doc1@medicare.local', role: ROLES.DOCTOR });
    await createSeededUser({ fullName: 'Nurse One', email: 'nurse@medicare.local', role: ROLES.NURSE });
    const pat1User = await createSeededUser({ fullName: 'Pat One', email: 'pat1@medicare.local', role: ROLES.PATIENT });
    await createSeededUser({ fullName: 'Pat Two', email: 'pat2@medicare.local', role: ROLES.PATIENT });

    const dept = await Department.create({ code: 'CARD', name: 'Cardiology', isActive: true });
    const pat1 = await Patient.create({
      mrn: 'MRN-2026-0101',
      userId: pat1User._id,
      firstName: 'Pat',
      lastName: 'One',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'male',
      phone: '+8801700000101',
      assignedClinicianIds: [doc1._id],
      registeredBy: admin._id,
      isActive: true,
    });
    const pat2 = await Patient.create({
      mrn: 'MRN-2026-0199',
      firstName: 'Other',
      lastName: 'Patient',
      dateOfBirth: new Date('1991-01-01'),
      gender: 'female',
      phone: '+8801700000199',
      registeredBy: admin._id,
      isActive: true,
    });

    const apt = await Appointment.create({
      appointmentNo: 'APT-2026-0101',
      patientId: pat1._id,
      doctorId: doc1._id,
      departmentId: dept._id,
      scheduledStart: new Date(Date.now() + 3600000),
      scheduledEnd: new Date(Date.now() + 5400000),
      visitType: 'new_consultation',
      status: 'Checked_In',
      statusUpdatedBy: admin._id,
      createdBy: admin._id,
    });
    const otherPatientApt = await Appointment.create({
      appointmentNo: 'APT-2026-0199',
      patientId: pat2._id,
      doctorId: doc1._id,
      departmentId: dept._id,
      scheduledStart: new Date(Date.now() + 7200000),
      scheduledEnd: new Date(Date.now() + 9000000),
      visitType: 'new_consultation',
      status: 'Checked_In',
      statusUpdatedBy: admin._id,
      createdBy: admin._id,
    });

    const adminAgent = await loginAs('admin@medicare.local');
    const recepAgent = await loginAs('receptionist@medicare.local');
    const accAgent = await loginAs('accountant@medicare.local');
    const doc1Agent = await loginAs('doc1@medicare.local');
    const nurseAgent = await loginAs('nurse@medicare.local');
    const pat1Agent = await loginAs('pat1@medicare.local');
    const pat2Agent = await loginAs('pat2@medicare.local');

    // Unauthenticated -> 401
    assert.equal((await request(app).post('/api/v1/vitals').send({})).status, 401);

    // Tier 2 PHI denials -> 403
    for (const agent of [adminAgent, recepAgent, accAgent]) {
      assert.equal(
        (await agent.post('/api/v1/vitals').send({ patientId: String(pat1._id), heartRate: 72 })).status,
        403
      );
      assert.equal((await agent.get(`/api/v1/patients/${pat1._id}/vitals`)).status, 403);
      assert.equal((await agent.get(`/api/v1/patients/${pat1._id}/emr`)).status, 403);
    }

    // Invalid IDs & mismatched appointment patient -> 400 / 404
    assert.equal((await nurseAgent.post('/api/v1/vitals').send({ patientId: 'bad-id', heartRate: 70 })).status, 400);
    assert.equal(
      (await nurseAgent.post('/api/v1/vitals').send({ patientId: String(new mongoose.Types.ObjectId()), heartRate: 70 })).status,
      404
    );
    assert.equal(
      (
        await nurseAgent.post('/api/v1/vitals').send({
          patientId: String(pat1._id),
          appointmentId: String(otherPatientApt._id),
          heartRate: 70,
        })
      ).status,
      400
    );

    // Reject client-injected ownership/audit fields
    assert.equal(
      (
        await nurseAgent.post('/api/v1/vitals').send({
          patientId: String(pat1._id),
          heartRate: 72,
          recordedBy: String(doc1._id),
        })
      ).status,
      400
    );

    // Physiological bound checks (lower & upper)
    const boundFailures = [
      { patientId: String(pat1._id) }, // missing all vitals
      { patientId: String(pat1._id), systolicBp: 39 },
      { patientId: String(pat1._id), systolicBp: 301 },
      { patientId: String(pat1._id), diastolicBp: 19 },
      { patientId: String(pat1._id), diastolicBp: 201 },
      { patientId: String(pat1._id), systolicBp: 100, diastolicBp: 100 },
      { patientId: String(pat1._id), heartRate: 19 },
      { patientId: String(pat1._id), heartRate: 251 },
      { patientId: String(pat1._id), temperatureC: 29.9 },
      { patientId: String(pat1._id), temperatureC: 45.1 },
      { patientId: String(pat1._id), respiratoryRate: 4 },
      { patientId: String(pat1._id), respiratoryRate: 61 },
      { patientId: String(pat1._id), spo2: 49 },
      { patientId: String(pat1._id), spo2: 101 },
      { patientId: String(pat1._id), weightKg: 0.4 },
      { patientId: String(pat1._id), weightKg: 501 },
      { patientId: String(pat1._id), heightCm: 19 },
      { patientId: String(pat1._id), heightCm: 261 },
    ];
    for (const invalidBody of boundFailures) {
      assert.equal((await nurseAgent.post('/api/v1/vitals').send(invalidBody)).status, 400);
    }

    // Nurse records first vitals, Doctor records second vitals slightly later -> sorted descending
    const v1 = await nurseAgent.post('/api/v1/vitals').send({
      patientId: String(pat1._id),
      appointmentId: String(apt._id),
      systolicBp: 118,
      diastolicBp: 78,
      heartRate: 72,
      notes: 'SECRET_VITALS_NOTE_1',
    });
    assert.equal(v1.status, 201);

    await new Promise((r) => setTimeout(r, 15));

    const v2 = await doc1Agent.post('/api/v1/vitals').send({
      patientId: String(pat1._id),
      heartRate: 76,
    });
    assert.equal(v2.status, 201);

    // Patient reads own vitals sorted descending (v2 before v1); other patient denied (403)
    const pat1Vitals = await pat1Agent.get(`/api/v1/patients/${pat1._id}/vitals`);
    assert.equal(pat1Vitals.status, 200);
    assert.equal(pat1Vitals.body.data.vitals.length, 2);
    assert.equal(pat1Vitals.body.data.vitals[0].heartRate, 76);
    assert.equal(pat1Vitals.body.data.vitals[1].heartRate, 72);
    assert.equal((await pat2Agent.get(`/api/v1/patients/${pat1._id}/vitals`)).status, 403);

    // Verify AuditLog metadata contains no clinical readings or notes
    const vitalsAudits = await AuditLog.find({ action: 'VITALS_RECORDED' }).lean();
    assert.equal(vitalsAudits.length, 2);
    assert.ok(!JSON.stringify(vitalsAudits).includes('SECRET_VITALS_NOTE_1'));
    assert.ok(!JSON.stringify(vitalsAudits).includes('118'));
  });

  it('B. enforces TD-02 care-scope matrix across all Appointment statuses for Doctor and Nurse', async () => {
    const admin = await createSeededUser({ fullName: 'Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    const doc = await createSeededUser({ fullName: 'Dr. Scope', email: 'doc@medicare.local', role: ROLES.DOCTOR });
    await createSeededUser({ fullName: 'Nurse Scope', email: 'nurse@medicare.local', role: ROLES.NURSE });
    const dept = await Department.create({ code: 'GEN', name: 'General', isActive: true });

    const pat = await Patient.create({
      mrn: 'MRN-2026-0201',
      firstName: 'Scope',
      lastName: 'Test',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'male',
      phone: '+8801700000201',
      registeredBy: admin._id,
      isActive: true,
    });

    const apt = await Appointment.create({
      appointmentNo: 'APT-2026-0201',
      patientId: pat._id,
      doctorId: doc._id,
      departmentId: dept._id,
      scheduledStart: new Date(Date.now() + 3600000),
      scheduledEnd: new Date(Date.now() + 5400000),
      visitType: 'new_consultation',
      status: 'Scheduled',
      statusUpdatedBy: admin._id,
      createdBy: admin._id,
    });

    const docAgent = await loginAs('doc@medicare.local');
    const nurseAgent = await loginAs('nurse@medicare.local');

    // Doctor active statuses: Scheduled, Checked_In, In_Triage, Ready_For_Doctor, In_Consultation -> 200
    for (const status of ['Scheduled', 'Checked_In', 'In_Triage', 'Ready_For_Doctor', 'In_Consultation']) {
      await Appointment.updateOne({ _id: apt._id }, { $set: { status } });
      assert.equal((await docAgent.get(`/api/v1/patients/${pat._id}/emr`)).status, 200);
    }

    // Doctor blocked statuses: Cancelled, No_Show, Completed -> 403
    for (const status of ['Cancelled', 'No_Show', 'Completed']) {
      await Appointment.updateOne({ _id: apt._id }, { $set: { status } });
      assert.equal((await docAgent.get(`/api/v1/patients/${pat._id}/emr`)).status, 403);
    }

    // Nurse active statuses: Checked_In, In_Triage, Ready_For_Doctor, In_Consultation -> 200
    for (const status of ['Checked_In', 'In_Triage', 'Ready_For_Doctor', 'In_Consultation']) {
      await Appointment.updateOne({ _id: apt._id }, { $set: { status } });
      assert.equal((await nurseAgent.get(`/api/v1/patients/${pat._id}/emr`)).status, 200);
    }

    // Nurse blocked statuses: Scheduled, Cancelled, No_Show, Completed -> 403
    for (const status of ['Scheduled', 'Cancelled', 'No_Show', 'Completed']) {
      await Appointment.updateOne({ _id: apt._id }, { $set: { status } });
      assert.equal((await nurseAgent.get(`/api/v1/patients/${pat._id}/emr`)).status, 403);
    }

    // Explicit assignedClinicianIds grants access to both even when appointment is Completed
    await Patient.updateOne({ _id: pat._id }, { $set: { assignedClinicianIds: [doc._id] } });
    assert.equal((await docAgent.get(`/api/v1/patients/${pat._id}/emr`)).status, 200);

    const deniedLogs = await AuditLog.find({ action: 'PATIENT_CLINICAL_ACCESS_DENIED' }).lean();
    assert.ok(deniedLogs.length >= 7);
  });

  it('C. enforces Encounter lifecycle, Draft privacy, appointment completion atomicity/rollback, addendums, and cross-coverage', async () => {
    const admin = await createSeededUser({ fullName: 'Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    const doc1 = await createSeededUser({ fullName: 'Dr. One', email: 'doc1@medicare.local', role: ROLES.DOCTOR });
    const doc2 = await createSeededUser({ fullName: 'Dr. Two', email: 'doc2@medicare.local', role: ROLES.DOCTOR });
    await createSeededUser({ fullName: 'Dr. Outside', email: 'doc3@medicare.local', role: ROLES.DOCTOR });
    await createSeededUser({ fullName: 'Nurse', email: 'nurse@medicare.local', role: ROLES.NURSE });
    const pat1User = await createSeededUser({ fullName: 'Pat One', email: 'pat1@medicare.local', role: ROLES.PATIENT });

    const dept = await Department.create({ code: 'GEN', name: 'General Medicine', isActive: true });
    const pat1 = await Patient.create({
      mrn: 'MRN-2026-0301',
      userId: pat1User._id,
      firstName: 'Pat',
      lastName: 'One',
      dateOfBirth: new Date('1992-03-15'),
      gender: 'female',
      phone: '+8801700000301',
      assignedClinicianIds: [doc2._id],
      registeredBy: admin._id,
      isActive: true,
    });

    const apt = await Appointment.create({
      appointmentNo: 'APT-2026-0301',
      patientId: pat1._id,
      doctorId: doc1._id,
      departmentId: dept._id,
      scheduledStart: new Date(Date.now() + 3600000),
      scheduledEnd: new Date(Date.now() + 5400000),
      visitType: 'new_consultation',
      status: 'In_Consultation',
      statusUpdatedBy: admin._id,
      createdBy: admin._id,
    });

    const doc1Agent = await loginAs('doc1@medicare.local');
    const doc2Agent = await loginAs('doc2@medicare.local');
    const doc3Agent = await loginAs('doc3@medicare.local');
    const nurseAgent = await loginAs('nurse@medicare.local');
    const pat1Agent = await loginAs('pat1@medicare.local');

    // Reject client-controlled status / finalizedAt / finalizedBy / doctorId
    for (const badField of [
      { doctorId: String(doc2._id) },
      { status: 'Finalized' },
      { finalizedAt: new Date().toISOString() },
      { finalizedBy: String(doc1._id) },
    ]) {
      const r = await doc1Agent.post('/api/v1/encounters').send({
        patientId: String(pat1._id),
        encounterType: 'outpatient',
        chiefComplaint: 'Fever',
        clinicalNotes: 'Mild fever',
        ...badField,
      });
      assert.equal(r.status, 400);
    }

    // Create Draft linked to apt
    const draftRes = await doc1Agent.post('/api/v1/encounters').send({
      patientId: String(pat1._id),
      appointmentId: String(apt._id),
      encounterType: 'outpatient',
      chiefComplaint: 'Persistent cough',
      clinicalNotes: 'CONFIDENTIAL_CLINICAL_NOTE',
      diagnosis: 'Acute bronchitis',
    });
    assert.equal(draftRes.status, 201);
    const encId = draftRes.body.data.encounter.id;

    // Draft hidden from patient (even with ?status=Draft), nurse, and other doctor
    assert.equal((await pat1Agent.get('/api/v1/encounters?status=Draft')).body.data.encounters.length, 0);
    assert.equal((await nurseAgent.get(`/api/v1/encounters/${encId}`)).status, 403);
    assert.equal((await doc2Agent.patch(`/api/v1/encounters/${encId}`).send({ diagnosis: 'X' })).status, 403);
    assert.equal((await doc2Agent.patch(`/api/v1/encounters/${encId}/finalize`).send({})).status, 403);

    // Draft rejects addendum -> 409
    assert.equal(
      (await doc1Agent.post(`/api/v1/encounters/${encId}/addendums`).send({ note: 'Early' })).status,
      409
    );

    // Create standalone Draft without appointmentId & finalize with completeAppointment=false -> does not alter apt
    const standaloneDraft = await doc1Agent.post('/api/v1/encounters').send({
      patientId: String(pat1._id),
      encounterType: 'outpatient',
      chiefComplaint: 'Follow up',
      clinicalNotes: 'Doing well',
      diagnosis: 'Resolved',
    });
    const standaloneId = standaloneDraft.body.data.encounter.id;
    assert.equal(
      (await doc1Agent.patch(`/api/v1/encounters/${standaloneId}/finalize`).send({ completeAppointment: false })).status,
      200
    );
    assert.equal((await Appointment.findById(apt._id).lean()).status, 'In_Consultation');
    // Cannot finalize without appointmentId when completeAppointment=true -> 400
    const draftNoAppt = await doc1Agent.post('/api/v1/encounters').send({
      patientId: String(pat1._id),
      encounterType: 'outpatient',
      chiefComplaint: 'Check',
      clinicalNotes: 'Check',
      diagnosis: 'Healthy',
    });
    assert.equal(
      (
        await doc1Agent
          .patch(`/api/v1/encounters/${draftNoAppt.body.data.encounter.id}/finalize`)
          .send({ completeAppointment: true })
      ).status,
      400
    );

    // Mismatched appointmentId.patientId during finalize -> 400 and Encounter remains Draft
    const otherPat = await Patient.create({
      mrn: 'MRN-2026-0399',
      firstName: 'Other',
      lastName: 'Pat',
      dateOfBirth: new Date('1990-01-01'),
      gender: 'male',
      phone: '+8801700000399',
      assignedClinicianIds: [doc1._id],
      registeredBy: admin._id,
      isActive: true,
    });
    const mismatchedApt = await Appointment.create({
      appointmentNo: 'APT-2026-0399',
      patientId: otherPat._id,
      doctorId: doc1._id,
      departmentId: dept._id,
      scheduledStart: new Date(Date.now() + 7200000),
      scheduledEnd: new Date(Date.now() + 9000000),
      visitType: 'new_consultation',
      status: 'In_Consultation',
      statusUpdatedBy: admin._id,
      createdBy: admin._id,
    });
    await Encounter.updateOne({ _id: encId }, { $set: { appointmentId: mismatchedApt._id } });
    assert.equal(
      (await doc1Agent.patch(`/api/v1/encounters/${encId}/finalize`).send({ completeAppointment: true })).status,
      400
    );
    assert.equal((await Encounter.findById(encId).lean()).status, 'Draft');

    // Restore valid apt and finalize atomically with completeAppointment=true
    await Encounter.updateOne({ _id: encId }, { $set: { appointmentId: apt._id } });
    const finalizedRes = await doc1Agent
      .patch(`/api/v1/encounters/${encId}/finalize`)
      .send({ completeAppointment: true });
    assert.equal(finalizedRes.status, 200);
    assert.equal(finalizedRes.body.data.encounter.status, 'Finalized');
    assert.equal((await Appointment.findById(apt._id).lean()).status, 'Completed');

    // Repeated finalization rejected -> 409
    assert.equal((await doc1Agent.patch(`/api/v1/encounters/${encId}/finalize`).send({})).status, 409);

    // Addendum appends without altering core fields
    const addRes = await doc1Agent
      .post(`/api/v1/encounters/${encId}/addendums`)
      .send({ note: 'SECRET_ADDENDUM_NOTE' });
    assert.equal(addRes.status, 201);
    assert.equal(addRes.body.data.encounter.diagnosis, 'Acute bronchitis');
    assert.equal(addRes.body.data.encounter.addendums.length, 1);

    // doc3 outside care scope denied cross-coverage (403); doc2 inside care scope allowed (200)
    assert.equal((await doc3Agent.get(`/api/v1/encounters/${encId}`)).status, 403);
    assert.equal((await doc2Agent.get(`/api/v1/encounters/${encId}`)).status, 200);

    // Audit metadata never leaks confidential clinical text
    const allLogs = await AuditLog.find({}).lean();
    assert.ok(!JSON.stringify(allLogs).includes('CONFIDENTIAL_CLINICAL_NOTE'));
    assert.ok(!JSON.stringify(allLogs).includes('SECRET_ADDENDUM_NOTE'));
  });

  it('D. enforces TD-03 EMR recentVitals limit (20), Draft filtering, header fields, and malformed query guards', async () => {
    const admin = await createSeededUser({ fullName: 'Admin', email: 'admin@medicare.local', role: ROLES.SUPER_ADMIN });
    const doc = await createSeededUser({ fullName: 'Dr. EMR', email: 'doc@medicare.local', role: ROLES.DOCTOR });
    const nurse = await createSeededUser({ fullName: 'Nurse EMR', email: 'nurse@medicare.local', role: ROLES.NURSE });
    const patUser = await createSeededUser({ fullName: 'Pat EMR', email: 'pat@medicare.local', role: ROLES.PATIENT });

    const pat = await Patient.create({
      mrn: 'MRN-2026-0401',
      userId: patUser._id,
      firstName: 'Emr',
      lastName: 'Patient',
      dateOfBirth: new Date('1988-07-20'),
      gender: 'male',
      bloodGroup: 'O+',
      phone: '+8801700000401',
      assignedClinicianIds: [doc._id, nurse._id],
      registeredBy: admin._id,
      isActive: true,
    });

    // Insert 25 vitals -> EMR must return only latest 20
    const vitalsDocs = Array.from({ length: 25 }, (_, i) => ({
      patientId: pat._id,
      heartRate: 60 + i,
      recordedBy: nurse._id,
      recordedAt: new Date(Date.now() - (25 - i) * 60000),
    }));
    await Vitals.insertMany(vitalsDocs);

    await Encounter.create([
      {
        encounterNo: 'ENC-2026-0901',
        patientId: pat._id,
        doctorId: doc._id,
        encounterType: 'outpatient',
        chiefComplaint: 'Draft complaint',
        clinicalNotes: 'Draft notes',
        status: 'Draft',
      },
      {
        encounterNo: 'ENC-2026-0902',
        patientId: pat._id,
        doctorId: doc._id,
        encounterType: 'outpatient',
        chiefComplaint: 'Final complaint',
        clinicalNotes: 'Final notes',
        diagnosis: 'Confirmed',
        status: 'Finalized',
        finalizedAt: new Date(),
        finalizedBy: doc._id,
      },
    ]);

    const docAgent = await loginAs('doc@medicare.local');
    const nurseAgent = await loginAs('nurse@medicare.local');
    const patAgent = await loginAs('pat@medicare.local');

    const patEmr = await patAgent.get(`/api/v1/patients/${pat._id}/emr`);
    assert.equal(patEmr.status, 200);
    assert.equal(patEmr.body.data.recentVitals.length, 20);
    assert.equal(patEmr.body.data.recentVitals[0].heartRate, 84);
    assert.equal(patEmr.body.data.encounters.length, 1);
    assert.equal(patEmr.body.data.encounters[0].status, 'Finalized');
    assert.equal(patEmr.body.data.patient.passwordHash, undefined);
    assert.equal(patEmr.body.data.patient.tokenVersion, undefined);

    const nurseEmr = await nurseAgent.get(`/api/v1/patients/${pat._id}/emr`);
    assert.equal(nurseEmr.status, 200);
    assert.equal(nurseEmr.body.data.encounters.length, 1);

    const docEmr = await docAgent.get(`/api/v1/patients/${pat._id}/emr`);
    assert.equal(docEmr.status, 200);
    assert.equal(docEmr.body.data.encounters.length, 2);

    // Malformed query / invalid ObjectIds -> 400
    assert.equal((await docAgent.get('/api/v1/encounters?page=0')).status, 400);
    assert.equal((await docAgent.get('/api/v1/encounters/not-an-id')).status, 400);
    assert.equal((await docAgent.get('/api/v1/patients/not-an-id/emr')).status, 400);
  });
});
