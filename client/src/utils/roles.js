export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  DOCTOR: 'doctor',
  RECEPTIONIST: 'receptionist',
  NURSE: 'nurse',
  ACCOUNTANT: 'accountant',
  PATIENT: 'patient',
});

export const ROLE_OPTIONS = Object.freeze([
  { value: ROLES.SUPER_ADMIN, label: 'Super Admin' },
  { value: ROLES.DOCTOR, label: 'Doctor' },
  { value: ROLES.NURSE, label: 'Nurse' },
  { value: ROLES.RECEPTIONIST, label: 'Receptionist' },
  { value: ROLES.ACCOUNTANT, label: 'Accountant' },
  { value: ROLES.PATIENT, label: 'Patient' },
]);

export const ROLE_META = Object.freeze({
  [ROLES.SUPER_ADMIN]: {
    label: 'Super Admin',
    homePath: '/app/admin',
    probePath: '/protected/admin',
    description: 'Facility governance, staff provisioning, catalog, and security oversight.',
  },
  [ROLES.DOCTOR]: {
    label: 'Doctor',
    homePath: '/app/doctor',
    probePath: '/protected/clinical',
    description: 'Clinical consultations, EMR review, prescriptions, and diagnostics.',
  },
  [ROLES.RECEPTIONIST]: {
    label: 'Receptionist',
    homePath: '/app/receptionist',
    probePath: '/protected/front-desk',
    description: 'Patient intake, conflict-free scheduling, check-in, and front-desk billing.',
  },
  [ROLES.NURSE]: {
    label: 'Nurse',
    homePath: '/app/nurse',
    probePath: '/protected/clinical',
    description: 'Pre-visit triage, vitals capture, lab sample tracking, and ward support.',
  },
  [ROLES.ACCOUNTANT]: {
    label: 'Accountant',
    homePath: '/app/accountant',
    probePath: '/protected/finance',
    description: 'Invoice reconciliation, refunds/voids, discharge billing gate, and financial reports.',
  },
  [ROLES.PATIENT]: {
    label: 'Patient',
    homePath: '/app/patient',
    probePath: '/protected/patient',
    description: 'Self-service appointments, finalized prescriptions, lab reports, and billing.',
  },
});

export function getRoleHomePath(role) {
  return ROLE_META[role]?.homePath || '/login';
}

export function getSidebarItemsForRole(role) {
  const home = getRoleHomePath(role);

  if (role === ROLES.SUPER_ADMIN) {
    return [
      { label: 'Overview', to: '/app/admin', implemented: true, exact: true },
      { label: 'Staff & Roles', to: '/app/admin/users', implemented: true, exact: false },
      { label: 'Patients', to: '/app/patients', implemented: true, exact: false },
      { label: 'Departments', to: '/app/admin/departments', implemented: true, exact: false },
      { label: 'Doctors', to: '/app/admin/doctors', implemented: true, exact: false },
      { label: 'Appointments', to: '/app/appointments', implemented: true, exact: false },
      { label: 'Service Catalog', to: '/app/services', implemented: true, exact: false },
      { label: 'Pharmacy Catalog', to: '/app/pharmacy/catalog', implemented: true, exact: false },
      { label: 'Wards & Beds', to: '/app/wards', implemented: true, exact: false },
      { label: 'Hospital Settings', to: '/app/settings', implemented: true, exact: false },
      { label: 'Reports & Analytics', to: '/app/reports', implemented: true, exact: false },
      { label: 'Audit Logs', to: '/app/audit-logs', implemented: true, exact: false },
      { label: 'My Profile & Security', to: '/app/profile', implemented: true, exact: true },
    ];
  }

  const roleSections = {
    [ROLES.DOCTOR]: [
      { label: 'Dashboard', to: home, implemented: true, exact: true },
      { label: 'Patients', to: '/app/patients', implemented: true, exact: false },
      { label: 'My Appointments', to: '/app/appointments', implemented: true, exact: false },
      { label: 'Patient EMR', to: '/app/emr', implemented: true, exact: false },
      { label: 'Prescriptions', to: '/app/prescriptions', implemented: true, exact: false },
      { label: 'Lab Orders', to: '/app/labs', implemented: true, exact: false },
      { label: 'Pharmacy Catalog', to: '/app/pharmacy/catalog', implemented: true, exact: false },
      { label: 'Pharmacy Dispense', to: '/app/pharmacy/dispense', implemented: true, exact: false },
      { label: 'Inpatients', to: '/app/admissions', implemented: true, exact: false },
      { label: 'My Analytics', to: '/app/reports', implemented: true, exact: false },
    ],
    [ROLES.RECEPTIONIST]: [
      { label: 'Front Desk', to: home, implemented: true, exact: true },
      { label: 'Patients', to: '/app/patients', implemented: true, exact: false },
      { label: 'Appointments', to: '/app/appointments', implemented: true, exact: false },
      { label: 'Bed Admissions', to: '/app/admissions', implemented: true, exact: false },
      { label: 'Front-Desk Billing', to: '/app/billing', implemented: true, exact: false },
      { label: 'Appointment Reports', to: '/app/reports', implemented: true, exact: false },
    ],
    [ROLES.NURSE]: [
      { label: 'Triage & Ward', to: home, implemented: true, exact: true },
      { label: 'Patients', to: '/app/patients', implemented: true, exact: false },
      { label: 'Triage Queue', to: '/app/appointments', implemented: true, exact: false },
      { label: 'Lab Samples', to: '/app/labs', implemented: true, exact: false },
      { label: 'Pharmacy Catalog', to: '/app/pharmacy/catalog', implemented: true, exact: false },
      { label: 'Pharmacy Dispense', to: '/app/pharmacy/dispense', implemented: true, exact: false },
      { label: 'Inpatient Wards', to: '/app/admissions', implemented: true, exact: false },
      { label: 'Bed Board', to: '/app/wards', implemented: true, exact: false },
    ],
    [ROLES.ACCOUNTANT]: [
      { label: 'Finance Home', to: home, implemented: true, exact: true },
      { label: 'Patients', to: '/app/patients', implemented: true, exact: false },
      { label: 'Pharmacy Pricing', to: '/app/pharmacy/catalog', implemented: true, exact: false },
      { label: 'Invoices', to: '/app/billing', implemented: true, exact: false },
      { label: 'Discharge Clearance', to: '/app/admissions', implemented: true, exact: false },
      { label: 'Billing Settings', to: '/app/settings', implemented: true, exact: false },
      { label: 'Payments Ledger', to: home, implemented: false, exact: true },
      { label: 'Financial Reports', to: '/app/reports', implemented: true, exact: false },
      { label: 'Billing Audit', to: '/app/audit-logs', implemented: true, exact: false },
    ],
    [ROLES.PATIENT]: [
      { label: 'My Health Home', to: home, implemented: true, exact: true },
      { label: 'My Health Record', to: '/app/patient/record', implemented: true, exact: true },
      { label: 'My Appointments', to: '/app/patient/appointments', implemented: true, exact: false },
      { label: 'Prescriptions', to: '/app/patient/record#prescriptions', implemented: true, exact: false },
      { label: 'Lab Reports', to: '/app/patient/record#labs', implemented: true, exact: false },
      { label: 'My Admissions', to: '/app/admissions', implemented: true, exact: false },
      { label: 'My Billing', to: '/app/billing', implemented: true, exact: false },
    ],
  };

  const items = [...(roleSections[role] || [{ label: 'Dashboard', to: home, implemented: true, exact: true }])];

  items.push({ label: 'My Profile & Security', to: '/app/profile', implemented: true, exact: true });
  return items;
}
