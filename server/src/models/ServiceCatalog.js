import mongoose from 'mongoose';

export const SERVICE_CATEGORIES = Object.freeze([
  'consultation',
  'laboratory',
  'bed_charge',
  'procedure',
  'nursing',
  'other',
]);

const serviceCatalogSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Service code is required'],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: [40, 'Service code cannot exceed 40 characters'],
    },
    name: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      minlength: [2, 'Service name must be at least 2 characters'],
      maxlength: [120, 'Service name cannot exceed 120 characters'],
    },
    category: {
      type: String,
      required: [true, 'Service category is required'],
      enum: {
        values: SERVICE_CATEGORIES,
        message: 'Invalid service category specified',
      },
    },
    unitPrice: {
      amountMinor: {
        type: Number,
        required: [true, 'amountMinor is required'],
        min: [0, 'amountMinor cannot be negative'],
        validate: {
          validator: Number.isInteger,
          message: 'amountMinor must be an integer',
        },
      },
      currencyCode: {
        type: String,
        required: [true, 'currencyCode is required'],
        uppercase: true,
        trim: true,
        match: [/^[A-Z]{3}$/, 'currencyCode must be a 3-letter ISO code'],
        default: 'USD',
      },
    },
    taxRatePercent: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'taxRatePercent cannot be negative'],
      max: [100, 'taxRatePercent cannot exceed 100'],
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

serviceCatalogSchema.index({ category: 1, isActive: 1, name: 1 });

export const ServiceCatalog = mongoose.model('ServiceCatalog', serviceCatalogSchema);
