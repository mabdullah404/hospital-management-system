import mongoose from 'mongoose';

const weeklyScheduleSlotSchema = new mongoose.Schema(
  {
    dayOfWeek: {
      type: Number,
      required: [true, 'dayOfWeek is required'],
      min: [0, 'dayOfWeek must be between 0 (Sunday) and 6 (Saturday)'],
      max: [6, 'dayOfWeek must be between 0 (Sunday) and 6 (Saturday)'],
      validate: {
        validator: Number.isInteger,
        message: 'dayOfWeek must be an integer between 0 and 6',
      },
    },
    startTime: {
      type: String,
      required: [true, 'startTime is required'],
      trim: true,
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'startTime must follow HH:mm 24-hour format'],
    },
    endTime: {
      type: String,
      required: [true, 'endTime must follow HH:mm 24-hour format'],
      trim: true,
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'endTime must follow HH:mm 24-hour format'],
    },
    isAvailable: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  { _id: false }
);

const doctorProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Linked doctor userId is required'],
      unique: true,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Primary departmentId is required'],
    },
    specialization: {
      type: String,
      required: [true, 'Specialization is required'],
      trim: true,
      minlength: [2, 'Specialization must be at least 2 characters'],
      maxlength: [100, 'Specialization cannot exceed 100 characters'],
    },
    licenseNumber: {
      type: String,
      required: [true, 'License number is required'],
      trim: true,
      unique: true,
      minlength: [2, 'License number must be at least 2 characters'],
      maxlength: [60, 'License number cannot exceed 60 characters'],
    },
    qualification: {
      type: String,
      trim: true,
      maxlength: [150, 'Qualification cannot exceed 150 characters'],
      default: '',
    },
    consultationServiceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    slotDurationMinutes: {
      type: Number,
      required: true,
      default: 20,
      min: [10, 'slotDurationMinutes must be at least 10'],
      max: [120, 'slotDurationMinutes cannot exceed 120'],
    },
    weeklySchedule: {
      type: [weeklyScheduleSlotSchema],
      required: true,
      default: [],
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
      default: '',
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

doctorProfileSchema.index({ departmentId: 1, isActive: 1 });
doctorProfileSchema.index({ specialization: 1 });

export const DoctorProfile = mongoose.model('DoctorProfile', doctorProfileSchema);
