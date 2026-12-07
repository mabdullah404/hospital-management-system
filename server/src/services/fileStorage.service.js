import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { AuthorizationError, NotFoundError, ValidationError } from '../errors/AppError.js';
import { LabOrder } from '../models/LabOrder.js';
import { Patient } from '../models/Patient.js';
import { MAX_FILE_SIZE_BYTES, StoredFile } from '../models/StoredFile.js';
import { AUDIT_DOMAINS, AUDIT_OUTCOMES, ROLES } from '../utils/constants.js';
import { recordAuditEvent } from './audit.service.js';
import { assertClinicalPatientAccess } from './patient.service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STORAGE_DIR = path.resolve(__dirname, '../../storage/private');
const SAFE_STORAGE_KEY_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|png|jpg)$/;

const MIME_TO_EXT = Object.freeze({
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
});

export function getStorageRootDir() {
  return path.resolve(process.env.FILE_STORAGE_DIR || DEFAULT_STORAGE_DIR);
}

export function resolveSafeStoragePath(storageKey) {
  if (!SAFE_STORAGE_KEY_REGEX.test(storageKey)) {
    throw new ValidationError('Invalid file storage key.');
  }
  const root = getStorageRootDir();
  const target = path.resolve(root, storageKey);
  if (!target.startsWith(`${root}${path.sep}`)) {
    throw new ValidationError('Invalid file storage path.');
  }
  return target;
}

export function sanitizeOriginalFilename(rawName = 'attachment') {
  const base = path.basename(String(rawName || 'attachment')).replace(/[^\w.\- ()]/g, '_');
  return (base || 'attachment').slice(0, 200);
}

/**
 * Inspect file header magic bytes rather than trusting extension or Content-Type header.
 */
export function detectMagicByteMimeType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return null;
  }

  // PDF: %PDF-
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  return null;
}

export function toStoredFileDto(doc) {
  return {
    id: String(doc._id),
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    linkedResourceType: doc.linkedResourceType,
    linkedResourceId: String(doc.linkedResourceId),
    patientId: doc.patientId ? String(doc.patientId) : null,
    uploadedBy: String(doc.uploadedBy),
    createdAt: doc.createdAt,
  };
}

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
}).single('file');

export function uploadLabAttachmentMiddleware(req, res, next) {
  memoryUpload(req, res, (err) => {
    if (!err) {
      return next();
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new ValidationError('Uploaded file exceeds maximum allowed size of 5 MB.'));
      }
      return next(new ValidationError(err.message || 'Invalid multipart file upload.'));
    }
    return next(err);
  });
}

/**
 * Validate uploaded buffer (magic bytes, MIME alignment, bounds), persist safely to
 * private local storage under a random UUID storageKey, and record StoredFile metadata.
 */
export async function saveValidatedLabAttachment({ file, labOrder, actor, ipAddress = null }) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new ValidationError('A non-empty PDF, PNG, or JPEG file is required.');
  }

  if (file.buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new ValidationError('Uploaded file exceeds maximum allowed size of 5 MB.');
  }

  const detectedMime = detectMagicByteMimeType(file.buffer);
  if (!detectedMime) {
    throw new ValidationError(
      'Unsupported or invalid file content. Only valid PDF, PNG, and JPEG files are allowed.'
    );
  }

  const declaredMime = String(file.mimetype || '').toLowerCase();
  const mimeAliases =
    declaredMime === 'image/jpg' ? 'image/jpeg' : declaredMime;
  if (mimeAliases && mimeAliases !== 'application/octet-stream' && mimeAliases !== detectedMime) {
    throw new ValidationError('File content does not match the declared MIME type.');
  }

  const ext = MIME_TO_EXT[detectedMime];
  const storageKey = `${crypto.randomUUID()}${ext}`;
  const safeOriginalName = sanitizeOriginalFilename(file.originalname);
  const storageRoot = getStorageRootDir();
  const targetPath = resolveSafeStoragePath(storageKey);

  await fs.mkdir(storageRoot, { recursive: true });
  await fs.writeFile(targetPath, file.buffer, { flag: 'wx' });

  let created;
  try {
    created = await StoredFile.create({
      storageKey,
      originalName: safeOriginalName,
      mimeType: detectedMime,
      sizeBytes: file.buffer.length,
      driver: 'local',
      linkedResourceType: 'LabOrder',
      linkedResourceId: labOrder._id,
      patientId: labOrder.patientId,
      uploadedBy: actor.id,
    });
  } catch (err) {
    await fs.unlink(targetPath).catch(() => {});
    throw err;
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'FILE_UPLOADED',
    domain: AUDIT_DOMAINS.FILE,
    resourceType: 'StoredFile',
    resourceId: created._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      linkedResourceType: 'LabOrder',
      linkedResourceId: String(labOrder._id),
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
    },
    ipAddress,
  });

  return created;
}

/**
 * Authorize and load a StoredFile + binary buffer for RBAC-gated download.
 */
export async function getAuthorizedFileDownload(fileId, actor, ipAddress = null) {
  const fileDoc = await StoredFile.findById(fileId).lean();
  if (!fileDoc) {
    throw new NotFoundError('File not found');
  }

  if (fileDoc.linkedResourceType !== 'LabOrder') {
    throw new AuthorizationError('Access denied.');
  }

  const labOrder = await LabOrder.findById(fileDoc.linkedResourceId).lean();
  if (!labOrder) {
    throw new NotFoundError('Linked laboratory order not found');
  }

  const patient = await Patient.findById(labOrder.patientId);
  if (!patient) {
    throw new NotFoundError('Patient not found');
  }

  if (actor.role === ROLES.PATIENT) {
    if (
      !patient.userId ||
      String(patient.userId) !== String(actor.id) ||
      labOrder.status !== 'Published'
    ) {
      await recordAuditEvent({
        actorId: actor.id,
        actorRole: actor.role,
        action: 'AUTH_RBAC_DENIED',
        domain: AUDIT_DOMAINS.RBAC,
        resourceType: 'StoredFile',
        resourceId: fileDoc._id,
        outcome: AUDIT_OUTCOMES.DENIED,
        metadata: { reason: 'patient_file_download_denied' },
        ipAddress,
      });
      throw new AuthorizationError('Access denied.');
    }
  } else if (actor.role === ROLES.DOCTOR || actor.role === ROLES.NURSE) {
    await assertClinicalPatientAccess(actor, patient, ipAddress);
  } else {
    throw new AuthorizationError('Access denied.');
  }

  const filePath = resolveSafeStoragePath(fileDoc.storageKey);
  let buffer;
  try {
    buffer = await fs.readFile(filePath);
  } catch {
    throw new NotFoundError('Stored file content is unavailable.');
  }

  await recordAuditEvent({
    actorId: actor.id,
    actorRole: actor.role,
    action: 'FILE_DOWNLOADED',
    domain: AUDIT_DOMAINS.FILE,
    resourceType: 'StoredFile',
    resourceId: fileDoc._id,
    outcome: AUDIT_OUTCOMES.SUCCESS,
    metadata: {
      linkedResourceType: fileDoc.linkedResourceType,
      linkedResourceId: String(fileDoc.linkedResourceId),
    },
    ipAddress,
  });

  return {
    file: toStoredFileDto(fileDoc),
    buffer,
  };
}
