import { z } from 'zod';
import { SERVICE_CATEGORIES } from '../models/ServiceCatalog.js';

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export const serviceIdParamSchema = z
  .object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid service id'),
  })
  .strict();

export const listServicesQuerySchema = z.object({
  category: z.enum(SERVICE_CATEGORIES).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createServiceSchema = z
  .object({
    code: z
      .string({ required_error: 'Service code is required' })
      .trim()
      .min(2, 'Service code must be at least 2 characters')
      .max(40, 'Service code cannot exceed 40 characters'),
    name: z
      .string({ required_error: 'Service name is required' })
      .trim()
      .min(2, 'Service name must be at least 2 characters')
      .max(120, 'Service name cannot exceed 120 characters'),
    category: z.enum(SERVICE_CATEGORIES, {
      errorMap: () => ({ message: 'Invalid service category specified' }),
    }),
    unitPrice: z
      .object({
        amountMinor: z
          .number({ required_error: 'amountMinor is required' })
          .int('amountMinor must be an integer')
          .min(0, 'amountMinor cannot be negative'),
        currencyCode: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z]{3}$/, 'currencyCode must be a 3-letter ISO code')
          .optional()
          .default('USD'),
      })
      .strict(),
    taxRatePercent: z.number().min(0).max(100).optional().default(0),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const updateServiceSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Service name must be at least 2 characters')
      .max(120, 'Service name cannot exceed 120 characters')
      .optional(),
    category: z
      .enum(SERVICE_CATEGORIES, {
        errorMap: () => ({ message: 'Invalid service category specified' }),
      })
      .optional(),
    unitPrice: z
      .object({
        amountMinor: z
          .number({ required_error: 'amountMinor is required' })
          .int('amountMinor must be an integer')
          .min(0, 'amountMinor cannot be negative'),
        currencyCode: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z]{3}$/, 'currencyCode must be a 3-letter ISO code')
          .optional()
          .default('USD'),
      })
      .strict()
      .optional(),
    taxRatePercent: z.number().min(0).max(100).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field is required',
  });
