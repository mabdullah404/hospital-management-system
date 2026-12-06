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
      { label: 'Departments', to: home, implemented: false, exact: true },
      { label: 'Service Catalog', to: home, implemented: false, exact: true },
      { label: 'Audit Logs', to: home, implemented: false, exact: true },
      { label: 'My Profile & Security', to: '/app/profile', implemented: true, exact: true },
    ];
  }

  const roleSections = {
    [ROLES.DOCTOR]: ['Dashboard', 'My Appointments', 'Patient EMR', 'Prescriptions', 'Lab Orders'],
    [ROLES.RECEPTIONIST]: ['Front Desk', 'Patients', 'Appointments', 'Front-Desk Billing'],
    [ROLES.NURSE]: ['Triage & Ward', 'Triage Queue', 'Lab Samples', 'Inpatient Wards'],
    [ROLES.ACCOUNTANT]: ['Finance Home', 'Invoices', 'Payments Ledger', 'Financial Reports'],
    [ROLES.PATIENT]: ['My Health Home', 'My Appointments', 'Prescriptions', 'Lab Reports', 'My Billing'],
  };

  const labels = roleSections[role] || ['Dashboard'];
  const items = labels.map((label, idx) => ({
    label,
    to: home,
    implemented: idx === 0,
    exact: true,
  }));

  items.push({ label: 'My Profile & Security', to: '/app/profile', implemented: true, exact: true });
  return items;
}
