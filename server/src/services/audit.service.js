import { AuditLog } from '../models/AuditLog.js';

/**
 * Persist an append-only non-PHI audit event without failing the primary request
 * if audit logging encounters a transient error.
 */
export async function recordAuditEvent({
  actorId = null,
  actorRole = 'anonymous',
  action,
  domain,
  resourceType = null,
  resourceId = null,
  outcome,
  metadata = {},
  ipAddress = null,
}) {
  try {
    await AuditLog.create({
      actorId,
      actorRole,
      action,
      domain,
      resourceType,
      resourceId,
      outcome,
      metadata,
      ipAddress,
    });
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.error('AuditLog write warning:', err.message);
    }
  }
}
