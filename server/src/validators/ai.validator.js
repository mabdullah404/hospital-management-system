import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ObjectId');

const dateStringSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

export const reportSummaryBodySchema = z
  .object({
    labOrderId: objectIdSchema,
  })
  .strict();

export const notesSummaryBodySchema = z
  .object({
    patientId: objectIdSchema,
    encounterLimit: z.coerce.number().int().min(1).max(10).optional().default(5),
  })
  .strict();

export const prescriptionExplanationBodySchema = z
  .object({
    prescriptionId: objectIdSchema,
  })
  .strict();

export const appointmentAssistantBodySchema = z
  .object({
    symptoms: z
      .string()
      .trim()
      .min(10, 'Please provide at least 10 characters describing your symptoms or visit reason.')
      .max(1000, 'Symptoms description cannot exceed 1000 characters.'),
    preferredDate: dateStringSchema.optional(),
    severity: z.enum(['mild', 'moderate', 'severe']).optional(),
  })
  .strict();

export const hospitalAnalyticsBodySchema = z
  .object({
    from: dateStringSchema,
    to: dateStringSchema,
    focus: z.enum(['operations', 'finance', 'combined']).optional(),
  })
  .strict()
  .refine((data) => data.from <= data.to, {
    message: '`from` date must be on or before `to` date',
    path: ['from'],
  });
