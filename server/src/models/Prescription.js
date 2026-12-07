import mongoose from 'mongoose';

export const PRESCRIPTION_STATUSES = Object.freeze(['Draft', 'Finalized', 'Cancelled']);
export const DISPENSE_STATUSES = Object.freeze(['Pending', 'Partially_Dispensed', 'Dispensed']);

const medicationItemSchema = new mongoose.Schema(
  {
    medicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medication',
      default: null,
    },
    name: {
      type: String,
      required: [true, 'Medication name is required'],
      trim: true,
      minlength: [1, 'Medication name is required'],
      maxlength: [150, 'Medication name cannot exceed 150 characters'],
    },
    dosage: {
      type: String,
      required: [true, 'Dosage is required'],
      trim: true,
      minlength: [1, 'Dosage is required'],
      maxlength: [100, 'Dosage cannot exceed 100 characters'],
    },
    frequency: {
      type: String,
      required: [true, 'Frequency is required'],
      trim: true,
      minlength: [1, 'Frequency is required'],
      maxlength: [100, 'Frequency cannot exceed 100 characters'],
    },
    duration: {
      type: String,
      required: [true, 'Duration is required'],
      trim: true,
      minlength: [1, 'Duration is required'],
      maxlength: [100, 'Duration cannot exceed 100 characters'],
    },
    route: {
      type: String,
      required: [true, 'Route is required'],
      trim: true,
      minlength: [1, 'Route is required'],
      maxlength: [60, 'Route cannot exceed 60 characters'],
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: [500, 'Medication instructions cannot exceed 500 characters'],
      default: '',
    },
    quantityPrescribed: {
      type: Number,
      min: [1, 'Prescribed quantity must be at least 1'],
      default: null,
    },
    quantityDispensed: {
      type: Number,
      min: [0, 'Dispensed quantity cannot be negative'],
      default: 0,
    },
  },
  { _id: false }
);

const prescriptionSchema = new mongoose.Schema(
  {
    prescriptionNo: {
      type: String,
      required: [true, 'Prescription number is required'],
      unique: true,
      immutable: true,
      trim: true,
      uppercase: true,
    },
    encounterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Encounter',
      required: [true, 'encounterId is required'],
      immutable: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: [true, 'patientId is required'],
      immutable: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'doctorId is required'],
      immutable: true,
    },
    medications: {
      type: [medicationItemSchema],
      required: [true, 'At least one medication is required'],
      validate: {
        validator(items) {
          return Array.isArray(items) && items.length >= 1 && items.length <= 20;
        },
        message: 'Prescription must contain between 1 and 20 medications',
      },
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [1000, 'Prescription notes cannot exceed 1000 characters'],
      default: '',
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: PRESCRIPTION_STATUSES,
        message: 'Invalid prescription status',
      },
      default: 'Draft',
    },
    dispenseStatus: {
      type: String,
      required: true,
      enum: {
        values: DISPENSE_STATUSES,
        message: 'Invalid dispense status',
      },
      default: 'Pending',
    },
    dispensedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    dispensedAt: {
      type: Date,
      default: null,
    },
    finalizedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

prescriptionSchema.index({ patientId: 1, status: 1, createdAt: -1 });
prescriptionSchema.index({ encounterId: 1, createdAt: -1 });
prescriptionSchema.index({ dispenseStatus: 1, status: 1, finalizedAt: 1 });

export const Prescription = mongoose.model('Prescription', prescriptionSchema);
