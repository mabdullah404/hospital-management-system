import mongoose from 'mongoose';

export const ENCOUNTER_TYPES = Object.freeze([
  'outpatient',
  'inpatient_round',
  'discharge_summary',
]);

export const ENCOUNTER_STATUSES = Object.freeze(['Draft', 'Finalized']);

const addendumSchema = new mongoose.Schema(
  {
    note: {
      type: String,
      required: [true, 'Addendum note is required'],
      trim: true,
      minlength: [1, 'Addendum note cannot be empty'],
      maxlength: [2000, 'Addendum note cannot exceed 2000 characters'],
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'addedBy is required'],
    },
    addedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const encounterSchema = new mongoose.Schema(
  {
    encounterNo: {
      type: String,
      required: [true, 'Encounter number is required'],
      unique: true,
      trim: true,
      uppercase: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: [true, 'Patient reference is required'],
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Authoring doctor reference is required'],
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    admissionId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    encounterType: {
      type: String,
      required: [true, 'Encounter type is required'],
      enum: {
        values: ENCOUNTER_TYPES,
        message: 'Invalid encounter type specified',
      },
    },
    chiefComplaint: {
      type: String,
      required: [true, 'Chief complaint is required'],
      trim: true,
      minlength: [2, 'Chief complaint must be at least 2 characters'],
      maxlength: [1000, 'Chief complaint cannot exceed 1000 characters'],
    },
    clinicalNotes: {
      type: String,
      required: [true, 'Clinical notes are required'],
      trim: true,
      minlength: [2, 'Clinical notes must be at least 2 characters'],
      maxlength: [10000, 'Clinical notes cannot exceed 10000 characters'],
    },
    diagnosis: {
      type: String,
      trim: true,
      maxlength: [1000, 'Diagnosis cannot exceed 1000 characters'],
      default: '',
    },
    careInstructions: {
      type: String,
      trim: true,
      maxlength: [2000, 'Care instructions cannot exceed 2000 characters'],
      default: '',
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ENCOUNTER_STATUSES,
        message: 'Invalid encounter status',
      },
      default: 'Draft',
    },
    finalizedAt: {
      type: Date,
      default: null,
    },
    finalizedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    addendums: {
      type: [addendumSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

encounterSchema.index({ patientId: 1, createdAt: -1 });
encounterSchema.index({ doctorId: 1, status: 1 });
encounterSchema.index({ appointmentId: 1 });

export const Encounter = mongoose.model('Encounter', encounterSchema);
