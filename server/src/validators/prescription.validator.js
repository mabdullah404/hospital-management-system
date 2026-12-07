import { z } from 'zod';
import { PRESCRIPTION_STATUSES } from '../models/Prescription.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const prescriptionIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid prescription ID format'),
});

export const listPrescriptionsQuerySchema = z.object({
  patientId: z.string().regex(objectIdRegex, 'Invalid patientId format').optional(),
  encounterId: z.string().regex(objectIdRegex, 'Invalid encounterId format').optional(),
  status: z.enum(PRESCRIPTION_STATUSES).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const medicationItemSchema = z
  .object({
    medicationId: z
      .string()
      .regex(objectIdRegex, 'Invalid medicationId format')
      .nullable()
      .optional(),
    name: z
      .string({ required_error: 'Medication name is required' })
      .trim()
      .min(1, 'Medication name is required')
      .max(150, 'Medication name cannot exceed 150 characters'),
    dosage: z
      .string({ required_error: 'Dosage is required' })
      .trim()
      .min(1, 'Dosage is required')
      .max(100, 'Dosage cannot exceed 100 characters'),
    frequency: z
      .string({ required_error: 'Frequency is required' })
      .trim()
      .min(1, 'Frequency is required')
      .max(100, 'Frequency cannot exceed 100 characters'),
    duration: z
      .string({ required_error: 'Duration is required' })
      .trim()
      .min(1, 'Duration is required')
      .max(100, 'Duration cannot exceed 100 characters'),
    route: z
      .string({ required_error: 'Route is required' })
      .trim()
      .min(1, 'Route is required')
      .max(60, 'Route cannot exceed 60 characters'),
    instructions: z
      .string()
      .trim()
      .max(500, 'Medication instructions cannot exceed 500 characters')
      .optional()
      .default(''),
    quantityPrescribed: z
      .number()
      .int('Prescribed quantity must be an integer')
      .min(1, 'Prescribed quantity must be at least 1')
      .max(10000, 'Prescribed quantity cannot exceed 10000')
      .nullable()
      .optional(),
  })
  .strict();

export const createPrescriptionSchema = z
  .object({
    encounterId: z
      .string({ required_error: 'encounterId is required' })
      .regex(objectIdRegex, 'Invalid encounterId format'),
    medications: z
      .array(medicationItemSchema, { required_error: 'At least one medication is required' })
      .min(1, 'At least one medication is required')
      .max(20, 'Prescription cannot exceed 20 medications'),
    notes: z
      .string()
      .trim()
      .max(1000, 'Prescription notes cannot exceed 1000 characters')
      .optional()
      .default(''),
    finalize: z.boolean().optional().default(false),
  })
  .strict();

export const patchPrescriptionSchema = z
  .object({
    medications: z
      .array(medicationItemSchema)
      .min(1, 'At least one medication is required')
      .max(20, 'Prescription cannot exceed 20 medications')
      .optional(),
    notes: z
      .string()
      .trim()
      .max(1000, 'Prescription notes cannot exceed 1000 characters')
      .optional(),
  })
  .strict()
  .refine((data) => data.medications !== undefined || data.notes !== undefined, {
    message: 'Provide medications or notes to update',
  });
