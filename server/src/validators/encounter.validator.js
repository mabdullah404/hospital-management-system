import { z } from 'zod';
import { ENCOUNTER_STATUSES, ENCOUNTER_TYPES } from '../models/Encounter.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const encounterIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid encounter ID format'),
});

export const listEncountersQuerySchema = z.object({
  patientId: z.string().regex(objectIdRegex, 'Invalid patientId format').optional(),
  status: z.enum(ENCOUNTER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createEncounterSchema = z
  .object({
    patientId: z
      .string({ required_error: 'patientId is required' })
      .regex(objectIdRegex, 'Invalid patientId format'),
    appointmentId: z
      .string()
      .regex(objectIdRegex, 'Invalid appointmentId format')
      .nullable()
      .optional(),
    admissionId: z
      .string()
      .regex(objectIdRegex, 'Invalid admissionId format')
      .nullable()
      .optional(),
    encounterType: z.enum(ENCOUNTER_TYPES, {
      errorMap: () => ({ message: 'Invalid encounterType specified' }),
    }),
    chiefComplaint: z
      .string({ required_error: 'chiefComplaint is required' })
      .trim()
      .min(2, 'chiefComplaint must be at least 2 characters')
      .max(1000, 'chiefComplaint cannot exceed 1000 characters'),
    clinicalNotes: z
      .string({ required_error: 'clinicalNotes is required' })
      .trim()
      .min(2, 'clinicalNotes must be at least 2 characters')
      .max(10000, 'clinicalNotes cannot exceed 10000 characters'),
    diagnosis: z
      .string()
      .trim()
      .max(1000, 'diagnosis cannot exceed 1000 characters')
      .optional()
      .default(''),
    careInstructions: z
      .string()
      .trim()
      .max(2000, 'careInstructions cannot exceed 2000 characters')
      .optional()
      .default(''),
  })
  .strict();

export const patchEncounterSchema = z
  .object({
    chiefComplaint: z
      .string()
      .trim()
      .min(2, 'chiefComplaint must be at least 2 characters')
      .max(1000, 'chiefComplaint cannot exceed 1000 characters')
      .optional(),
    clinicalNotes: z
      .string()
      .trim()
      .min(2, 'clinicalNotes must be at least 2 characters')
      .max(10000, 'clinicalNotes cannot exceed 10000 characters')
      .optional(),
    diagnosis: z
      .string()
      .trim()
      .max(1000, 'diagnosis cannot exceed 1000 characters')
      .optional(),
    careInstructions: z
      .string()
      .trim()
      .max(2000, 'careInstructions cannot exceed 2000 characters')
      .optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one clinical field to update',
  });

export const finalizeEncounterSchema = z
  .object({
    completeAppointment: z.boolean().optional(),
  })
  .strict()
  .optional()
  .default({});

export const addAddendumSchema = z
  .object({
    note: z
      .string({ required_error: 'Addendum note is required' })
      .trim()
      .min(1, 'Addendum note cannot be empty')
      .max(2000, 'Addendum note cannot exceed 2000 characters'),
  })
  .strict();
