const STRIPPED_KEYS = new Set([
  '_id',
  'id',
  'userId',
  'patientId',
  'doctorId',
  'actorId',
  'registeredBy',
  'orderedBy',
  'recordedBy',
  'publishedBy',
  'createdBy',
  'updatedBy',
  'mrn',
  'medicalRecordNumber',
  'fullName',
  'firstName',
  'lastName',
  'patientName',
  'doctorName',
  'email',
  'phone',
  'mobile',
  'telephone',
  'dob',
  'dateOfBirth',
  'birthDate',
  'address',
  'street',
  'line1',
  'line2',
  'city',
  'state',
  'postalCode',
  'zipCode',
  'emergencyContact',
  'nationalId',
  'ssn',
]);

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_REGEX = /(?:\+?\d[\d\s().-]{6,}\d)/g;
const MRN_REGEX = /\bMRN-\d{4}-\d{3,6}\b/gi;

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Redact common direct identifiers and optional known names from free-text clinical or intake strings.
 * Note: heuristic redaction is defense-in-depth alongside allowlisted payload construction.
 */
export function redactFreeTextPii(text, knownIdentifiers = []) {
  if (typeof text !== 'string') return '';
  let result = text
    .replace(EMAIL_REGEX, '[REDACTED_EMAIL]')
    .replace(MRN_REGEX, '[REDACTED_MRN]')
    .replace(PHONE_REGEX, '[REDACTED_PHONE]');

  for (const ident of knownIdentifiers) {
    if (typeof ident === 'string' && ident.trim().length >= 2) {
      const pattern = new RegExp(`\\b${escapeRegExp(ident.trim())}\\b`, 'gi');
      result = result.replace(pattern, '[REDACTED_NAME]');
    }
  }

  return result.trim();
}

/**
 * Recursively strip direct PII keys and redact free-text identifiers from nested
 * objects and arrays prior to external AI prompt construction.
 */
export function sanitizeForAi(value, options = {}, depth = 0) {
  const knownIdentifiers = Array.isArray(options) ? options : options?.knownIdentifiers || [];

  if (depth > 8 || value === null || value === undefined) {
    return value ?? null;
  }

  if (typeof value === 'string') {
    return redactFreeTextPii(value, knownIdentifiers);
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForAi(item, { knownIdentifiers }, depth + 1));
  }

  if (typeof value === 'object') {
    const cleaned = {};
    for (const [key, val] of Object.entries(value)) {
      if (STRIPPED_KEYS.has(key)) {
        continue;
      }
      cleaned[key] = sanitizeForAi(val, { knownIdentifiers }, depth + 1);
    }
    return cleaned;
  }

  return null;
}

/**
 * Construct a strict allowlisted object containing only approved non-identifying fields,
 * then pass it through recursive PII sanitization.
 */
export function buildAllowlistedAiPayload(source = {}, allowedKeys = [], knownIdentifiers = []) {
  const picked = {};
  for (const key of allowedKeys) {
    if (Object.prototype.hasOwnProperty.call(source, key) && source[key] !== undefined) {
      picked[key] = source[key];
    }
  }
  return sanitizeForAi(picked, { knownIdentifiers });
}
