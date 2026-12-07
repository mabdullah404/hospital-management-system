import { z } from 'zod';
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../errors/AppError.js';
import { Department } from '../models/Department.js';
import { Encounter } from '../models/Encounter.js';
import { LabOrder } from '../models/LabOrder.js';
import { Patient } from '../models/Patient.js';
import { Prescription } from '../models/Prescription.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { buildAllowlistedAiPayload, sanitizeForAi } from '../utils/piiSanitizer.js';
import { recordAuditEvent } from './audit.service.js';
import { generateStructuredAiResponse } from './gemini.service.js';
import { assertClinicalPatientAccess } from './patient.service.js';
import {
  getAdminOverview,
  getAppointmentReport,
  getFinancialReport,
} from './report.service.js';

const REPORT_SUMMARY_DISCLAIMER =
  'Assistive AI summary only. Requires licensed doctor review before clinical decisions.';
const NOTES_SUMMARY_DISCLAIMER =
  'Assistive AI summary only. Requires licensed doctor review before clinical decisions.';
const PRESCRIPTION_EXPLANATION_DISCLAIMER =
  'For informational purposes only. Follow your licensed doctor and pharmacist instructions; never change dosage without medical advice.';
const APPOINTMENT_ASSISTANT_DISCLAIMER =
  'Not a medical diagnosis or emergency triage. Booking guidance only. If you have severe chest pain, difficulty breathing, or life-threatening symptoms, seek immediate emergency care.';
const HOSPITAL_ANALYTICS_DISCLAIMER =
  'Generated strictly from aggregated, non-identifiable facility metrics. Verify against official reports before policy decisions.';

const reportSummaryOutputSchema = z.object({
  summary: z.string().min(1).max(4000),
  flaggedParameters: z
    .array(
      z.union([
        z.string(),
        z.object({
          parameter: z.string(),
          flag: z.string().optional(),
          note: z.string().optional(),
        }),
      ])
    )
    .default([]),
});

const notesSummaryOutputSchema = z.object({
  summary: z.string().min(1).max(4000),
  keyHighlights: z.array(z.string()).default([]),
});

const prescriptionExplanationOutputSchema = z.object({
  explanation: z.string().min(1).max(4000),
  medicationBreakdown: z
    .array(
      z.union([
        z.string(),
        z.object({
          medication: z.string(),
          purpose: z.string().optional(),
          usageNote: z.string().optional(),
        }),
      ])
    )
    .default([]),
  questionsForDoctor: z.array(z.string()).default([]),
});

const appointmentAssistantOutputSchema = z.object({
  structuredReason: z.string().min(1).max(2000),
  suggestedDepartments: z.array(z.string()).default([]),
  recommendedQuestions: z.array(z.string()).default([]),
});

const hospitalAnalyticsOutputSchema = z.object({
  insights: z.string().min(1).max(4000),
  trends: z.array(z.string()).default([]),
  recommendations: z.array(z.string()).default([]),
});

async function recordAiAudit({
  actor,
  featureType,
  resourceType,
  resourceId = null,
  outcome,
  statusCode,
  latencyMs,
  ipAddress = null,
}) {
  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: `AI_${featureType.toUpperCase()}`,
    domain: AUDIT_DOMAINS.AI,
    resourceType,
    resourceId,
    outcome,
    metadata: {
      featureType,
      statusCode,
      latencyMs,
    },
    ipAddress,
  });
}

async function runWithAiAudit(
  { actor, featureType, resourceType, resourceId = null, ipAddress = null },
  fn
) {
  const startedAt = Date.now();
  try {
    const result = await fn();
    await recordAiAudit({
      actor,
      featureType,
      resourceType,
      resourceId,
      outcome: AUDIT_OUTCOMES.SUCCESS,
      statusCode: 200,
      latencyMs: Date.now() - startedAt,
      ipAddress,
    });
    return result;
  } catch (err) {
    const statusCode = err?.statusCode || 500;
    const outcome = statusCode === 403 ? AUDIT_OUTCOMES.DENIED : AUDIT_OUTCOMES.FAILURE;
    await recordAiAudit({
      actor,
      featureType,
      resourceType,
      resourceId,
      outcome,
      statusCode,
      latencyMs: Date.now() - startedAt,
      ipAddress,
    }).catch(() => {});
    throw err;
  }
}

/**
 * AI-004: Medical Report Summarizer (doctor only, care-scope verified, de-identified LabOrder).
 */
export async function summarizeLabReport({ labOrderId }, actor, ipAddress = null) {
  if (actor.role !== ROLES.DOCTOR) {
    throw new AuthorizationError('Only doctors may generate AI lab report summaries.');
  }

  return runWithAiAudit(
    {
      actor,
      featureType: 'report_summary',
      resourceType: 'LabOrder',
      resourceId: labOrderId,
      ipAddress,
    },
    async () => {
      const labOrder = await LabOrder.findById(labOrderId).lean();
      if (!labOrder) {
        throw new NotFoundError('Lab order not found.');
      }

      const patient = await Patient.findById(labOrder.patientId).lean();
      if (!patient) {
        throw new NotFoundError('Patient record not found.');
      }

      await assertClinicalPatientAccess(actor, patient, ipAddress);

      if (labOrder.status !== 'Published' || !labOrder.results?.length) {
        throw new ValidationError(
          'AI report summary requires a published lab order with structured results.'
        );
      }

      const knownNames = [patient.firstName, patient.lastName].filter(Boolean);
      const sanitizedPayload = {
        testName: labOrder.testName,
        priority: labOrder.priority,
        clinicalIndication: sanitizeForAi(labOrder.clinicalIndication || '', knownNames),
        interpretation: sanitizeForAi(labOrder.interpretation || '', knownNames),
        results: (labOrder.results || []).map((item) =>
          buildAllowlistedAiPayload(
            item,
            ['parameter', 'value', 'unit', 'referenceRange', 'flag'],
            knownNames
          )
        ),
      };

      const aiResult = await generateStructuredAiResponse({
        systemInstruction: [
          'You are a clinical documentation assistant for licensed doctors.',
          'Summarize the de-identified lab test results clearly and objectively.',
          'Never invent patient identifiers or prescribe treatments.',
          'Respond strictly as JSON with keys: summary (string) and flaggedParameters (array of strings or {parameter, flag, note}).',
        ].join(' '),
        untrustedPayload: sanitizedPayload,
        responseSchema: reportSummaryOutputSchema,
      });

      return {
        summary: aiResult.summary,
        flaggedParameters: aiResult.flaggedParameters,
        requiresDoctorReview: true,
        disclaimer: REPORT_SUMMARY_DISCLAIMER,
      };
    }
  );
}

/**
 * AI-005: Doctor Notes Summarizer (doctor only, care-scope verified, de-identified Encounters).
 */
export async function summarizeDoctorNotes(
  { patientId, encounterLimit = 5 },
  actor,
  ipAddress = null
) {
  if (actor.role !== ROLES.DOCTOR) {
    throw new AuthorizationError('Only doctors may generate AI clinical note summaries.');
  }

  return runWithAiAudit(
    {
      actor,
      featureType: 'notes_summary',
      resourceType: 'Patient',
      resourceId: patientId,
      ipAddress,
    },
    async () => {
      const patient = await Patient.findById(patientId).lean();
      if (!patient) {
        throw new NotFoundError('Patient record not found.');
      }

      await assertClinicalPatientAccess(actor, patient, ipAddress);

      const encounters = await Encounter.find({
        patientId: patient._id,
        $or: [{ status: 'Finalized' }, { doctorId: actor.id }],
      })
        .sort({ createdAt: -1 })
        .limit(encounterLimit)
        .lean();

      if (!encounters.length) {
        throw new NotFoundError('No authorized clinical encounters found to summarize.');
      }

      const knownNames = [patient.firstName, patient.lastName].filter(Boolean);
      const sanitizedPayload = {
        encounterCount: encounters.length,
        encounters: encounters.map((enc) =>
          buildAllowlistedAiPayload(
            enc,
            [
              'encounterType',
              'chiefComplaint',
              'clinicalNotes',
              'diagnosis',
              'careInstructions',
              'status',
              'createdAt',
            ],
            knownNames
          )
        ),
      };

      const aiResult = await generateStructuredAiResponse({
        systemInstruction: [
          'You are a clinical documentation assistant for licensed doctors.',
          'Summarize the de-identified encounter notes chronologically and highlight key clinical themes.',
          'Do not fabricate facts or output any personal identifiers.',
          'Respond strictly as JSON with keys: summary (string) and keyHighlights (array of strings).',
        ].join(' '),
        untrustedPayload: sanitizedPayload,
        responseSchema: notesSummaryOutputSchema,
      });

      return {
        summary: aiResult.summary,
        keyHighlights: aiResult.keyHighlights,
        requiresDoctorReview: true,
        disclaimer: NOTES_SUMMARY_DISCLAIMER,
      };
    }
  );
}

/**
 * AI-006: Prescription Explanation (patient own Finalized OR doctor care-scope).
 */
export async function explainPrescription({ prescriptionId }, actor, ipAddress = null) {
  if (![ROLES.DOCTOR, ROLES.PATIENT].includes(actor.role)) {
    throw new AuthorizationError('You do not have permission to access prescription explanations.');
  }

  return runWithAiAudit(
    {
      actor,
      featureType: 'prescription_explanation',
      resourceType: 'Prescription',
      resourceId: prescriptionId,
      ipAddress,
    },
    async () => {
      const prescription = await Prescription.findById(prescriptionId).lean();
      if (!prescription) {
        throw new NotFoundError('Prescription not found.');
      }

      const patient = await Patient.findById(prescription.patientId).lean();
      if (!patient) {
        throw new NotFoundError('Patient record not found.');
      }

      if (actor.role === ROLES.PATIENT) {
        if (String(patient.userId) !== String(actor.id)) {
          throw new AuthorizationError('Patients may only explain their own prescriptions.');
        }
      } else {
        await assertClinicalPatientAccess(actor, patient, ipAddress);
      }

      if (prescription.status !== 'Finalized') {
        throw new ConflictError(
          'Prescription explanation is only available for finalized prescriptions.'
        );
      }

      const knownNames = [patient.firstName, patient.lastName].filter(Boolean);
      const sanitizedPayload = {
        notes: sanitizeForAi(prescription.notes || '', knownNames),
        medications: (prescription.medications || []).map((med) =>
          buildAllowlistedAiPayload(
            med,
            ['name', 'dosage', 'frequency', 'duration', 'route', 'instructions'],
            knownNames
          )
        ),
      };

      const aiResult = await generateStructuredAiResponse({
        systemInstruction: [
          'You are a patient-friendly medication education assistant.',
          'Explain the listed medications in plain, accessible language.',
          'NEVER recommend changing, stopping, or adjusting medication or dosage.',
          'Respond strictly as JSON with keys: explanation (string), medicationBreakdown (array of strings or {medication, purpose, usageNote}), and questionsForDoctor (array of strings).',
        ].join(' '),
        untrustedPayload: sanitizedPayload,
        responseSchema: prescriptionExplanationOutputSchema,
      });

      return {
        explanation: aiResult.explanation,
        medicationBreakdown: aiResult.medicationBreakdown,
        questionsForDoctor: aiResult.questionsForDoctor,
        disclaimer: PRESCRIPTION_EXPLANATION_DISCLAIMER,
      };
    }
  );
}

/**
 * AI-007: AI Appointment Assistant (patient & receptionist, non-diagnostic intake & department matching).
 */
export async function assistAppointmentIntake(
  { symptoms, preferredDate = null, severity = null },
  actor,
  ipAddress = null
) {
  if (![ROLES.PATIENT, ROLES.RECEPTIONIST].includes(actor.role)) {
    throw new AuthorizationError('Only patients and receptionists may use the appointment assistant.');
  }

  return runWithAiAudit(
    {
      actor,
      featureType: 'appointment_assistant',
      resourceType: 'Department',
      resourceId: null,
      ipAddress,
    },
    async () => {
      const departments = await Department.find({ isActive: true })
        .select('name code description')
        .sort({ name: 1 })
        .lean();

      const sanitizedPayload = {
        symptoms: sanitizeForAi(symptoms),
        preferredDate: preferredDate || null,
        severity: severity || null,
        availableDepartments: departments.map((dept) =>
          buildAllowlistedAiPayload(dept, ['name', 'code', 'description'])
        ),
      };

      const aiResult = await generateStructuredAiResponse({
        systemInstruction: [
          'You are a non-diagnostic hospital booking intake assistant.',
          'Organize the reported symptoms into a concise visit reason and match only against availableDepartments.',
          'NEVER diagnose conditions, prescribe medications, or claim emergency triage capability.',
          'If symptoms sound severe or urgent, advise seeking immediate emergency care.',
          'Respond strictly as JSON with keys: structuredReason (string), suggestedDepartments (array of strings), and recommendedQuestions (array of strings).',
        ].join(' '),
        untrustedPayload: sanitizedPayload,
        responseSchema: appointmentAssistantOutputSchema,
      });

      return {
        structuredReason: aiResult.structuredReason,
        suggestedDepartments: aiResult.suggestedDepartments,
        recommendedQuestions: aiResult.recommendedQuestions,
        disclaimer: APPOINTMENT_ASSISTANT_DISCLAIMER,
      };
    }
  );
}

/**
 * AI-008: AI Hospital Analytics (super_admin & accountant, strictly aggregated non-identifiable metrics).
 */
export async function analyzeHospitalMetrics(
  { from, to, focus },
  actor,
  ipAddress = null
) {
  if (![ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT].includes(actor.role)) {
    throw new AuthorizationError('Only super_admin and accountant may run AI hospital analytics.');
  }

  const effectiveFocus =
    actor.role === ROLES.ACCOUNTANT ? 'finance' : focus || 'combined';

  if (actor.role === ROLES.ACCOUNTANT && focus && focus !== 'finance') {
    throw new AuthorizationError('Accountant AI analytics is restricted to finance focus only.');
  }

  return runWithAiAudit(
    {
      actor,
      featureType: 'hospital_analytics',
      resourceType: 'Report',
      resourceId: null,
      ipAddress,
    },
    async () => {
      const aggregatePayload = {
        period: { from, to },
        focus: effectiveFocus,
      };

      if (effectiveFocus === 'operations' || effectiveFocus === 'combined') {
        const [overview, appointments] = await Promise.all([
          getAdminOverview(),
          getAppointmentReport({ from, to }, actor),
        ]);
        aggregatePayload.operations = sanitizeForAi({
          staffCountByRole: overview.staffCountByRole,
          patientCount: overview.patientCount,
          todayAppointmentsByStatus: overview.todayAppointmentsByStatus,
          bedOccupancy: overview.bedOccupancy,
          appointmentSummary: appointments.summary,
          appointmentsByDepartment: appointments.byDepartment,
        });
      }

      if (effectiveFocus === 'finance' || effectiveFocus === 'combined') {
        const financial = await getFinancialReport({ from, to }, actor);
        aggregatePayload.finance = sanitizeForAi({
          currency: financial.currency,
          summary: financial.summary,
          ...(financial.byCategory ? { byCategory: financial.byCategory } : {}),
          ...(financial.byPaymentMethod ? { byPaymentMethod: financial.byPaymentMethod } : {}),
        });
      }

      const aiResult = await generateStructuredAiResponse({
        systemInstruction: [
          'You are a hospital operations and finance analytics assistant.',
          'Analyze ONLY the anonymized numerical facility aggregates provided.',
          'Never reference individual patients or fabricate unprovided figures.',
          'Respond strictly as JSON with keys: insights (string), trends (array of strings), and recommendations (array of strings).',
        ].join(' '),
        untrustedPayload: aggregatePayload,
        responseSchema: hospitalAnalyticsOutputSchema,
      });

      return {
        insights: aiResult.insights,
        trends: aiResult.trends,
        recommendations: aiResult.recommendations,
        dataScope: 'aggregated_non_identifiable',
        disclaimer: HOSPITAL_ANALYTICS_DISCLAIMER,
      };
    }
  );
}
