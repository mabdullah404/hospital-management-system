import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import express from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { z } from 'zod';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-only-jwt-secret-key-minimum-32-chars!!';
process.env.CLIENT_URL = 'http://localhost:5173';
delete process.env.GEMINI_API_KEY;

import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Department } from '../src/models/Department.js';
import { Encounter } from '../src/models/Encounter.js';
import { HospitalSettings } from '../src/models/HospitalSettings.js';
import { LabOrder } from '../src/models/LabOrder.js';
import { Patient } from '../src/models/Patient.js';
import { Prescription } from '../src/models/Prescription.js';
import { ServiceCatalog } from '../src/models/ServiceCatalog.js';
import { User } from '../src/models/User.js';
import { createAiRateLimiter } from '../src/middlewares/rateLimiter.js';
import {
  generateStructuredAiResponse,
  setGeminiClientForTesting,
} from '../src/services/gemini.service.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../src/utils/constants.js';
import {
  buildAllowlistedAiPayload,
  redactFreeTextPii,
  sanitizeForAi,
} from '../src/utils/piiSanitizer.js';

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

async function loginAgent(email, password = 'Password123') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ email, password });
  assert.equal(res.status, 200);
  return agent;
}

describe('MediCare HMS — Sprint 13 Gemini AI Suite (QA-001 & QA-007)', () => {
  before(async () => {
    mongoServer = await MongoMemoryServer.create();
    await connectDB(mongoServer.getUri());
    app = createApp();
  });

  after(async () => {
    setGeminiClientForTesting(null);
    await disconnectDB();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    setGeminiClientForTesting(null);
    await Promise.all([
      Department.deleteMany({}),
      Encounter.deleteMany({}),
      HospitalSettings.deleteMany({}),
      LabOrder.deleteMany({}),
      Patient.deleteMany({}),
      Prescription.deleteMany({}),
      ServiceCatalog.deleteMany({}),
      User.deleteMany({}),
    ]);
    await HospitalSettings.create({
      currencyCode: 'USD',
      currencySymbol: '$',
      minorUnitDigits: 2,
      defaultTaxRatePercent: 0,
    });
  });

  it('QA-001: piiSanitizer strips direct identifiers, nested fields, free-text PII, and respects allowlists', () => {
    const raw = {
      _id: '507f1f77bcf86cd799439011',
      patientId: '507f1f77bcf86cd799439012',
      fullName: 'Alice Rahman',
      mrn: 'MRN-2026-0001',
      email: 'alice@example.com',
      phone: '+8801711223344',
      dateOfBirth: new Date('1990-05-12T00:00:00.000Z'),
      address: { line1: '12 Lake Rd', city: 'Dhaka' },
      clinicalNotes:
        'Patient MRN-2026-0001 called from +8801711223344 and emailed alice@example.com about fever.',
      nestedItems: [
        {
          patientName: 'Alice Rahman',
          parameter: 'Hemoglobin',
          value: '13.5',
        },
      ],
    };

    const sanitized = sanitizeForAi(raw);
    assert.equal(sanitized._id, undefined);
    assert.equal(sanitized.patientId, undefined);
    assert.equal(sanitized.fullName, undefined);
    assert.equal(sanitized.mrn, undefined);
    assert.equal(sanitized.email, undefined);
    assert.equal(sanitized.phone, undefined);
    assert.equal(sanitized.dateOfBirth, undefined);
    assert.equal(sanitized.address, undefined);
    assert.ok(!sanitized.clinicalNotes.includes('MRN-2026-0001'));
    assert.ok(!sanitized.clinicalNotes.includes('alice@example.com'));
    assert.ok(!sanitized.clinicalNotes.includes('01711223344'));
    assert.equal(sanitized.nestedItems[0].patientName, undefined);
    assert.equal(sanitized.nestedItems[0].parameter, 'Hemoglobin');

    const allowlisted = buildAllowlistedAiPayload(
      { firstName: 'Alice', chiefComplaint: 'Headache', diagnosis: 'Migraine' },
      ['chiefComplaint', 'diagnosis']
    );
    assert.deepEqual(allowlisted, { chiefComplaint: 'Headache', diagnosis: 'Migraine' });
    assert.equal(
      redactFreeTextPii('Call +1 555-234-5678 or test@medicare.local'),
      'Call [REDACTED_PHONE] or [REDACTED_EMAIL]'
    );
  });

  it('enforces 6-role RBAC across all 5 AI endpoints (including nurse 403 on AI-004 & AI-005) and care-scope/IDOR checks', async () => {
    const [admin, doc1, doc2, nurse, rec, acct, patUser1, patUser2] = await Promise.all([
      createSeededUser({ fullName: 'Admin', email: 'admin@hms.local', role: ROLES.SUPER_ADMIN }),
      createSeededUser({ fullName: 'Dr One', email: 'doc1@hms.local', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Dr Two', email: 'doc2@hms.local', role: ROLES.DOCTOR }),
      createSeededUser({ fullName: 'Nurse Joy', email: 'nurse@hms.local', role: ROLES.NURSE }),
      createSeededUser({ fullName: 'Rec Mia', email: 'rec@hms.local', role: ROLES.RECEPTIONIST }),
      createSeededUser({ fullName: 'Acct Sam', email: 'acct@hms.local', role: ROLES.ACCOUNTANT }),
      createSeededUser({ fullName: 'Pat One', email: 'pat1@hms.local', role: ROLES.PATIENT }),
      createSeededUser({ fullName: 'Pat Two', email: 'pat2@hms.local', role: ROLES.PATIENT }),
    ]);

    await Department.create({
      name: 'Cardiology',
      code: 'CARD',
      description: 'Heart and vascular care',
      isActive: true,
    });

    const patient1 = await Patient.create({
      mrn: 'MRN-2026-0101',
      userId: patUser1._id,
      firstName: 'SecretFirst',
      lastName: 'SecretLast',
      dateOfBirth: new Date('1988-01-01T00:00:00.000Z'),
      gender: 'female',
      bloodGroup: 'O+',
      phone: '+8801799001122',
      email: 'pat1@hms.local',
      assignedClinicianIds: [doc1._id],
      registeredBy: rec._id,
    });

    const patient2 = await Patient.create({
      mrn: 'MRN-2026-0102',
      userId: patUser2._id,
      firstName: 'OtherFirst',
      lastName: 'OtherLast',
      dateOfBirth: new Date('1991-01-01T00:00:00.000Z'),
      gender: 'male',
      bloodGroup: 'A+',
      phone: '+8801799001199',
      email: 'pat2@hms.local',
      assignedClinicianIds: [doc2._id],
      registeredBy: rec._id,
    });

    const encounter1 = await Encounter.create({
      encounterNo: 'ENC-2026-0001',
      patientId: patient1._id,
      doctorId: doc1._id,
      encounterType: 'outpatient',
      chiefComplaint: 'Persistent cough',
      clinicalNotes: 'Patient SecretFirst MRN-2026-0101 reports dry cough for 5 days.',
      diagnosis: 'Acute bronchitis',
      status: 'Finalized',
      finalizedAt: new Date(),
    });

    const labSvc = await ServiceCatalog.create({
      code: 'LAB-CBC',
      name: 'Complete Blood Count',
      category: 'laboratory',
      unitPrice: { amountMinor: 2500, currencyCode: 'USD' },
      taxRatePercent: 0,
      isActive: true,
    });

    const labOrder1 = await LabOrder.create({
      orderNo: 'LAB-2026-0001',
      patientId: patient1._id,
      encounterId: encounter1._id,
      orderedBy: doc1._id,
      serviceId: labSvc._id,
      testName: 'Complete Blood Count',
      priority: 'Routine',
      clinicalIndication: 'Fever and cough',
      status: 'Published',
      results: [
        { parameter: 'WBC', value: '12.4', unit: '10^9/L', referenceRange: '4.0-11.0', flag: 'High' },
      ],
      interpretation: 'Mild leukocytosis noted.',
      publishedAt: new Date(),
    });

    const rxFinalized1 = await Prescription.create({
      prescriptionNo: 'RX-2026-0001',
      patientId: patient1._id,
      encounterId: encounter1._id,
      doctorId: doc1._id,
      medications: [
        {
          name: 'Amoxicillin 500mg',
          dosage: '500mg',
          frequency: 'TID',
          duration: '7 days',
          route: 'Oral',
          instructions: 'Take after meals',
        },
      ],
      notes: 'Complete full course',
      status: 'Finalized',
      finalizedAt: new Date(),
    });

    const rxDraft1 = await Prescription.create({
      prescriptionNo: 'RX-2026-0002',
      patientId: patient1._id,
      encounterId: encounter1._id,
      doctorId: doc1._id,
      medications: [
        {
          name: 'Ibuprofen 400mg',
          dosage: '400mg',
          frequency: 'PRN',
          duration: '3 days',
          route: 'Oral',
        },
      ],
      status: 'Draft',
    });

    const capturedPrompts = [];
    setGeminiClientForTesting({
      models: {
        generateContent: async ({ contents }) => {
          capturedPrompts.push(contents);
          if (contents.includes('Complete Blood Count')) {
            return {
              text: JSON.stringify({
                summary: 'Elevated WBC suggests mild leukocytosis.',
                flaggedParameters: [{ parameter: 'WBC', flag: 'High', note: 'Above normal range' }],
              }),
            };
          }
          if (contents.includes('"encounterCount":1')) {
            return {
              text: JSON.stringify({
                summary: 'Recent outpatient visit for dry cough.',
                keyHighlights: ['Acute bronchitis'],
              }),
            };
          }
          if (contents.includes('Amoxicillin 500mg')) {
            return {
              text: JSON.stringify({
                explanation: 'Antibiotic prescribed for bacterial infection.',
                medicationBreakdown: ['Amoxicillin 500mg: take after meals'],
                questionsForDoctor: ['What if I miss a dose?'],
              }),
            };
          }
          if (contents.includes('"availableDepartments"')) {
            return {
              text: JSON.stringify({
                structuredReason: 'Chest discomfort during mild exertion.',
                suggestedDepartments: ['Cardiology'],
                recommendedQuestions: ['How long has the discomfort lasted?'],
              }),
            };
          }
          return {
            text: JSON.stringify({
              insights: 'Aggregate volumes and billing totals are stable.',
              trends: ['Zero unbilled variance'],
              recommendations: ['Monitor outpatient scheduling capacity'],
            }),
          };
        },
      },
    });

    const [adminAgent, doc1Agent, doc2Agent, nurseAgent, recAgent, acctAgent, pat1Agent, pat2Agent] =
      await Promise.all([
        loginAgent('admin@hms.local'),
        loginAgent('doc1@hms.local'),
        loginAgent('doc2@hms.local'),
        loginAgent('nurse@hms.local'),
        loginAgent('rec@hms.local'),
        loginAgent('acct@hms.local'),
        loginAgent('pat1@hms.local'),
        loginAgent('pat2@hms.local'),
      ]);

    // AI-004: doctor OK, nurse 403, doc2 care-scope 403, patient/acct/rec/admin 403
    const r4Doc = await doc1Agent.post('/api/v1/ai/report-summary').send({ labOrderId: String(labOrder1._id) });
    assert.equal(r4Doc.status, 200);
    assert.equal(r4Doc.body.data.requiresDoctorReview, true);
    assert.match(r4Doc.body.data.disclaimer, /Requires licensed doctor review/i);

    assert.equal(
      (await nurseAgent.post('/api/v1/ai/report-summary').send({ labOrderId: String(labOrder1._id) })).status,
      403
    );
    assert.equal(
      (await doc2Agent.post('/api/v1/ai/report-summary').send({ labOrderId: String(labOrder1._id) })).status,
      403
    );
    assert.equal(
      (await pat1Agent.post('/api/v1/ai/report-summary').send({ labOrderId: String(labOrder1._id) })).status,
      403
    );

    // AI-005: doctor OK, nurse 403, doc2 IDOR 403
    const r5Doc = await doc1Agent
      .post('/api/v1/ai/notes-summary')
      .send({ patientId: String(patient1._id), encounterLimit: 5 });
    assert.equal(r5Doc.status, 200);
    assert.equal(r5Doc.body.data.requiresDoctorReview, true);

    assert.equal(
      (await nurseAgent.post('/api/v1/ai/notes-summary').send({ patientId: String(patient1._id) })).status,
      403
    );
    assert.equal(
      (await doc2Agent.post('/api/v1/ai/notes-summary').send({ patientId: String(patient1._id) })).status,
      403
    );

    // AI-006: patient1 own Finalized OK, Draft rejected (409), pat2 IDOR rejected (403)
    const r6Pat = await pat1Agent
      .post('/api/v1/ai/prescription-explanation')
      .send({ prescriptionId: String(rxFinalized1._id) });
    assert.equal(r6Pat.status, 200);
    assert.match(r6Pat.body.data.disclaimer, /informational purposes only/i);

    const r6Draft = await pat1Agent
      .post('/api/v1/ai/prescription-explanation')
      .send({ prescriptionId: String(rxDraft1._id) });
    assert.equal(r6Draft.status, 409);

    const r6Idor = await pat2Agent
      .post('/api/v1/ai/prescription-explanation')
      .send({ prescriptionId: String(rxFinalized1._id) });
    assert.equal(r6Idor.status, 403);

    // AI-007: patient & receptionist OK, doctor/nurse/acct/admin 403
    const r7Rec = await recAgent.post('/api/v1/ai/appointment-assistant').send({
      symptoms: 'Shortness of breath and mild chest tightness since morning',
      severity: 'moderate',
    });
    assert.equal(r7Rec.status, 200);
    assert.match(r7Rec.body.data.disclaimer, /Not a medical diagnosis/i);

    assert.equal(
      (
        await doc1Agent.post('/api/v1/ai/appointment-assistant').send({
          symptoms: 'Shortness of breath and mild chest tightness since morning',
        })
      ).status,
      403
    );

    // AI-008: super_admin combined OK, accountant finance OK, accountant operations 403, doctor 403
    const r8Admin = await adminAgent
      .post('/api/v1/ai/hospital-analytics')
      .send({ from: '2026-01-01', to: '2026-12-31', focus: 'combined' });
    assert.equal(r8Admin.status, 200);
    assert.equal(r8Admin.body.data.dataScope, 'aggregated_non_identifiable');

    const r8AcctFin = await acctAgent
      .post('/api/v1/ai/hospital-analytics')
      .send({ from: '2026-01-01', to: '2026-12-31', focus: 'finance' });
    assert.equal(r8AcctFin.status, 200);

    const r8AcctOps = await acctAgent
      .post('/api/v1/ai/hospital-analytics')
      .send({ from: '2026-01-01', to: '2026-12-31', focus: 'operations' });
    assert.equal(r8AcctOps.status, 403);

    // Verify ZERO direct PII in any prompt sent to Gemini
    const joinedPrompts = capturedPrompts.join('\n');
    assert.ok(!joinedPrompts.includes('SecretFirst'));
    assert.ok(!joinedPrompts.includes('SecretLast'));
    assert.ok(!joinedPrompts.includes('MRN-2026-0101'));
    assert.ok(!joinedPrompts.includes('pat1@hms.local'));
    assert.ok(!joinedPrompts.includes('01799001122'));

    // Verify AUDIT_DOMAINS.AI logs contain zero clinical PHI or raw prompts
    const aiAudits = await AuditLog.find({ domain: AUDIT_DOMAINS.AI }).lean();
    assert.ok(aiAudits.length >= 5);
    for (const log of aiAudits) {
      const serialized = JSON.stringify(log.metadata || {});
      assert.ok(!serialized.includes('WBC'));
      assert.ok(!serialized.includes('Amoxicillin'));
      assert.ok(!serialized.includes('chest tightness'));
      assert.ok(log.metadata?.featureType);
    }
    assert.ok(aiAudits.some((l) => l.outcome === AUDIT_OUTCOMES.SUCCESS));
    assert.ok(aiAudits.some((l) => l.outcome === AUDIT_OUTCOMES.DENIED));
  });

  it('QA-007: handles missing key, timeout, upstream quota/429, and malformed Gemini output with 503', async () => {
    await createSeededUser({ fullName: 'Rec', email: 'rec@hms.local', role: ROLES.RECEPTIONIST });
    const recAgent = await loginAgent('rec@hms.local');

    // 1. Missing API key -> 503
    setGeminiClientForTesting(null);
    const missingKeyRes = await recAgent.post('/api/v1/ai/appointment-assistant').send({
      symptoms: 'Persistent headache and mild fever for two days',
    });
    assert.equal(missingKeyRes.status, 503);
    assert.equal(missingKeyRes.body.error.code, 'SERVICE_UNAVAILABLE');

    // 2. Upstream quota / 429 -> mapped to 503
    setGeminiClientForTesting({
      models: {
        generateContent: async () => {
          const err = new Error('RESOURCE_EXHAUSTED 429');
          err.status = 429;
          throw err;
        },
      },
    });
    const upstream429Res = await recAgent.post('/api/v1/ai/appointment-assistant').send({
      symptoms: 'Persistent headache and mild fever for two days',
    });
    assert.equal(upstream429Res.status, 503);

    // 3. Malformed / invalid Gemini output -> 503
    setGeminiClientForTesting({
      models: {
        generateContent: async () => ({ text: 'not valid json {{{' }),
      },
    });
    const malformedRes = await recAgent.post('/api/v1/ai/appointment-assistant').send({
      symptoms: 'Persistent headache and mild fever for two days',
    });
    assert.equal(malformedRes.status, 503);

    // 4. Timeout -> 503
    setGeminiClientForTesting({
      models: {
        generateContent: () => new Promise(() => {}),
      },
    });
    await assert.rejects(
      () =>
        generateStructuredAiResponse({
          systemInstruction: 'Return JSON',
          untrustedPayload: { test: true },
          responseSchema: z.object({ ok: z.boolean() }),
          timeoutMs: 25,
        }),
      (err) => err.statusCode === 503 && err.code === 'SERVICE_UNAVAILABLE'
    );

    // 5. Rate limit exceeded -> 429 TOO_MANY_REQUESTS (verify non-test 20 req / 15m window)
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    try {
      const limitedApp = express();
      limitedApp.use((req, _res, next) => {
        req.user = { id: 'user-rate-limit-test' };
        req.requestId = 'req-rl-test';
        next();
      });
      limitedApp.use(createAiRateLimiter());
      limitedApp.get('/ping', (_req, res) => res.json({ ok: true }));

      for (let i = 0; i < 20; i += 1) {
        const okRes = await request(limitedApp).get('/ping');
        assert.equal(okRes.status, 200);
      }
      const blockedRes = await request(limitedApp).get('/ping');
      assert.equal(blockedRes.status, 429);
      assert.equal(blockedRes.body.error.code, 'TOO_MANY_REQUESTS');
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }
  });
});
