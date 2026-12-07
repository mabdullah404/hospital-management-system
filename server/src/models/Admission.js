import mongoose from 'mongoose';
import { WARD_TYPES } from './Ward.js';

export const ADMISSION_STATUSES = Object.freeze([
  'Admission_Ordered',
  'Admission_Cancelled',
  'Admitted_Bed_Assigned',
  'Under_Care',
  'Discharge_Initiated',
  'Billing_Clearance_Pending',
  'Discharged',
]);

export const ACTIVE_ADMISSION_STATUSES = Object.freeze([
  'Admission_Ordered',
  'Admitted_Bed_Assigned',
  'Under_Care',
  'Discharge_Initiated',
  'Billing_Clearance_Pending',
]);

const bedHistorySchema = new mongoose.Schema(
  {
    wardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ward',
      required: true,
    },
    bedId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bed',
      required: true,
    },
    assignedAt: {
      type: Date,
      required: true,
    },
    releasedAt: {
      type: Date,
      default: null,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
  },
  { _id: false }
);

const admissionSchema = new mongoose.Schema(
  {
    admissionNo: {
      type: String,
      required: [true, 'Admission number is required'],
      unique: true,
      immutable: true,
      trim: true,
      uppercase: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: [true, 'patientId is required'],
      immutable: true,
    },
    admittingDoctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'admittingDoctorId is required'],
      immutable: true,
    },
    sourceAppointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    requestedWardType: {
      type: String,
      required: [true, 'requestedWardType is required'],
      enum: {
        values: WARD_TYPES,
        message: 'Invalid requestedWardType specified',
      },
    },
    admittingDiagnosis: {
      type: String,
      required: [true, 'admittingDiagnosis is required'],
      trim: true,
      minlength: [2, 'admittingDiagnosis must be at least 2 characters'],
      maxlength: [1000, 'admittingDiagnosis cannot exceed 1000 characters'],
    },
    currentWardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ward',
      default: null,
    },
    currentBedId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bed',
      default: null,
    },
    bedHistory: {
      type: [bedHistorySchema],
      default: [],
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ADMISSION_STATUSES,
        message: 'Invalid admission status specified',
      },
      default: 'Admission_Ordered',
    },
    admittedAt: {
      type: Date,
      default: null,
    },
    dischargeSummary: {
      type: String,
      trim: true,
      maxlength: [5000, 'dischargeSummary cannot exceed 5000 characters'],
      default: '',
    },
    nursingClearedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    nursingClearedAt: {
      type: Date,
      default: null,
    },
    billingClearedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    billingClearedAt: {
      type: Date,
      default: null,
    },
    dischargedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

admissionSchema.index({ patientId: 1, status: 1 });
admissionSchema.index({ status: 1, updatedAt: -1 });

export const Admission = mongoose.model('Admission', admissionSchema);
