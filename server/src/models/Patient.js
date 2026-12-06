import mongoose from 'mongoose';

export const PATIENT_GENDERS = Object.freeze(['male', 'female', 'other', 'prefer_not_to_say']);
export const BLOOD_GROUPS = Object.freeze([
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
  'Unknown',
]);
export const ALLERGY_SEVERITIES = Object.freeze(['mild', 'moderate', 'severe']);

const addressSchema = new mongoose.Schema(
  {
    line1: { type: String, trim: true, maxlength: 150, default: '' },
    city: { type: String, trim: true, maxlength: 80, default: '' },
    state: { type: String, trim: true, maxlength: 80, default: '' },
    postalCode: { type: String, trim: true, maxlength: 20, default: '' },
  },
  { _id: false }
);

const emergencyContactSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 100, default: '' },
    relationship: { type: String, trim: true, maxlength: 60, default: '' },
    phone: { type: String, trim: true, maxlength: 30, default: '' },
  },
  { _id: false }
);

const allergySchema = new mongoose.Schema(
  {
    substance: {
      type: String,
      required: [true, 'Allergy substance is required'],
      trim: true,
      maxlength: [100, 'Substance cannot exceed 100 characters'],
    },
    reaction: {
      type: String,
      trim: true,
      maxlength: [150, 'Reaction cannot exceed 150 characters'],
      default: '',
    },
    severity: {
      type: String,
      required: true,
      enum: {
        values: ALLERGY_SEVERITIES,
        message: 'Invalid allergy severity',
      },
      default: 'mild',
    },
    recordedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const patientSchema = new mongoose.Schema(
  {
    mrn: {
      type: String,
      required: [true, 'Medical Record Number (MRN) is required'],
      unique: true,
      immutable: true,
      trim: true,
      uppercase: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
      minlength: [1, 'First name must be at least 1 character'],
      maxlength: [60, 'First name cannot exceed 60 characters'],
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
      minlength: [1, 'Last name must be at least 1 character'],
      maxlength: [60, 'Last name cannot exceed 60 characters'],
    },
    dateOfBirth: {
      type: Date,
      required: [true, 'Date of birth is required'],
      validate: {
        validator(value) {
          return value instanceof Date && !Number.isNaN(value.getTime()) && value <= new Date();
        },
        message: 'Date of birth cannot be in the future',
      },
    },
    gender: {
      type: String,
      required: [true, 'Gender is required'],
      enum: {
        values: PATIENT_GENDERS,
        message: 'Invalid gender specified',
      },
    },
    bloodGroup: {
      type: String,
      enum: {
        values: BLOOD_GROUPS,
        message: 'Invalid blood group specified',
      },
      default: 'Unknown',
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      minlength: [6, 'Phone number must be at least 6 characters'],
      maxlength: [30, 'Phone number cannot exceed 30 characters'],
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
      default: null,
    },
    address: {
      type: addressSchema,
      default: () => ({}),
    },
    emergencyContact: {
      type: emergencyContactSchema,
      default: () => ({}),
    },
    // Tier 2 Clinical PHI — strictly masked from receptionist, accountant, and super_admin
    allergies: {
      type: [allergySchema],
      default: [],
    },
    chronicConditions: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 120,
        },
      ],
      validate: {
        validator(arr) {
          return !Array.isArray(arr) || arr.length <= 50;
        },
        message: 'Chronic conditions cannot exceed 50 items',
      },
      default: [],
    },
    /**
     * Explicit care-team assignment list used in Module 2 for deny-by-default
     * clinical scoping (`doctor` / `nurse`) prior to Appointment & Admission
     * assignment modules (Modules 5 & 11). Masked from non-clinical roles.
     */
    assignedClinicianIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
      ],
      default: [],
    },
    registeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'RegisteredBy actor is required'],
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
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

// Sparse unique index on linked portal userId so multiple non-portal patients (userId: null) are allowed
patientSchema.index(
  { userId: 1 },
  {
    unique: true,
    partialFilterExpression: { userId: { $type: 'objectId' } },
  }
);
patientSchema.index({ lastName: 1, firstName: 1 });
patientSchema.index({ phone: 1 });
patientSchema.index({ assignedClinicianIds: 1, isActive: 1 });

export const Patient = mongoose.model('Patient', patientSchema);
