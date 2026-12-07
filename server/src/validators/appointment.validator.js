import { z } from 'zod';
import { APPOINTMENT_STATUSES, VISIT_TYPES } from '../models/Appointment.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const appointmentIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid appointment ID format'),
});

export const listAppointmentsQuerySchema = z.object({
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must follow strict YYYY-MM-DD format')
    .optional(),
  doctorId: z.string().regex(objectIdRegex, 'Invalid doctorId format').optional(),
  doctorProfileId: z.string().regex(objectIdRegex, 'Invalid doctorProfileId format').optional(),
  patientId: z.string().regex(objectIdRegex, 'Invalid patientId format').optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createAppointmentSchema = z
  .object({
    patientId: z.string().regex(objectIdRegex, 'Invalid patientId format').optional(),
    doctorProfileId: z
      .string({ required_error: 'doctorProfileId is required' })
      .regex(objectIdRegex, 'Invalid doctorProfileId format'),
    scheduledStart: z
      .string({ required_error: 'scheduledStart is required' })
      .datetime({ offset: true, message: 'scheduledStart must be a valid ISO-8601 datetime' }),
    visitType: z.enum(VISIT_TYPES, {
      errorMap: () => ({ message: 'Invalid visitType specified' }),
    }),
    reason: z
      .string()
      .trim()
      .max(300, 'Reason cannot exceed 300 characters')
      .optional()
      .default(''),
    intakePreScreenSummary: z
      .string()
      .trim()
      .max(1500, 'Intake pre-screen summary cannot exceed 1500 characters')
      .optional()
      .default(''),
  })
  .strict();

export const rescheduleAppointmentSchema = z
  .object({
    scheduledStart: z
      .string({ required_error: 'scheduledStart is required' })
      .datetime({ offset: true, message: 'scheduledStart must be a valid ISO-8601 datetime' }),
    reason: z
      .string()
      .trim()
      .max(300, 'Reason cannot exceed 300 characters')
      .optional(),
  })
  .strict();

export const transitionAppointmentStatusSchema = z
  .object({
    status: z.enum(APPOINTMENT_STATUSES, {
      errorMap: () => ({ message: 'Invalid appointment status specified' }),
    }),
    cancellationReason: z
      .string()
      .trim()
      .max(300, 'Cancellation reason cannot exceed 300 characters')
      .optional(),
  })
  .strict();
