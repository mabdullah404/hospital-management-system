import { z } from 'zod';
import { ADMISSION_STATUSES } from '../models/Admission.js';
import { WARD_TYPES } from '../models/Ward.js';

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export const admissionIdParamSchema = z
  .object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid admission id'),
  })
  .strict();

export const listAdmissionsQuerySchema = z.object({
  patientId: z.string().regex(OBJECT_ID_REGEX, 'Invalid patientId').optional(),
  status: z.enum(ADMISSION_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createAdmissionSchema = z
  .object({
    patientId: z.string().regex(OBJECT_ID_REGEX, 'Valid patientId is required'),
    sourceAppointmentId: z
      .string()
      .regex(OBJECT_ID_REGEX, 'Invalid sourceAppointmentId')
      .optional()
      .nullable(),
    requestedWardType: z.enum(WARD_TYPES),
    admittingDiagnosis: z
      .string()
      .trim()
      .min(2, 'admittingDiagnosis is required')
      .max(1000, 'admittingDiagnosis cannot exceed 1000 characters'),
  })
  .strict();

export const admitPatientSchema = z
  .object({
    bedId: z.string().regex(OBJECT_ID_REGEX, 'Valid bedId is required'),
  })
  .strict();

export const transferBedSchema = z
  .object({
    newBedId: z.string().regex(OBJECT_ID_REGEX, 'Valid newBedId is required'),
    reason: z
      .string()
      .trim()
      .min(2, 'Transfer reason is required')
      .max(300, 'Reason cannot exceed 300 characters'),
  })
  .strict();

export const dischargeInitiateSchema = z
  .object({
    dischargeSummary: z
      .string()
      .trim()
      .min(5, 'dischargeSummary must be at least 5 characters')
      .max(5000, 'dischargeSummary cannot exceed 5000 characters'),
  })
  .strict();
