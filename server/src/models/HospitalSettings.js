import mongoose from 'mongoose';

const hospitalSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
      trim: true,
    },
    currencyCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: [/^[A-Z]{3}$/, 'currencyCode must be a 3-letter ISO code'],
      default: 'USD',
    },
    currencySymbol: {
      type: String,
      required: true,
      trim: true,
      maxlength: [5, 'currencySymbol cannot exceed 5 characters'],
      default: '$',
    },
    minorUnitDigits: {
      type: Number,
      required: true,
      enum: [0, 2, 3],
      default: 2,
      validate: {
        validator: Number.isInteger,
        message: 'minorUnitDigits must be an integer',
      },
    },
    defaultTaxRatePercent: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      max: 100,
    },
    requireBedCleaning: {
      type: Boolean,
      required: true,
      default: true,
    },
    allowPartialPaymentDischarge: {
      type: Boolean,
      required: true,
      default: false,
    },
    hospitalName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'MediCare HMS',
    },
    hospitalTagline: {
      type: String,
      trim: true,
      maxlength: 200,
      default: 'সুস্থ থাকুন, নিরাপদ থাকুন — আধুনিক ডিজিটাল হাসপাতাল সেবা',
    },
    contactAddress: { type: String, trim: true, maxlength: 300, default: '' },
    contactPhone: { type: String, trim: true, maxlength: 40, default: '' },
    contactEmail: { type: String, trim: true, maxlength: 120, default: '' },
    emergencyPhone: { type: String, trim: true, maxlength: 40, default: '' },
    openingHours: { type: String, trim: true, maxlength: 120, default: '' },
    facebookUrl: { type: String, trim: true, maxlength: 200, default: '' },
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

export const HospitalSettings = mongoose.model('HospitalSettings', hospitalSettingsSchema);

export const DEFAULT_HOSPITAL_SETTINGS = Object.freeze({
  key: 'default',
  currencyCode: 'USD',
  currencySymbol: '$',
  minorUnitDigits: 2,
  defaultTaxRatePercent: 0,
  requireBedCleaning: true,
  allowPartialPaymentDischarge: false,
  hospitalName: 'MediCare HMS',
  hospitalTagline: 'সুস্থ থাকুন, নিরাপদ থাকুন — আধুনিক ডিজিটাল হাসপাতাল সেবা',
  contactAddress: '',
  contactPhone: '',
  contactEmail: '',
  emergencyPhone: '',
  openingHours: '',
  facebookUrl: '',
});

/**
 * Return the singleton HospitalSettings document, falling back to v1.2 defaults
 * (USD, minorUnitDigits=2) when no settings record has been persisted yet.
 */
export async function getHospitalSettings() {
  const existing = await HospitalSettings.findOne({ key: 'default' }).lean();
  if (existing) {
    return existing;
  }
  return { ...DEFAULT_HOSPITAL_SETTINGS };
}
