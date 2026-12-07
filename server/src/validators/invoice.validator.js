import { z } from 'zod';
import { INVOICE_STATUSES } from '../models/Invoice.js';

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;
const COLLECT_METHODS = ['Cash', 'Card_Sim', 'Insurance_Sim'];

const lineItemInputSchema = z
  .object({
    serviceId: z.string().regex(OBJECT_ID_REGEX, 'Valid serviceId is required'),
    quantity: z.number().int('quantity must be an integer').min(1).max(1000),
  })
  .strict();

export const invoiceIdParamSchema = z
  .object({
    id: z.string().regex(OBJECT_ID_REGEX, 'Invalid invoice id'),
  })
  .strict();

export const listInvoicesQuerySchema = z.object({
  patientId: z.string().regex(OBJECT_ID_REGEX, 'Invalid patientId').optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createInvoiceSchema = z
  .object({
    patientId: z.string().regex(OBJECT_ID_REGEX, 'Valid patientId is required'),
    appointmentId: z.string().regex(OBJECT_ID_REGEX, 'Invalid appointmentId').optional().nullable(),
    admissionId: z.string().regex(OBJECT_ID_REGEX, 'Invalid admissionId').optional().nullable(),
    items: z.array(lineItemInputSchema).min(1, 'At least one service item is required').max(50),
    discountAmountMinor: z
      .number()
      .int('discountAmountMinor must be an integer')
      .min(0)
      .optional()
      .default(0),
    asDraft: z.boolean().optional().default(false),
  })
  .strict();

export const updateDraftInvoiceSchema = z
  .object({
    items: z.array(lineItemInputSchema).min(1).max(50).optional(),
    discountAmountMinor: z.number().int('discountAmountMinor must be an integer').min(0).optional(),
  })
  .strict()
  .refine((data) => data.items !== undefined || data.discountAmountMinor !== undefined, {
    message: 'Provide items or discountAmountMinor to update the draft invoice',
  });

export const recordPaymentSchema = z
  .object({
    amountMinor: z.number().int('amountMinor must be an integer').min(1, 'amountMinor must be > 0'),
    currencyCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'currencyCode must be a 3-letter ISO code'),
    method: z.enum(COLLECT_METHODS),
    notes: z.string().trim().max(300).optional().default(''),
  })
  .strict();

export const voidInvoiceSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, 'Void reason must be at least 5 characters')
      .max(300),
  })
  .strict();

export const refundInvoiceSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, 'Refund reason must be at least 5 characters')
      .max(300),
    amountMinor: z.number().int('amountMinor must be an integer').min(1, 'amountMinor must be > 0'),
    currencyCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'currencyCode must be a 3-letter ISO code'),
  })
  .strict();
