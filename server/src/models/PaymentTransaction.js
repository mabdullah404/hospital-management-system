import mongoose from 'mongoose';

export const TRANSACTION_TYPES = Object.freeze(['Payment', 'Refund', 'Adjustment']);
export const PAYMENT_METHODS = Object.freeze([
  'Cash',
  'Card_Sim',
  'Insurance_Sim',
  'System_Adjustment',
  'Stripe',
]);

const paymentTransactionSchema = new mongoose.Schema(
  {
    transactionNo: {
      type: String,
      required: [true, 'Transaction number is required'],
      unique: true,
      immutable: true,
      trim: true,
      uppercase: true,
    },
    invoiceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invoice',
      required: true,
      immutable: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      immutable: true,
    },
    type: {
      type: String,
      required: true,
      immutable: true,
      enum: {
        values: TRANSACTION_TYPES,
        message: 'Invalid transaction type',
      },
    },
    method: {
      type: String,
      required: true,
      immutable: true,
      enum: {
        values: PAYMENT_METHODS,
        message: 'Invalid payment method',
      },
    },
    amountMinor: {
      type: Number,
      required: true,
      immutable: true,
      min: [1, 'amountMinor must be greater than 0'],
      validate: {
        validator: Number.isInteger,
        message: 'amountMinor must be an integer',
      },
    },
    currencyCode: {
      type: String,
      required: true,
      immutable: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z]{3}$/,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    notes: {
      type: String,
      immutable: true,
      trim: true,
      maxlength: [300, 'Notes cannot exceed 300 characters'],
      default: '',
    },
    externalTransactionId: {
      type: String,
      immutable: true,
      trim: true,
      maxlength: 200,
      default: undefined,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

paymentTransactionSchema.index({ externalTransactionId: 1 }, { unique: true, sparse: true });

function rejectLedgerMutation() {
  throw new Error('PaymentTransaction records are append-only and cannot be modified or deleted.');
}

paymentTransactionSchema.pre('updateOne', rejectLedgerMutation);
paymentTransactionSchema.pre('updateMany', rejectLedgerMutation);
paymentTransactionSchema.pre('findOneAndUpdate', rejectLedgerMutation);
paymentTransactionSchema.pre('deleteOne', rejectLedgerMutation);
paymentTransactionSchema.pre('deleteMany', rejectLedgerMutation);
paymentTransactionSchema.pre('findOneAndDelete', rejectLedgerMutation);

paymentTransactionSchema.index({ invoiceId: 1, createdAt: 1 });
paymentTransactionSchema.index({ createdAt: -1, type: 1 });

export const PaymentTransaction = mongoose.model('PaymentTransaction', paymentTransactionSchema);
