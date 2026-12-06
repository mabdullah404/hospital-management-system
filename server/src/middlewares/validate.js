import { ValidationError } from '../errors/AppError.js';

/**
 * Validate request body, query, or params against Zod schemas.
 * Returns normalized 400 ValidationError with field-level details on failure.
 * @param {{ body?: import('zod').ZodTypeAny, query?: import('zod').ZodTypeAny, params?: import('zod').ZodTypeAny }} schemas
 */
export function validateRequest(schemas) {
  return (req, _res, next) => {
    const details = [];

    for (const target of ['params', 'query', 'body']) {
      const schema = schemas[target];
      if (!schema) continue;

      const parsed = schema.safeParse(req[target]);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: target,
            field: issue.path.join('.') || target,
            message: issue.message,
          });
        }
      } else {
        if (target === 'body') {
          req.body = parsed.data;
        } else {
          Object.assign(req[target], parsed.data);
        }
      }
    }

    if (details.length > 0) {
      return next(new ValidationError('Request validation failed', details));
    }

    return next();
  };
}
