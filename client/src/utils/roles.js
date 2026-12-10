export const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  DOCTOR: 'doctor',
  RECEPTIONIST: 'receptionist',
  NURSE: 'nurse',
  ACCOUNTANT: 'accountant',
  PATIENT: 'patient',
});

export const ROLE_OPTIONS = Object.freeze([
  { value: ROLES.SUPER_ADMIN, label: 'সুপার অ্যাডমিন' },
  { value: ROLES.DOCTOR, label: 'ডাক্তার' },
  { value: ROLES.NURSE, label: 'নার্স' },
  { value: ROLES.RECEPTIONIST, label: 'রিসেপশনিস্ট' },
  { value: ROLES.ACCOUNTANT, label: 'হিসাবরক্ষক' },
  { value: ROLES.PATIENT, label: 'রোগী' },
]);

export const ROLE_ASSIGNMENT_OPTIONS = Object.freeze(
  ROLE_OPTIONS.filter((option) => option.value !== ROLES.SUPER_ADMIN)
);

export const ROLE_META = Object.freeze({
  [ROLES.SUPER_ADMIN]: {
    label: 'সুপার অ্যাডমিন',
    homePath: '/app/admin',
    probePath: '/protected/admin',
    description: 'হাসপাতালের প্রশাসন, কর্মী ব্যবস্থাপনা, সেবা তালিকা এবং নিরাপত্তা তদারকি।',
  },
  [ROLES.DOCTOR]: {
    label: 'ডাক্তার',
    homePath: '/app/doctor',
    probePath: '/protected/clinical',
    description: 'চিকিৎসা পরামর্শ, চিকিৎসা নথি, প্রেসক্রিপশন এবং পরীক্ষা ব্যবস্থাপনা।',
  },
  [ROLES.RECEPTIONIST]: {
    label: 'রিসেপশনিস্ট',
    homePath: '/app/receptionist',
    probePath: '/protected/front-desk',
    description: 'রোগী গ্রহণ, অ্যাপয়েন্টমেন্ট, চেক-ইন এবং ফ্রন্ট-ডেস্ক বিলিং।',
  },
  [ROLES.NURSE]: {
    label: 'নার্স',
    homePath: '/app/nurse',
    probePath: '/protected/clinical',
    description: 'ট্রায়াজ, রক্তচাপ ও ভাইটাল, ল্যাব নমুনা এবং ওয়ার্ড সেবা।',
  },
  [ROLES.ACCOUNTANT]: {
    label: 'হিসাবরক্ষক',
    homePath: '/app/accountant',
    probePath: '/protected/finance',
    description: 'ইনভয়েস মিলকরণ, পেমেন্ট, ডিসচার্জ বিল এবং আর্থিক রিপোর্ট।',
  },
  [ROLES.PATIENT]: {
    label: 'রোগী',
    homePath: '/app/patient',
    probePath: '/protected/patient',
    description: 'নিজস্ব অ্যাপয়েন্টমেন্ট, প্রেসক্রিপশন, ল্যাব রিপোর্ট এবং বিলিং।',
  },
});

export function getRoleHomePath(role) {
  return ROLE_META[role]?.homePath || '/login';
}

export function getSidebarItemsForRole(role) {
  const home = getRoleHomePath(role);

  if (role === ROLES.SUPER_ADMIN) {
    return [
      { label: 'ড্যাশবোর্ড', to: '/app/admin', implemented: true, exact: true },
      { label: 'কর্মী ও ভূমিকা', to: '/app/admin/users', implemented: true, exact: false },
      { label: 'রোগী ব্যবস্থাপনা', to: '/app/patients', implemented: true, exact: false },
      { label: 'বিভাগসমূহ', to: '/app/admin/departments', implemented: true, exact: false },
      { label: 'ডাক্তারগণ', to: '/app/admin/doctors', implemented: true, exact: false },
      { label: 'অ্যাপয়েন্টমেন্ট', to: '/app/appointments', implemented: true, exact: false },
      { label: 'সেবা তালিকা', to: '/app/services', implemented: true, exact: false },
      { label: 'ফার্মেসি তালিকা', to: '/app/pharmacy/catalog', implemented: true, exact: false },
      { label: 'ওয়ার্ড ও বেড', to: '/app/wards', implemented: true, exact: false },
      { label: 'হাসপাতাল সেটিংস', to: '/app/settings', implemented: true, exact: false },
      { label: 'রিপোর্ট ও বিশ্লেষণ', to: '/app/reports', implemented: true, exact: false },
      { label: 'নিরাপত্তা লগ', to: '/app/audit-logs', implemented: true, exact: false },
      { label: 'সহায়তা কেন্দ্র', to: '/app/help', implemented: true, exact: false },
      { label: 'প্রোফাইল ও নিরাপত্তা', to: '/app/profile', implemented: true, exact: true },
    ];
  }

  const roleSections = {
    [ROLES.DOCTOR]: [
      { label: 'ড্যাশবোর্ড', to: home, implemented: true, exact: true },
      { label: 'রোগী ব্যবস্থাপনা', to: '/app/patients', implemented: true, exact: false },
      { label: 'আমার অ্যাপয়েন্টমেন্ট', to: '/app/appointments', implemented: true, exact: false },
      { label: 'চিকিৎসা নথি', to: '/app/emr', implemented: true, exact: false },
      { label: 'প্রেসক্রিপশন', to: '/app/prescriptions', implemented: true, exact: false },
      { label: 'ল্যাব অর্ডার', to: '/app/labs', implemented: true, exact: false },
      { label: 'ওষুধ তালিকা', to: '/app/pharmacy/catalog', implemented: true, exact: false },
      { label: 'ওষুধ বিতরণ', to: '/app/pharmacy/dispense', implemented: true, exact: false },
      { label: 'ভর্তি রোগী', to: '/app/admissions', implemented: true, exact: false },
      { label: 'আমার রিপোর্ট', to: '/app/reports', implemented: true, exact: false },
    ],
    [ROLES.RECEPTIONIST]: [
      { label: 'রিসেপশন ড্যাশবোর্ড', to: home, implemented: true, exact: true },
      { label: 'রোগী ব্যবস্থাপনা', to: '/app/patients', implemented: true, exact: false },
      { label: 'অ্যাপয়েন্টমেন্ট', to: '/app/appointments', implemented: true, exact: false },
      { label: 'ওয়ার্ড ভর্তি', to: '/app/admissions', implemented: true, exact: false },
      { label: 'বিলিং', to: '/app/billing', implemented: true, exact: false },
      { label: 'অ্যাপয়েন্টমেন্ট রিপোর্ট', to: '/app/reports', implemented: true, exact: false },
    ],
    [ROLES.NURSE]: [
      { label: 'নার্সিং ড্যাশবোর্ড', to: home, implemented: true, exact: true },
      { label: 'রোগী ব্যবস্থাপনা', to: '/app/patients', implemented: true, exact: false },
      { label: 'ট্রায়াজ কিউ', to: '/app/appointments', implemented: true, exact: false },
      { label: 'ল্যাব নমুনা', to: '/app/labs', implemented: true, exact: false },
      { label: 'ওষুধ তালিকা', to: '/app/pharmacy/catalog', implemented: true, exact: false },
      { label: 'ওষুধ বিতরণ', to: '/app/pharmacy/dispense', implemented: true, exact: false },
      { label: 'ভর্তি ওয়ার্ড', to: '/app/admissions', implemented: true, exact: false },
      { label: 'বেড বোর্ড', to: '/app/wards', implemented: true, exact: false },
    ],
    [ROLES.ACCOUNTANT]: [
      { label: 'হিসাব ড্যাশবোর্ড', to: home, implemented: true, exact: true },
      { label: 'রোগী তালিকা', to: '/app/patients', implemented: true, exact: false },
      { label: 'ওষুধের মূল্য', to: '/app/pharmacy/catalog', implemented: true, exact: false },
      { label: 'ইনভয়েস ও বিল', to: '/app/billing', implemented: true, exact: false },
      { label: 'ডিসচার্জ যাচাই', to: '/app/admissions', implemented: true, exact: false },
      { label: 'বিলিং সেটিংস', to: '/app/settings', implemented: true, exact: false },
      { label: 'পেমেন্ট হিসাব', to: home, implemented: false, exact: true },
      { label: 'আর্থিক রিপোর্ট', to: '/app/reports', implemented: true, exact: false },
      { label: 'বিলিং নিরীক্ষা', to: '/app/audit-logs', implemented: true, exact: false },
    ],
    [ROLES.PATIENT]: [
      { label: 'আমার ড্যাশবোর্ড', to: home, implemented: true, exact: true },
      { label: 'আমার স্বাস্থ্য নথি', to: '/app/patient/record', implemented: true, exact: true },
      { label: 'আমার অ্যাপয়েন্টমেন্ট', to: '/app/patient/appointments', implemented: true, exact: false },
      { label: 'প্রেসক্রিপশন', to: '/app/patient/record#prescriptions', implemented: true, exact: false },
      { label: 'ল্যাব রিপোর্ট', to: '/app/patient/record#labs', implemented: true, exact: false },
      { label: 'আমার ভর্তি তথ্য', to: '/app/admissions', implemented: true, exact: false },
      { label: 'আমার বিল ও পেমেন্ট', to: '/app/billing', implemented: true, exact: false },
    ],
  };

  const items = [...(roleSections[role] || [{ label: 'ড্যাশবোর্ড', to: home, implemented: true, exact: true }])];

  items.push({ label: 'সহায়তা কেন্দ্র', to: '/app/help', implemented: true, exact: false });
  items.push({ label: 'প্রোফাইল ও নিরাপত্তা', to: '/app/profile', implemented: true, exact: true });
  return items;
}
