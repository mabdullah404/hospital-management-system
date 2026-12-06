const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strip MongoDB operator keys ("$" prefixes, "." segments)
 * and prototype-pollution keys from objects.
 */
function stripOperators(value) {
  if (Array.isArray(value)) {
    return value.map(stripOperators);
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = stripOperators(val);
    }
    return clean;
  }
  return value;
}

/**
 * Express middleware that sanitizes req.body, req.query, and req.params in place.
 */
export function sanitizeRequest(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = stripOperators(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery = stripOperators(req.query);
    for (const key of Object.keys(req.query)) {
      delete req.query[key];
    }
    Object.assign(req.query, sanitizedQuery);
  }
  if (req.params && typeof req.params === 'object') {
    const sanitizedParams = stripOperators(req.params);
    Object.assign(req.params, sanitizedParams);
  }
  next();
}
