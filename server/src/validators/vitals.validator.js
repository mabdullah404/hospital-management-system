import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const vitalsPatientIdParamSchema = z.object({
  patientId: z.string().regex(objectIdRegex, 'Invalid patient ID format'),
});

export const listVitalsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createVitalsSchema = z
  .object({
    patientId: z
      .string({ required_error: 'patientId is required' })
      .regex(objectIdRegex, 'Invalid patientId format'),
    appointmentId: z
      .string()
      .regex(objectIdRegex, 'Invalid appointmentId format')
      .nullable()
      .optional(),
    admissionId: z
      .string()
      .regex(objectIdRegex, 'Invalid admissionId format')
      .nullable()
      .optional(),
    systolicBp: z.number().min(40).max(300).optional(),
    diastolicBp: z.number().min(20).max(200).optional(),
    heartRate: z.number().min(20).max(250).optional(),
    temperatureC: z.number().min(30).max(45).optional(),
    respiratoryRate: z.number().min(5).max(60).optional(),
    spo2: z.number().min(50).max(100).optional(),
    weightKg: z.number().min(0.5).max(500).optional(),
    heightCm: z.number().min(20).max(260).optional(),
    notes: z.string().trim().max(500, 'Notes cannot exceed 500 characters').optional().default(''),
  })
  .strict()
  .superRefine((data, ctx) => {
    const vitalKeys = [
      'systolicBp',
      'diastolicBp',
      'heartRate',
      'temperatureC',
      'respiratoryRate',
      'spo2',
      'weightKg',
      'heightCm',
    ];
    const hasVital = vitalKeys.some((key) => data[key] !== undefined);
    if (!hasVital) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'At least one vital sign measurement is required',
        path: ['systolicBp'],
      });
    }

    if (
      data.systolicBp !== undefined &&
      data.diastolicBp !== undefined &&
      data.diastolicBp >= data.systolicBp
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'diastolicBp must be strictly less than systolicBp',
        path: ['diastolicBp'],
      });
    }
  });
