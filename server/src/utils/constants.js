export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  DOCTOR: 'doctor',
  RECEPTIONIST: 'receptionist',
  NURSE: 'nurse',
  ACCOUNTANT: 'accountant',
  PATIENT: 'patient',
});

export const ROLE_LIST = Object.freeze(Object.values(ROLES));

export const AUDIT_DOMAINS = Object.freeze({
  AUTH: 'auth',
  RBAC: 'rbac',
  ADMIN: 'admin',
  CLINICAL: 'clinical',
  PHARMACY: 'pharmacy',
  ADMISSION: 'admission',
  BILLING: 'billing',
  AI: 'ai',
  FILE: 'file',
});

export const AUDIT_OUTCOMES = Object.freeze({
  SUCCESS: 'SUCCESS',
  DENIED: 'DENIED',
  FAILURE: 'FAILURE',
});

export const DEFAULT_COOKIE_NAME = 'medicare_token';
