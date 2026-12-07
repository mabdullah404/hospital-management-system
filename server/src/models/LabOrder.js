import mongoose from 'mongoose';

export const LAB_PRIORITIES = Object.freeze(['Routine', 'Urgent', 'STAT']);
export const LAB_STATUSES = Object.freeze([
  'Ordered',
  'Sample_Collected',
  'In_Progress',
  'Published',
  'Cancelled',
]);
export const LAB_RESULT_FLAGS = Object.freeze(['Normal', 'High', 'Low', 'Critical']);

const labResultItemSchema = new mongoose.Schema(
  {
    parameter: {
      type: String,
      required: [true, 'Result parameter is required'],
      trim: true,
      maxlength: [120, 'Parameter name cannot exceed 120 characters'],
    },
    value: {
      type: String,
      required: [true, 'Result value is required'],
      trim: true,
      maxlength: [120, 'Result value cannot exceed 120 characters'],
    },
    unit: {
      type: String,
      trim: true,
      maxlength: [40, 'Unit cannot exceed 40 characters'],
      default: '',
    },
    referenceRange: {
      type: String,
      trim: true,
      maxlength: [100, 'Reference range cannot exceed 100 characters'],
      default: '',
    },
    flag: {
      type: String,
      required: true,
      enum: {
        values: LAB_RESULT_FLAGS,
        message: 'Invalid result flag specified',
      },
      default: 'Normal',
    },
  },
  { _id: false }
);

const labOrderSchema = new mongoose.Schema(
  {
    orderNo: {
      type: String,
      required: [true, 'Lab order number is required'],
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
    encounterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Encounter',
      default: null,
    },
    admissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admission',
      default: null,
    },
    orderedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'orderedBy is required'],
      immutable: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCatalog',
      required: [true, 'serviceId is required'],
    },
    testName: {
      type: String,
      required: [true, 'testName snapshot is required'],
      trim: true,
      maxlength: [120, 'testName cannot exceed 120 characters'],
    },
    priority: {
      type: String,
      required: true,
      enum: {
        values: LAB_PRIORITIES,
        message: 'Invalid lab priority specified',
      },
      default: 'Routine',
    },
    clinicalIndication: {
      type: String,
      trim: true,
      maxlength: [500, 'clinicalIndication cannot exceed 500 characters'],
      default: '',
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: LAB_STATUSES,
        message: 'Invalid lab order status specified',
      },
      default: 'Ordered',
    },
    sampleCollectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    sampleCollectedAt: {
      type: Date,
      default: null,
    },
    results: {
      type: [labResultItemSchema],
      default: [],
    },
    interpretation: {
      type: String,
      trim: true,
      maxlength: [2000, 'Interpretation cannot exceed 2000 characters'],
      default: '',
    },
    attachmentFileIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'StoredFile',
      },
    ],
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

labOrderSchema.index({ patientId: 1, status: 1, createdAt: -1 });
labOrderSchema.index({ encounterId: 1, createdAt: -1 });
labOrderSchema.index({ status: 1, priority: 1, createdAt: 1 });

export const LabOrder = mongoose.model('LabOrder', labOrderSchema);
