import mongoose from 'mongoose';

export const ALLOWED_MIME_TYPES = Object.freeze([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const storedFileSchema = new mongoose.Schema(
  {
    storageKey: {
      type: String,
      required: [true, 'storageKey is required'],
      unique: true,
      immutable: true,
      trim: true,
    },
    originalName: {
      type: String,
      required: [true, 'originalName is required'],
      trim: true,
      maxlength: [200, 'originalName cannot exceed 200 characters'],
    },
    mimeType: {
      type: String,
      required: [true, 'mimeType is required'],
      enum: {
        values: ALLOWED_MIME_TYPES,
        message: 'Unsupported file MIME type',
      },
    },
    sizeBytes: {
      type: Number,
      required: [true, 'sizeBytes is required'],
      min: [1, 'File cannot be empty'],
      max: [MAX_FILE_SIZE_BYTES, 'File size cannot exceed 5 MB'],
    },
    driver: {
      type: String,
      required: true,
      enum: ['local', 's3'],
      default: 'local',
    },
    linkedResourceType: {
      type: String,
      required: true,
      enum: ['LabOrder', 'PatientAvatar', 'UserAvatar'],
    },
    linkedResourceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      default: null,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

storedFileSchema.index({ linkedResourceType: 1, linkedResourceId: 1 });

export const StoredFile = mongoose.model('StoredFile', storedFileSchema);
