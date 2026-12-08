import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';

const UNIT_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

/**
 * Parse a duration string like "8h" or "30m" into milliseconds for cookie maxAge.
 * @param {string|number} expiresIn
 * @returns {number}
 */
export function parseDurationToMs(expiresIn) {
  if (typeof expiresIn === 'number' && Number.isFinite(expiresIn)) {
    return expiresIn * 1000;
  }
  const match = String(expiresIn).trim().match(/^(\d+)([smhd])$/i);
  if (!match) {
    return 8 * 60 * 60 * 1000;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  return value * UNIT_MS[unit];
}

/**
 * Sign a minimal, non-sensitive JWT payload for HTTP-only cookie sessions.
 * @param {{ id: string, role: string, tokenVersion: number }} user
 */
export function signAuthToken(user) {
  const env = getEnv();
  return jwt.sign(
    {
      sub: String(user.id || user._id),
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

/**
 * Verify and decode a JWT session token.
 * @param {string} token
 */
export function verifyAuthToken(token) {
  const env = getEnv();
  return jwt.verify(token, env.jwtSecret);
}

/**
 * Build secure HttpOnly cookie attributes for issuing session cookies.
 */
export function getAuthCookieOptions() {
  const env = getEnv();
  return {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.isProd || env.cookieSameSite === 'none',
    path: '/',
    maxAge: parseDurationToMs(env.jwtExpiresIn),
  };
}

/**
 * Build matching cookie attributes for clearing the HttpOnly session cookie.
 */
export function getClearCookieOptions() {
  const env = getEnv();
  return {
    httpOnly: true,
    sameSite: env.cookieSameSite,
    secure: env.isProd || env.cookieSameSite === 'none',
    path: '/',
  };
}
