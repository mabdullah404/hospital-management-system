import mongoose from 'mongoose';

export const WARD_TYPES = Object.freeze([
  'General',
  'Semi_Private',
  'Private',
  'ICU',
  'Emergency',
]);

const wardSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Ward code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [2, 'Ward code must be at least 2 characters'],
      maxlength: [40, 'Ward code cannot exceed 40 characters'],
    },
    name: {
      type: String,
      required: [true, 'Ward name is required'],
      unique: true,
      trim: true,
      minlength: [2, 'Ward name must be at least 2 characters'],
      maxlength: [120, 'Ward name cannot exceed 120 characters'],
    },
    wardType: {
      type: String,
      required: [true, 'Ward type is required'],
      enum: {
        values: WARD_TYPES,
        message: 'Invalid ward type specified',
      },
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
    },
    floor: {
      type: String,
      trim: true,
      maxlength: [40, 'Floor cannot exceed 40 characters'],
      default: '',
    },
    dailyRateServiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCatalog',
      required: [true, 'dailyRateServiceId is required'],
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

wardSchema.index({ wardType: 1, isActive: 1 });

export const Ward = mongoose.model('Ward', wardSchema);
