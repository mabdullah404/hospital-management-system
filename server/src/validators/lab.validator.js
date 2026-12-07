import { z } from 'zod';
import { LAB_PRIORITIES, LAB_RESULT_FLAGS, LAB_STATUSES } from '../models/LabOrder.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const labIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid lab order ID format'),
});

export const listLabsQuerySchema = z.object({
  patientId: z.string().regex(objectIdRegex, 'Invalid patientId format').optional(),
  status: z.enum(LAB_STATUSES).optional(),
  priority: z.enum(LAB_PRIORITIES).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createLabOrderSchema = z
  .object({
    patientId: z
      .string({ required_error: 'patientId is required' })
      .regex(objectIdRegex, 'Invalid patientId format'),
    encounterId: z
      .string()
      .regex(objectIdRegex, 'Invalid encounterId format')
      .nullable()
      .optional(),
    admissionId: z
      .string()
      .regex(objectIdRegex, 'Invalid admissionId format')
      .nullable()
      .optional(),
    serviceId: z
      .string({ required_error: 'serviceId is required' })
      .regex(objectIdRegex, 'Invalid serviceId format'),
    priority: z.enum(LAB_PRIORITIES).optional().default('Routine'),
    clinicalIndication: z
      .string()
      .trim()
      .max(500, 'clinicalIndication cannot exceed 500 characters')
      .optional()
      .default(''),
  })
  .strict();

export const updateLabStatusSchema = z
  .object({
    status: z.enum(['Sample_Collected', 'In_Progress', 'Cancelled'], {
      errorMap: () => ({ message: 'Invalid target lab status specified' }),
    }),
  })
  .strict();

const labResultItemSchema = z
  .object({
    parameter: z
      .string({ required_error: 'Result parameter is required' })
      .trim()
      .min(1, 'Result parameter is required')
      .max(120, 'Parameter name cannot exceed 120 characters'),
    value: z
      .string({ required_error: 'Result value is required' })
      .trim()
      .min(1, 'Result value is required')
      .max(120, 'Result value cannot exceed 120 characters'),
    unit: z.string().trim().max(40, 'Unit cannot exceed 40 characters').optional().default(''),
    referenceRange: z
      .string()
      .trim()
      .max(100, 'Reference range cannot exceed 100 characters')
      .optional()
      .default(''),
    flag: z.enum(LAB_RESULT_FLAGS).optional().default('Normal'),
  })
  .strict();

export const updateLabResultsSchema = z
  .object({
    results: z
      .array(labResultItemSchema)
      .max(50, 'Results cannot exceed 50 parameters')
      .optional(),
    interpretation: z
      .string()
      .trim()
      .max(2000, 'Interpretation cannot exceed 2000 characters')
      .optional(),
    publish: z.boolean().optional().default(false),
  })
  .strict()
  .refine(
    (data) =>
      data.results !== undefined || data.interpretation !== undefined || data.publish === true,
    { message: 'Provide results, interpretation, or publish flag' }
  );
