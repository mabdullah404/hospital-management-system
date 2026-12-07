import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const departmentCodeRegex = /^[A-Za-z0-9_-]{2,15}$/;

export const departmentIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, 'Invalid department ID format'),
});

export const listDepartmentsQuerySchema = z.object({
  includeInactive: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createDepartmentSchema = z
  .object({
    code: z
      .string({ required_error: 'Department code is required' })
      .trim()
      .min(2, 'Department code must be at least 2 characters')
      .max(15, 'Department code cannot exceed 15 characters')
      .regex(
        departmentCodeRegex,
        'Department code may contain only letters, numbers, hyphens, and underscores'
      )
      .transform((value) => value.toUpperCase()),
    name: z
      .string({ required_error: 'Department name is required' })
      .trim()
      .min(2, 'Department name must be at least 2 characters')
      .max(80, 'Department name cannot exceed 80 characters'),
    description: z
      .string()
      .trim()
      .max(500, 'Description cannot exceed 500 characters')
      .optional()
      .default(''),
  })
  .strict();

export const patchDepartmentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Department name must be at least 2 characters')
      .max(80, 'Department name cannot exceed 80 characters')
      .optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Description cannot exceed 500 characters')
      .optional(),
    isActive: z.boolean({ invalid_type_error: 'isActive must be a boolean' }).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined ||
      data.description !== undefined ||
      data.isActive !== undefined,
    { message: 'Provide at least one field to update' }
  );
