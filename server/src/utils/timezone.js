import { getEnv } from '../config/env.js';
import { ValidationError } from '../errors/AppError.js';

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const formatterCache = new Map();

function getFormatter(timeZone) {
  if (!formatterCache.has(timeZone)) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatterCache.get(timeZone);
}

/**
 * Resolve configured facility IANA timezone (default: Asia/Dhaka).
 */
export function getFacilityTimeZone() {
  const { facilityTimeZone } = getEnv();
  return facilityTimeZone || 'Asia/Dhaka';
}

/**
 * Validate a strict YYYY-MM-DD calendar date and return parsed numeric parts + weekday (0=Sun..6=Sat).
 */
export function parseStrictDateString(dateStr) {
  const match = DATE_REGEX.exec(String(dateStr || '').trim());
  if (!match) {
    throw new ValidationError('Date must follow strict YYYY-MM-DD format.');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utcCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    utcCheck.getUTCFullYear() !== year ||
    utcCheck.getUTCMonth() !== month - 1 ||
    utcCheck.getUTCDate() !== day
  ) {
    throw new ValidationError('Invalid calendar date provided.');
  }

  return {
    dateStr: `${match[1]}-${match[2]}-${match[3]}`,
    year,
    month,
    day,
    dayOfWeek: utcCheck.getUTCDay(),
  };
}

export function addDaysToDateString(dateStr, days) {
  const { year, month, day } = parseStrictDateString(dateStr);
  const next = new Date(Date.UTC(year, month - 1, day + days));
  const y = String(next.getUTCFullYear()).padStart(4, '0');
  const m = String(next.getUTCMonth() + 1).padStart(2, '0');
  const d = String(next.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getZonedParts(date, timeZone) {
  const parts = getFormatter(timeZone).formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/**
 * Convert facility local (YYYY-MM-DD, HH:mm) in the configured IANA timezone to a UTC Date.
 */
export function facilityLocalToUtcDate(dateStr, hhmm, timeZone = getFacilityTimeZone()) {
  const { year, month, day } = parseStrictDateString(dateStr);
  const timeMatch = TIME_REGEX.exec(String(hhmm || '').trim());
  if (!timeMatch) {
    throw new ValidationError('Time must follow HH:mm 24-hour format.');
  }

  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const targetUtcLikeMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  // Two-pass offset resolution handles DST transitions accurately as well as fixed offsets (e.g. Asia/Dhaka)
  let candidateMs = targetUtcLikeMs;
  for (let i = 0; i < 2; i += 1) {
    const parts = getZonedParts(new Date(candidateMs), timeZone);
    const actualUtcLikeMs = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      0
    );
    candidateMs += targetUtcLikeMs - actualUtcLikeMs;
  }

  return new Date(candidateMs);
}

/**
 * Convert a UTC Date into facility local date string (YYYY-MM-DD) and HH:mm.
 */
export function utcDateToFacilityLocal(utcDate, timeZone = getFacilityTimeZone()) {
  const dateObj = utcDate instanceof Date ? utcDate : new Date(utcDate);
  const parts = getZonedParts(dateObj, timeZone);
  const dateStr = `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
  const hhmm = `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
  return { dateStr, hhmm };
}

/**
 * Return UTC [startUtc, endUtc) bounds for a facility local calendar date (YYYY-MM-DD).
 */
export function getFacilityDayUtcRange(dateStr, timeZone = getFacilityTimeZone()) {
  const startUtc = facilityLocalToUtcDate(dateStr, '00:00', timeZone);
  const nextDateStr = addDaysToDateString(dateStr, 1);
  const endUtc = facilityLocalToUtcDate(nextDateStr, '00:00', timeZone);
  return { startUtc, endUtc };
}

export function minutesToHHmm(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function hhmmToMinutes(hhmm) {
  const match = TIME_REGEX.exec(String(hhmm || '').trim());
  if (!match) {
    throw new ValidationError('Time must follow HH:mm 24-hour format.');
  }
  return Number(match[1]) * 60 + Number(match[2]);
}
