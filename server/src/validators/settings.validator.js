import { z } from 'zod';

export const updateSettingsSchema = z
  .object({
    currencyCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'currencyCode must be a 3-letter ISO code')
      .optional(),
    currencySymbol: z
      .string()
      .trim()
      .min(1, 'currencySymbol is required')
      .max(5, 'currencySymbol cannot exceed 5 characters')
      .optional(),
    minorUnitDigits: z
      .number()
      .int('minorUnitDigits must be an integer')
      .refine((v) => [0, 2, 3].includes(v), 'minorUnitDigits must be 0, 2, or 3')
      .optional(),
    defaultTaxRatePercent: z.number().min(0).max(100).optional(),
    requireBedCleaning: z.boolean().optional(),
    allowPartialPaymentDischarge: z.boolean().optional(),
    hospitalName: z.string().trim().min(2).max(120).optional(),
    hospitalTagline: z.string().trim().max(200).optional(),
    contactAddress: z.string().trim().max(300).optional(),
    contactPhone: z.string().trim().max(40).optional(),
    contactEmail: z.string().trim().max(120).optional(),
    emergencyPhone: z.string().trim().max(40).optional(),
    openingHours: z.string().trim().max(120).optional(),
    facebookUrl: z.string().trim().max(200).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one setting field is required',
  });
