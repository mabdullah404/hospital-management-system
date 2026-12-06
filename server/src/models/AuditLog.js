import mongoose from 'mongoose';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLE_LIST } from '../utils/constants.js';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorRole: {
      type: String,
      enum: [...ROLE_LIST, 'anonymous'],
      default: 'anonymous',
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    domain: {
      type: String,
      required: true,
      enum: Object.values(AUDIT_DOMAINS),
    },
    resourceType: {
      type: String,
      trim: true,
      default: null,
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    outcome: {
      type: String,
      required: true,
      enum: Object.values(AUDIT_OUTCOMES),
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    ipAddress: {
      type: String,
      maxlength: 45,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

auditLogSchema.index({ domain: 1, createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });

// Enforce append-only immutability on audit history
function rejectAuditMutation() {
  throw new Error('AuditLog records are append-only and cannot be modified or deleted.');
}

auditLogSchema.pre('updateOne', rejectAuditMutation);
auditLogSchema.pre('updateMany', rejectAuditMutation);
auditLogSchema.pre('findOneAndUpdate', rejectAuditMutation);
auditLogSchema.pre('deleteOne', rejectAuditMutation);
auditLogSchema.pre('deleteMany', rejectAuditMutation);
auditLogSchema.pre('findOneAndDelete', rejectAuditMutation);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);
