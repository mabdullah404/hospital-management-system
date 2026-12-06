import crypto from 'node:crypto';

/**
 * Attach a unique requestId to every incoming request and response header.
 */
export function requestIdMiddleware(req, res, next) {
  const id = `req_${crypto.randomBytes(6).toString('hex')}`;
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
}
