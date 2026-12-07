import mongoose from 'mongoose';

export const BED_STATUSES = Object.freeze([
  'Available',
  'Occupied',
  'Cleaning',
  'Maintenance',
]);

const bedSchema = new mongoose.Schema(
  {
    wardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ward',
      required: [true, 'wardId is required'],
    },
    bedNumber: {
      type: String,
      required: [true, 'Bed number is required'],
      trim: true,
      minlength: [1, 'Bed number is required'],
      maxlength: [30, 'Bed number cannot exceed 30 characters'],
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: BED_STATUSES,
        message: 'Invalid bed status specified',
      },
      default: 'Available',
    },
    currentAdmissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admission',
      default: null,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

bedSchema.index({ wardId: 1, bedNumber: 1 }, { unique: true });
bedSchema.index({ wardId: 1, status: 1 });

export const Bed = mongoose.model('Bed', bedSchema);
