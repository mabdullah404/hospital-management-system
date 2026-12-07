import mongoose from 'mongoose';

export const MEDICATION_FORMS = Object.freeze([
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Ointment',
  'Drops',
  'Other',
]);

const medicationSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: [true, 'Medication SKU is required'],
      unique: true,
      uppercase: true,
      trim: true,
      minlength: [2, 'SKU must be at least 2 characters'],
      maxlength: [40, 'SKU cannot exceed 40 characters'],
    },
    name: {
      type: String,
      required: [true, 'Medication name is required'],
      trim: true,
      minlength: [2, 'Medication name must be at least 2 characters'],
      maxlength: [120, 'Medication name cannot exceed 120 characters'],
    },
    genericName: {
      type: String,
      trim: true,
      maxlength: [120, 'Generic name cannot exceed 120 characters'],
      default: '',
    },
    form: {
      type: String,
      required: [true, 'Medication form is required'],
      enum: {
        values: MEDICATION_FORMS,
        message: 'Invalid medication form specified',
      },
    },
    strength: {
      type: String,
      required: [true, 'Medication strength is required'],
      trim: true,
      minlength: [1, 'Medication strength is required'],
      maxlength: [60, 'Strength cannot exceed 60 characters'],
    },
    stockQuantity: {
      type: Number,
      required: [true, 'Stock quantity is required'],
      default: 0,
      min: [0, 'Stock quantity cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'stockQuantity must be an integer',
      },
    },
    reorderLevel: {
      type: Number,
      required: [true, 'Reorder level is required'],
      default: 10,
      min: [0, 'Reorder level cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'reorderLevel must be an integer',
      },
    },
    unitPrice: {
      amountMinor: {
        type: Number,
        required: [true, 'unitPrice.amountMinor is required'],
        min: [0, 'unitPrice.amountMinor cannot be negative'],
        validate: {
          validator: Number.isInteger,
          message: 'unitPrice.amountMinor must be an integer',
        },
      },
      currencyCode: {
        type: String,
        required: [true, 'unitPrice.currencyCode is required'],
        uppercase: true,
        trim: true,
        match: [/^[A-Z]{3}$/, 'unitPrice.currencyCode must be a 3-letter ISO code'],
        default: 'USD',
      },
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

medicationSchema.index({ name: 1, isActive: 1 });
medicationSchema.index({ stockQuantity: 1, reorderLevel: 1 });

export const Medication = mongoose.model('Medication', medicationSchema);
