import mongoose from 'mongoose';

export const INVOICE_STATUSES = Object.freeze([
  'Draft',
  'Issued_Unpaid',
  'Partially_Paid',
  'Paid',
  'Void',
  'Refunded',
]);

const invoiceLineItemSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCatalog',
      required: [true, 'serviceId is required'],
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'quantity must be an integer',
      },
    },
    unitPrice: {
      amountMinor: {
        type: Number,
        required: true,
        min: 0,
        validate: {
          validator: Number.isInteger,
          message: 'unitPrice.amountMinor must be an integer',
        },
      },
      currencyCode: {
        type: String,
        required: true,
        uppercase: true,
        trim: true,
        match: /^[A-Z]{3}$/,
      },
    },
    taxRatePercent: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 0,
    },
    taxAmountMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'taxAmountMinor must be an integer',
      },
    },
    lineTotalMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'lineTotalMinor must be an integer',
      },
    },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNo: {
      type: String,
      required: [true, 'Invoice number is required'],
      unique: true,
      immutable: true,
      trim: true,
      uppercase: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: [true, 'patientId is required'],
      immutable: true,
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
    currencyCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{3}$/,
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
    lineItems: {
      type: [invoiceLineItemSchema],
      required: true,
      validate: {
        validator(items) {
          return Array.isArray(items) && items.length >= 1 && items.length <= 50;
        },
        message: 'Invoice must contain between 1 and 50 line items',
      },
    },
    subtotalMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'subtotalMinor must be an integer',
      },
    },
    discountAmountMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'discountAmountMinor must be an integer',
      },
    },
    taxTotalMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'taxTotalMinor must be an integer',
      },
    },
    totalAmountMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'totalAmountMinor must be an integer',
      },
    },
    amountPaidMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'amountPaidMinor must be an integer',
      },
    },
    balanceDueMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'balanceDueMinor must be an integer',
      },
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: INVOICE_STATUSES,
        message: 'Invalid invoice status',
      },
      default: 'Draft',
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    issuedAt: {
      type: Date,
      default: null,
    },
    voidOrRefundReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    voidedOrRefundedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

invoiceSchema.index({ patientId: 1, createdAt: -1 });
invoiceSchema.index({ status: 1, issuedAt: -1 });

export const Invoice = mongoose.model('Invoice', invoiceSchema);
