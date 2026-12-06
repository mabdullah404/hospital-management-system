import { AppError } from '../errors/AppError.js';

/**
 * Normalize Mongoose, JWT, and custom AppErrors into the uniform JSON error envelope.
 */
export function errorHandler(err, req, res, _next) {
  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred';
  let details;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  } else if (err?.name === 'ValidationError') {
    statusCode = 400;
    code = 'BAD_REQUEST';
    message = 'Database validation failed';
    details = Object.values(err.errors || {}).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    code = 'BAD_REQUEST';
    message = `Invalid identifier format for field "${err.path}"`;
  } else if (err?.code === 11000) {
    statusCode = 409;
    code = 'CONFLICT';
    const duplicateFields = Object.keys(err.keyPattern || {});
    message = duplicateFields.length
      ? `Duplicate value for field(s): ${duplicateFields.join(', ')}`
      : 'Resource already exists';
  } else if (err?.type === 'entity.parse.failed') {
    statusCode = 400;
    code = 'BAD_REQUEST';
    message = 'Malformed JSON payload';
  }

  if (statusCode >= 500 && process.env.NODE_ENV !== 'test') {
    console.error(`[${req.requestId || 'no-req-id'}] Unhandled server error:`, err.message);
  }

  const errorBody = {
    code,
    message,
  };
  if (details && details.length > 0) {
    errorBody.details = details;
  }

  res.status(statusCode).json({
    success: false,
    error: errorBody,
    requestId: req.requestId,
  });
}

/**
 * Catch-all 404 handler for unmatched API routes.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
    requestId: req.requestId,
  });
}
