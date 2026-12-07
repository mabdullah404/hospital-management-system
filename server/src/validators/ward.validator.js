import { z } from 'zod';
import { BED_STATUSES } from '../models/Bed.js';
import { WARD_TYPES } from '../models/Ward.js';

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export const wardIdParamSchema = z
  .object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid ward id'),
  })
  .strict();

export const bedIdParamSchema = z
  .object({
    bedId: z.string().regex(OBJECT_ID_REGEX, 'Invalid bed id'),
  })
  .strict();

export const listWardBedsQuerySchema = z.object({
  wardType: z.enum(WARD_TYPES).optional(),
  status: z.enum(BED_STATUSES).optional(),
  includeInactive: z.enum(['true', 'false']).optional(),
});

export const createWardSchema = z
  .object({
    code: z.string().trim().min(2).max(40),
    name: z.string().trim().min(2).max(120),
    wardType: z.enum(WARD_TYPES),
    departmentId: z.string().regex(OBJECT_ID_REGEX, 'Invalid departmentId').optional().nullable(),
    floor: z.string().trim().max(40).optional().default(''),
    dailyRateServiceId: z.string().regex(OBJECT_ID_REGEX, 'Valid dailyRateServiceId is required'),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const updateWardSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    wardType: z.enum(WARD_TYPES).optional(),
    departmentId: z.string().regex(OBJECT_ID_REGEX, 'Invalid departmentId').optional().nullable(),
    floor: z.string().trim().max(40).optional(),
    dailyRateServiceId: z.string().regex(OBJECT_ID_REGEX, 'Valid dailyRateServiceId is required').optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field is required',
  });

export const createBedSchema = z
  .object({
    bedNumber: z.string().trim().min(1).max(30),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const updateBedStatusSchema = z
  .object({
    status: z.enum(['Available', 'Maintenance']),
  })
  .strict();
