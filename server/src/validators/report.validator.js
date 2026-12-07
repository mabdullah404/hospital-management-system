import { z } from 'zod';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES } from '../utils/constants.js';
import { parseStrictDateString } from '../utils/timezone.js';

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

const strictDateSchema = z
  .string()
  .trim()
  .refine((val) => {
    try {
      parseStrictDateString(val);
      return true;
    } catch {
      return false;
    }
  }, 'Date must be a valid YYYY-MM-DD calendar date');

function addDateOrderRefinement(schema) {
  return schema.refine(
    (data) => {
      if (data.from && data.to) {
        return data.from <= data.to;
      }
      return true;
    },
    {
      message: '"from" date must be less than or equal to "to" date',
      path: ['from'],
    }
  );
}

export const financialReportQuerySchema = addDateOrderRefinement(
  z.object({
    from: strictDateSchema.optional(),
    to: strictDateSchema.optional(),
  })
);

export const appointmentReportQuerySchema = addDateOrderRefinement(
  z.object({
    from: strictDateSchema.optional(),
    to: strictDateSchema.optional(),
    departmentId: z.string().regex(OBJECT_ID_REGEX, 'Invalid departmentId').optional(),
  })
);

export const auditLogsQuerySchema = addDateOrderRefinement(
  z.object({
    domain: z.enum(Object.values(AUDIT_DOMAINS)).optional(),
    action: z.string().trim().max(100).optional(),
    outcome: z.enum(Object.values(AUDIT_OUTCOMES)).optional(),
    from: strictDateSchema.optional(),
    to: strictDateSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
);
