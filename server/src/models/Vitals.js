import mongoose from 'mongoose';

const VITAL_SIGN_KEYS = [
  'systolicBp',
  'diastolicBp',
  'heartRate',
  'temperatureC',
  'respiratoryRate',
  'spo2',
  'weightKg',
  'heightCm',
];

const vitalsSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: [true, 'Patient reference is required'],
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
    systolicBp: {
      type: Number,
      min: [40, 'systolicBp must be at least 40 mmHg'],
      max: [300, 'systolicBp cannot exceed 300 mmHg'],
    },
    diastolicBp: {
      type: Number,
      min: [20, 'diastolicBp must be at least 20 mmHg'],
      max: [200, 'diastolicBp cannot exceed 200 mmHg'],
      validate: {
        validator(value) {
          if (value === undefined || value === null || this.systolicBp === undefined || this.systolicBp === null) {
            return true;
          }
          return value < this.systolicBp;
        },
        message: 'diastolicBp must be strictly less than systolicBp',
      },
    },
    heartRate: {
      type: Number,
      min: [20, 'heartRate must be at least 20 bpm'],
      max: [250, 'heartRate cannot exceed 250 bpm'],
    },
    temperatureC: {
      type: Number,
      min: [30.0, 'temperatureC must be at least 30.0 °C'],
      max: [45.0, 'temperatureC cannot exceed 45.0 °C'],
    },
    respiratoryRate: {
      type: Number,
      min: [5, 'respiratoryRate must be at least 5 breaths/min'],
      max: [60, 'respiratoryRate cannot exceed 60 breaths/min'],
    },
    spo2: {
      type: Number,
      min: [50, 'spo2 must be at least 50%'],
      max: [100, 'spo2 cannot exceed 100%'],
    },
    weightKg: {
      type: Number,
      min: [0.5, 'weightKg must be at least 0.5 kg'],
      max: [500, 'weightKg cannot exceed 500 kg'],
    },
    heightCm: {
      type: Number,
      min: [20, 'heightCm must be at least 20 cm'],
      max: [260, 'heightCm cannot exceed 260 cm'],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      default: '',
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'recordedBy is required'],
    },
    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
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

vitalsSchema.pre('validate', function ensureAtLeastOneVital(next) {
  const hasVital = VITAL_SIGN_KEYS.some(
    (key) => this[key] !== undefined && this[key] !== null
  );
  if (!hasVital) {
    this.invalidate('systolicBp', 'At least one vital sign measurement is required');
  }
  next();
});

vitalsSchema.index({ patientId: 1, recordedAt: -1 });
vitalsSchema.index({ appointmentId: 1 });

export const Vitals = mongoose.model('Vitals', vitalsSchema);
