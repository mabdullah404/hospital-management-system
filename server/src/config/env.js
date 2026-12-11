import dotenv from 'dotenv';
import { DEFAULT_COOKIE_NAME } from '../utils/constants.js';

dotenv.config();

const PLACEHOLDER_SECRETS = new Set([
  'replace_with_a_strong_64_char_random_secret_in_env',
  'your_jwt_secret_here',
  'changeme',
]);

const PLACEHOLDER_GEMINI_KEYS = new Set([
  'your_google_gemini_api_key_here',
  'replace_with_gemini_api_key',
  'changeme',
]);

/**
 * Resolve runtime environment configuration with fail-fast validation
 * outside automated unit/integration test environments.
 */
export function getEnv() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isTest = nodeEnv === 'test';
  const isProd = nodeEnv === 'production';

  const port = Number(process.env.PORT || 5000);
  const mongoUri = process.env.MONGO_URI || '';
  const jwtSecret = process.env.JWT_SECRET || '';
  const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '8h';
  const cookieName = process.env.COOKIE_NAME || DEFAULT_COOKIE_NAME;
  const cookieSameSite = (process.env.COOKIE_SAME_SITE || (isProd ? 'none' : 'lax'))
    .trim()
    .toLowerCase();
  if (!['lax', 'strict', 'none'].includes(cookieSameSite)) {
    throw new Error('Invalid COOKIE_SAME_SITE value (expected lax, strict, or none)');
  }
  const fileStorageDir = (process.env.FILE_STORAGE_DIR || '').trim();
  const rawClientUrl = process.env.CLIENT_URL || '';
  const clientUrl = rawClientUrl || 'http://localhost:5173';
  const facilityTimeZone = process.env.FACILITY_TIMEZONE || 'Asia/Dhaka';
  const rawGeminiApiKey = (process.env.GEMINI_API_KEY || '').trim();
  const isGeminiPlaceholder = !rawGeminiApiKey || PLACEHOLDER_GEMINI_KEYS.has(rawGeminiApiKey);
  const geminiApiKey = isGeminiPlaceholder ? '' : rawGeminiApiKey;
  const geminiModel = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
  const imgbbApiKey = (process.env.IMGBB_API_KEY || '').trim();
  const stripeSecretKey = (process.env.STRIPE_SECRET_KEY || '').trim();
  const stripePublishableKey = (process.env.STRIPE_PUBLISHABLE_KEY || '').trim();
  const stripeWebhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  const smtpHost = (process.env.SMTP_HOST || '').trim();
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPassword = process.env.SMTP_PASSWORD || '';
  const smtpFrom = (process.env.SMTP_FROM || '').trim();
  const rawSmtpSecure = (process.env.SMTP_SECURE || 'false').trim().toLowerCase();
  const smtpSecure = rawSmtpSecure === 'true';
  const smtpConfigured = [smtpHost, smtpUser, smtpPassword, smtpFrom].every(Boolean);
  const smtpPartiallyConfigured =
    [smtpHost, smtpUser, smtpPassword, smtpFrom].some(Boolean) && !smtpConfigured;
  if (!['true', 'false'].includes(rawSmtpSecure)) {
    throw new Error('Invalid SMTP_SECURE value (expected true or false)');
  }
  if (
    smtpPartiallyConfigured ||
    (smtpConfigured && (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535))
  ) {
    throw new Error('Password reset email requires a complete, valid SMTP configuration.');
  }
  const allowedOrigins = clientUrl
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (!isTest) {
    if (!mongoUri) {
      throw new Error('Missing required environment variable: MONGO_URI');
    }
    if (!jwtSecret || jwtSecret.length < 32 || PLACEHOLDER_SECRETS.has(jwtSecret)) {
      throw new Error('Missing, weak, or placeholder JWT_SECRET (minimum 32 random chars required)');
    }
    if (isProd && !rawClientUrl) {
      throw new Error('Missing required production environment variable: CLIENT_URL');
    }
    if (isProd && isGeminiPlaceholder) {
      throw new Error('Missing or placeholder production environment variable: GEMINI_API_KEY');
    }
  }

  return Object.freeze({
    nodeEnv,
    isTest,
    isProd,
    port,
    mongoUri,
    jwtSecret: jwtSecret || 'test-only-jwt-secret-key-minimum-32-chars!!',
    jwtExpiresIn,
    cookieName,
    cookieSameSite,
    fileStorageDir,
    clientUrl: allowedOrigins[0] || 'http://localhost:5173',
    allowedOrigins,
    facilityTimeZone,
    geminiApiKey,
    geminiModel,
    imgbbApiKey,
    stripeSecretKey,
    stripePublishableKey,
    stripeWebhookSecret,
    passwordResetEmailEnabled: smtpConfigured,
    smtp: smtpConfigured
      ? { host: smtpHost, port: smtpPort, user: smtpUser, password: smtpPassword, from: smtpFrom, secure: smtpSecure }
      : null,
    trustProxy: process.env.TRUST_PROXY === 'true',
  });
}
