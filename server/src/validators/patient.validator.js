import { z } from 'zod';
import {
  ALLERGY_SEVERITIES,
  BLOOD_GROUPS,
  PATIENT_GENDERS,
} from '../models/Patient.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const objectIdSchema = z.string().regex(objectIdRegex, 'Invalid ID format');

const addressSchema = z
  .object({
    line1: z.string().trim().max(150).optional().default(''),
    city: z.string().trim().max(80).optional().default(''),
    state: z.string().trim().max(80).optional().default(''),
    postalCode: z.string().trim().max(20).optional().default(''),
  })
  .strict();

const emergencyContactSchema = z
  .object({
    name: z.string().trim().max(100).optional().default(''),
    relationship: z.string().trim().max(60).optional().default(''),
    phone: z.string().trim().max(30).optional().default(''),
  })
  .strict();

const allergyItemSchema = z
  .object({
    substance: z
      .string({ required_error: 'Allergy substance is required' })
      .trim()
      .min(1, 'Allergy substance is required')
      .max(100, 'Substance cannot exceed 100 characters'),
    reaction: z.string().trim().max(150).optional().default(''),
    severity: z.enum(ALLERGY_SEVERITIES).optional().default('mild'),
    recordedAt: z.coerce.date().optional(),
  })
  .strict();

const dateOfBirthSchema = z.coerce
  .date({ invalid_type_error: 'Please provide a valid date of birth' })
  .refine((date) => !Number.isNaN(date.getTime()) && date <= new Date(), {
    message: 'Date of birth cannot be in the future',
  });

export const patientIdParamSchema = z.object({
  id: objectIdSchema,
});

export const listPatientsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  gender: z.enum(PATIENT_GENDERS).optional(),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createPatientSchema = z
  .object({
    firstName: z
      .string({ required_error: 'First name is required' })
      .trim()
      .min(1, 'First name is required')
      .max(60, 'First name cannot exceed 60 characters'),
    lastName: z
      .string({ required_error: 'Last name is required' })
      .trim()
      .min(1, 'Last name is required')
      .max(60, 'Last name cannot exceed 60 characters'),
    dateOfBirth: dateOfBirthSchema,
    gender: z.enum(PATIENT_GENDERS, {
      errorMap: () => ({ message: 'Invalid gender specified' }),
    }),
    bloodGroup: z.enum(BLOOD_GROUPS).optional().default('Unknown'),
    phone: z
      .string({ required_error: 'Phone number is required' })
      .trim()
      .min(6, 'Phone number must be at least 6 characters')
      .max(30, 'Phone number cannot exceed 30 characters'),
    email: z.string().trim().email('Please provide a valid email address').nullable().optional(),
    address: addressSchema.optional(),
    emergencyContact: emergencyContactSchema.optional(),
    assignedClinicianIds: z.array(objectIdSchema).max(20).optional(),
    createPortalAccount: z.boolean().optional().default(false),
    portalPassword: z
      .string()
      .min(8, 'Portal password must be at least 8 characters')
      .max(128, 'Portal password cannot exceed 128 characters')
      .regex(/[A-Za-z]/, 'Portal password must contain at least one letter')
      .regex(/\d/, 'Portal password must contain at least one number')
      .optional(),
    // Permitted in schema shape so service can explicitly reject with 403 Forbidden if intake submits PHI
    allergies: z.array(allergyItemSchema).max(50).optional(),
    chronicConditions: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.createPortalAccount) {
      if (!data.email) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['email'],
          message: 'Email is required when createPortalAccount is enabled',
        });
      }
      if (!data.portalPassword) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['portalPassword'],
          message: 'Portal password is required when createPortalAccount is enabled',
        });
      }
    }
  });

export const patchPatientSchema = z
  .object({
    firstName: z.string().trim().min(1).max(60).optional(),
    lastName: z.string().trim().min(1).max(60).optional(),
    dateOfBirth: dateOfBirthSchema.optional(),
    gender: z.enum(PATIENT_GENDERS).optional(),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    phone: z.string().trim().min(6).max(30).optional(),
    email: z.string().trim().email('Please provide a valid email address').nullable().optional(),
    address: addressSchema.optional(),
    emergencyContact: emergencyContactSchema.optional(),
    assignedClinicianIds: z.array(objectIdSchema).max(20).optional(),
    isActive: z.boolean().optional(),
    allergies: z.array(allergyItemSchema).max(50).optional(),
    chronicConditions: z.array(z.string().trim().min(1).max(120)).max(50).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const updateSelfPatientSchema = z
  .object({
    phone: z.string().trim().min(6).max(30).optional(),
    address: addressSchema.optional(),
    emergencyContact: emergencyContactSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one contact field to update',
  });
