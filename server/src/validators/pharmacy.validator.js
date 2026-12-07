import { z } from 'zod';
import { MEDICATION_FORMS } from '../models/Medication.js';
import { DISPENSE_STATUSES } from '../models/Prescription.js';

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

const moneyMinorSchema = z
  .object({
    amountMinor: z.number().int('amountMinor must be an integer').min(0),
    currencyCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'currencyCode must be a 3-letter ISO code')
      .default('USD'),
  })
  .strict();

export const medicationIdParamSchema = z
  .object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid medication id'),
  })
  .strict();

export const prescriptionIdParamSchema = z
  .object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid prescription id'),
  })
  .strict();

export const listMedicationsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  lowStockOnly: z.enum(['true', 'false']).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createMedicationSchema = z
  .object({
    sku: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(120),
    genericName: z.string().trim().max(120).optional().default(''),
    form: z.enum(MEDICATION_FORMS),
    strength: z.string().trim().min(1).max(60),
    stockQuantity: z.number().int('stockQuantity must be an integer').min(0).default(0),
    reorderLevel: z.number().int('reorderLevel must be an integer').min(0).default(10),
    unitPrice: moneyMinorSchema,
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const updateMedicationSchema = z
  .object({
    sku: z.string().trim().min(2).max(40).optional(),
    name: z.string().trim().min(2).max(120).optional(),
    genericName: z.string().trim().max(120).optional(),
    form: z.enum(MEDICATION_FORMS).optional(),
    strength: z.string().trim().min(1).max(60).optional(),
    reorderLevel: z.number().int('reorderLevel must be an integer').min(0).optional(),
    unitPrice: moneyMinorSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field is required',
  });

export const adjustStockSchema = z
  .object({
    delta: z
      .number()
      .int('Stock delta must be an integer')
      .refine((v) => v !== 0, 'Stock delta must be non-zero'),
    reason: z.string().trim().min(2, 'Adjustment reason is required').max(300),
  })
  .strict();

export const dispenseQueueQuerySchema = z.object({
  dispenseStatus: z.enum([...DISPENSE_STATUSES, 'All']).optional().default('Pending'),
  search: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const dispensePrescriptionSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            medicationId: z.string().regex(OBJECT_ID_REGEX, 'Valid medicationId is required'),
            quantityDispensed: z.number().int('quantityDispensed must be an integer').min(1),
          })
          .strict()
      )
      .min(1, 'At least one medication item is required')
      .max(20),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();
