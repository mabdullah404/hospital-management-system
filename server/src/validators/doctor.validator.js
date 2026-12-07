import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const time24Regex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const doctorIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid doctor ID format'),
});

export const doctorAvailabilityQuerySchema = z.object({
  date: z
    .string({ required_error: 'date query parameter is required (YYYY-MM-DD)' })
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'date must follow strict YYYY-MM-DD format'),
});

const weeklyScheduleSlotSchema = z
  .object({
    dayOfWeek: z
      .number({ invalid_type_error: 'dayOfWeek must be a number' })
      .int('dayOfWeek must be an integer')
      .min(0, 'dayOfWeek must be between 0 and 6')
      .max(6, 'dayOfWeek must be between 0 and 6'),
    startTime: z
      .string({ required_error: 'startTime is required' })
      .trim()
      .regex(time24Regex, 'startTime must follow HH:mm 24-hour format'),
    endTime: z
      .string({ required_error: 'endTime is required' })
      .trim()
      .regex(time24Regex, 'endTime must follow HH:mm 24-hour format'),
    isAvailable: z.boolean().default(true),
  })
  .strict()
  .refine((slot) => !slot.isAvailable || slot.startTime < slot.endTime, {
    message: 'startTime must be earlier than endTime when slot is available',
    path: ['endTime'],
  });

const weeklyScheduleArraySchema = z
  .array(weeklyScheduleSlotSchema)
  .max(7, 'weeklySchedule cannot contain more than 7 day entries')
  .superRefine((slots, ctx) => {
    const seenDays = new Set();
    slots.forEach((slot, index) => {
      if (seenDays.has(slot.dayOfWeek)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate dayOfWeek entry (${slot.dayOfWeek}) is not allowed`,
          path: [index, 'dayOfWeek'],
        });
      }
      seenDays.add(slot.dayOfWeek);
    });
  });

export const listPublicDoctorsQuerySchema = z.object({
  departmentId: z.string().regex(objectIdRegex, 'Invalid departmentId format').optional(),
  specialization: z.string().trim().max(100).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const listDoctorsQuerySchema = listPublicDoctorsQuerySchema.extend({
  includeInactive: z.enum(['true', 'false']).optional(),
});

export const createDoctorSchema = z
  .object({
    userId: z
      .string({ required_error: 'userId is required' })
      .regex(objectIdRegex, 'Invalid userId format'),
    departmentId: z
      .string({ required_error: 'departmentId is required' })
      .regex(objectIdRegex, 'Invalid departmentId format'),
    specialization: z
      .string({ required_error: 'Specialization is required' })
      .trim()
      .min(2, 'Specialization must be at least 2 characters')
      .max(100, 'Specialization cannot exceed 100 characters'),
    licenseNumber: z
      .string({ required_error: 'License number is required' })
      .trim()
      .min(2, 'License number must be at least 2 characters')
      .max(60, 'License number cannot exceed 60 characters'),
    qualification: z
      .string()
      .trim()
      .max(150, 'Qualification cannot exceed 150 characters')
      .optional()
      .default(''),
    consultationServiceId: z
      .string()
      .regex(objectIdRegex, 'Invalid consultationServiceId format')
      .nullable()
      .optional()
      .default(null),
    slotDurationMinutes: z.coerce
      .number({ invalid_type_error: 'slotDurationMinutes must be a number' })
      .int('slotDurationMinutes must be an integer')
      .min(10, 'slotDurationMinutes must be at least 10')
      .max(120, 'slotDurationMinutes cannot exceed 120')
      .optional()
      .default(20),
    weeklySchedule: weeklyScheduleArraySchema.optional().default([]),
    bio: z
      .string()
      .trim()
      .max(500, 'Bio cannot exceed 500 characters')
      .optional()
      .default(''),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const patchDoctorSchema = z
  .object({
    departmentId: z
      .string()
      .regex(objectIdRegex, 'Invalid departmentId format')
      .optional(),
    specialization: z
      .string()
      .trim()
      .min(2, 'Specialization must be at least 2 characters')
      .max(100, 'Specialization cannot exceed 100 characters')
      .optional(),
    licenseNumber: z
      .string()
      .trim()
      .min(2, 'License number must be at least 2 characters')
      .max(60, 'License number cannot exceed 60 characters')
      .optional(),
    qualification: z
      .string()
      .trim()
      .max(150, 'Qualification cannot exceed 150 characters')
      .optional(),
    consultationServiceId: z
      .string()
      .regex(objectIdRegex, 'Invalid consultationServiceId format')
      .nullable()
      .optional(),
    slotDurationMinutes: z.coerce
      .number({ invalid_type_error: 'slotDurationMinutes must be a number' })
      .int('slotDurationMinutes must be an integer')
      .min(10, 'slotDurationMinutes must be at least 10')
      .max(120, 'slotDurationMinutes cannot exceed 120')
      .optional(),
    bio: z
      .string()
      .trim()
      .max(500, 'Bio cannot exceed 500 characters')
      .optional(),
    isActive: z.boolean({ invalid_type_error: 'isActive must be a boolean' }).optional(),
  })
  .strict()
  .refine(
    (data) => Object.values(data).some((value) => value !== undefined),
    { message: 'Provide at least one field to update' }
  );

export const updateDoctorScheduleSchema = z
  .object({
    slotDurationMinutes: z.coerce
      .number({ invalid_type_error: 'slotDurationMinutes must be a number' })
      .int('slotDurationMinutes must be an integer')
      .min(10, 'slotDurationMinutes must be at least 10')
      .max(120, 'slotDurationMinutes cannot exceed 120'),
    weeklySchedule: weeklyScheduleArraySchema,
    bio: z
      .string()
      .trim()
      .max(500, 'Bio cannot exceed 500 characters')
      .optional(),
  })
  .strict();
