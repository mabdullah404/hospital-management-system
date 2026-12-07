import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const fileIdParamSchema = z.object({
  fileId: z.string().regex(objectIdRegex, 'Invalid file ID format'),
});
