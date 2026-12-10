import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const translations = {
  en: {
    brand: 'MediCare HMS',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    register: 'Patient Registration',
    createPatient: 'Create Patient Account',
    staffSignIn: 'Staff & Patient Sign In',
    browseDoctors: 'Browse Doctors',
    dashboard: 'Dashboard',
    profile: 'My Profile',
    openWorkspace: 'Open Workspace',
    activeSession: 'Secure cookie session active',
    planned: 'Planned',
    closeNavigation: 'Close navigation',
    openNavigation: 'Open navigation',
    loginTitle: 'Sign in to MediCare HMS',
    loginDescription: 'Enter your staff or patient credentials to start a secure session.',
    email: 'Email address',
    password: 'Password',
    signingIn: 'Signing in...',
    newPatient: 'New patient?',
    registerDescription: 'Create your patient portal account.',
    registerTitle: 'Patient Portal Registration',
    registerInfo: 'Creates a Patient role account protected by HTTP-only JWT cookies.',
    fullName: 'Full Name',
    phone: 'Phone Number (Optional)',
    passwordRule: 'Password (min 8 chars, letters & numbers)',
    creating: 'Creating Account...',
    registerAccount: 'Register Patient Account',
    alreadyRegistered: 'Already registered?',
    landingBadge: 'Healthcare Management • Secure Digital Care',
    landingTitle: 'Smart, Secure Hospital Operations & Patient Care',
    landingDescription: 'Unified appointments, clinical records, billing and hospital operations—designed for Bangladesh and accessible in Bangla or English.',
    landingSecurityTitle: 'Secure Access',
    landingSecurity: 'HTTP-only JWT sessions and verified role-based permissions protect every workflow.',
    landingRoleTitle: 'Built for Every Role',
    landingRole: 'Dedicated workspaces for administrators, doctors, nurses, receptionists, accountants and patients.',
    landingModularTitle: 'Connected Hospital Operations',
    landingModular: 'A modular platform for patient care, appointments, pharmacy, labs, admissions and finance.',
    roleSuperAdmin: 'Super Admin',
    roleDoctor: 'Doctor',
    roleReceptionist: 'Receptionist',
    roleNurse: 'Nurse',
    roleAccountant: 'Accountant',
    rolePatient: 'Patient',
  },
  bn: {
    brand: 'মেডিকেয়ার HMS',
    signIn: 'সাইন ইন',
    signOut: 'সাইন আউট',
    register: 'রোগী নিবন্ধন',
    createPatient: 'রোগী অ্যাকাউন্ট তৈরি করুন',
    staffSignIn: 'কর্মকর্তা ও রোগী সাইন ইন',
    browseDoctors: 'ডাক্তার দেখুন',
    dashboard: 'ড্যাশবোর্ড',
    profile: 'আমার প্রোফাইল',
    openWorkspace: 'ওয়ার্কস্পেস খুলুন',
    activeSession: 'নিরাপদ কুকি সেশন সক্রিয়',
    planned: 'পরিকল্পিত',
    closeNavigation: 'মেনু বন্ধ করুন',
    openNavigation: 'মেনু খুলুন',
    loginTitle: 'মেডিকেয়ারে সাইন ইন করুন',
    loginDescription: 'নিরাপদ সেশনে প্রবেশ করতে কর্মচারী বা রোগীর তথ্য দিন।',
    email: 'ইমেইল ঠিকানা',
    password: 'পাসওয়ার্ড',
    signingIn: 'সাইন ইন হচ্ছে...',
    newPatient: 'নতুন রোগী?',
    registerDescription: 'আপনার রোগী পোর্টাল অ্যাকাউন্ট তৈরি করুন।',
    registerTitle: 'রোগী পোর্টাল নিবন্ধন',
    registerInfo: 'HTTP-only JWT কুকি দ্বারা সুরক্ষিত রোগী অ্যাকাউন্ট তৈরি করা হবে।',
    fullName: 'পূর্ণ নাম',
    phone: 'ফোন নম্বর (ঐচ্ছিক)',
    passwordRule: 'পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর, ইংরেজি ও সংখ্যা)',
    creating: 'অ্যাকাউন্ট তৈরি হচ্ছে...',
    registerAccount: 'রোগী অ্যাকাউন্ট নিবন্ধন',
    alreadyRegistered: 'আগেই নিবন্ধিত?',
    landingBadge: 'হাসপাতাল ব্যবস্থাপনা • নিরাপদ ডিজিটাল সেবা',
    landingTitle: 'প্রতিটি ব্যবহারকারীর জন্য স্মার্ট ও নিরাপদ হাসপাতাল সেবা',
    landingDescription: 'বাংলা বা ইংরেজিতে অ্যাপয়েন্টমেন্ট, রোগী তথ্য, চিকিৎসা নথি, বিলিং এবং হাসপাতাল পরিচালনার সমন্বিত ব্যবস্থাপনা।',
    landingSecurityTitle: 'নিরাপদ প্রবেশ',
    landingSecurity: 'HTTP-only JWT সেশন এবং ভূমিকাভিত্তিক অনুমোদন প্রতিটি কার্যক্রম সুরক্ষিত রাখে।',
    landingRoleTitle: 'সব ধরনের ব্যবহারকারীর জন্য',
    landingRole: 'প্রশাসক, ডাক্তার, নার্স, রিসেপশনিস্ট, হিসাবরক্ষক ও রোগীদের জন্য পৃথক ওয়ার্কস্পেস।',
    landingModularTitle: 'সংযুক্ত হাসপাতাল পরিচালনা',
    landingModular: 'রোগীসেবা, অ্যাপয়েন্টমেন্ট, ফার্মেসি, ল্যাব, ভর্তি ও হিসাব ব্যবস্থার জন্য মডুলার প্ল্যাটফর্ম।',
    roleSuperAdmin: 'সুপার অ্যাডমিন',
    roleDoctor: 'ডাক্তার',
    roleReceptionist: 'রিসেপশনিস্ট',
    roleNurse: 'নার্স',
    roleAccountant: 'হিসাবরক্ষক',
    rolePatient: 'রোগী',
  },
};

const fallbackLanguage = 'en';
const fallbackContext = {
  language: fallbackLanguage,
  setLanguage: () => {},
  t: (key) => translations[fallbackLanguage]?.[key] ?? key,
};

const LanguageContext = createContext(fallbackContext);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() =>
    'bn'
  );

  useEffect(() => {
    localStorage.setItem('medicare-language', language);
    document.documentElement.lang = language === 'bn' ? 'bn' : 'en';
  }, [language]);

  const value = useMemo(() => ({
    language,
    setLanguage,
    t: (key) => translations[language]?.[key] ?? translations.en[key] ?? key,
  }), [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  return useContext(LanguageContext);
}
