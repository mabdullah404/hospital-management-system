import mongoose from 'mongoose';

export const VISIT_TYPES = Object.freeze([
  'new_consultation',
  'follow_up',
  'emergency',
  'routine_checkup',
]);

export const APPOINTMENT_STATUSES = Object.freeze([
  'Scheduled',
  'Checked_In',
  'In_Triage',
  'Ready_For_Doctor',
  'In_Consultation',
  'Completed',
  'Cancelled',
  'No_Show',
]);

export const ACTIVE_APPOINTMENT_STATUSES = Object.freeze([
  'Scheduled',
  'Checked_In',
  'In_Triage',
  'Ready_For_Doctor',
  'In_Consultation',
]);

const appointmentSchema = new mongoose.Schema(
  {
    appointmentNo: {
      type: String,
      required: [true, 'Appointment number is required'],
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
      required: [true, 'Doctor user reference is required'],
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department reference is required'],
    },
    scheduledStart: {
      type: Date,
      required: [true, 'Scheduled start timestamp is required'],
    },
    scheduledEnd: {
      type: Date,
      required: [true, 'Scheduled end timestamp is required'],
      validate: {
        validator(value) {
          return !this.scheduledStart || value > this.scheduledStart;
        },
        message: 'scheduledEnd must be strictly later than scheduledStart',
      },
    },
    visitType: {
      type: String,
      required: [true, 'Visit type is required'],
      enum: {
        values: VISIT_TYPES,
        message: 'Invalid visit type specified',
      },
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [300, 'Reason cannot exceed 300 characters'],
      default: '',
    },
    intakePreScreenSummary: {
      type: String,
      trim: true,
      maxlength: [1500, 'Intake pre-screen summary cannot exceed 1500 characters'],
      default: '',
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: APPOINTMENT_STATUSES,
        message: 'Invalid appointment status',
      },
      default: 'Scheduled',
    },
    statusUpdatedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    statusUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'statusUpdatedBy is required'],
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: [300, 'Cancellation reason cannot exceed 300 characters'],
      default: '',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'createdBy is required'],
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

// Database-level partial unique safety net for concurrent same-start active bookings
appointmentSchema.index(
  { doctorId: 1, scheduledStart: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: [...ACTIVE_APPOINTMENT_STATUSES] },
    },
  }
);

appointmentSchema.index({ doctorId: 1, scheduledStart: 1, status: 1 });
appointmentSchema.index({ patientId: 1, scheduledStart: -1 });
appointmentSchema.index({ status: 1, scheduledStart: 1 });

export const Appointment = mongoose.model('Appointment', appointmentSchema);
