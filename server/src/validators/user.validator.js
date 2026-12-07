import { z } from 'zod';
import { ROLE_LIST } from '../utils/constants.js';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const userIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid user ID format'),
});

export const listUsersQuerySchema = z.object({
  role: z.enum(ROLE_LIST).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createUserSchema = z
  .object({
    fullName: z
      .string({ required_error: 'Full name is required' })
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters'),
    email: z
      .string({ required_error: 'Email is required' })
      .trim()
      .email('Please provide a valid email address'),
    password: z
      .string({ required_error: 'Password is required' })
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password cannot exceed 128 characters')
      .regex(/[A-Za-z]/, 'Password must contain at least one letter')
      .regex(/\d/, 'Password must contain at least one number'),
    role: z.enum(ROLE_LIST, {
      errorMap: () => ({ message: 'Invalid role specified' }),
    }),
    phone: z.string().trim().max(30).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters')
      .optional(),
    email: z.string().trim().email('Please provide a valid email address').optional(),
    phone: z.string().trim().max(30).nullable().optional(),
  })
  .strict()
  .refine(
    (data) => data.fullName !== undefined || data.email !== undefined || data.phone !== undefined,
    { message: 'Provide at least one field to update' }
  );

export const updateUserRoleSchema = z
  .object({
    role: z.enum(ROLE_LIST, {
      errorMap: () => ({ message: 'Invalid role specified' }),
    }),
  })
  .strict();

export const updateUserStatusSchema = z
  .object({
    isActive: z.boolean({ required_error: 'isActive boolean is required' }),
  })
  .strict();

export const updateUserPermissionsSchema = z
  .object({
    canPublishLabResults: z.boolean({
      required_error: 'canPublishLabResults boolean is required',
    }),
  })
  .strict();
