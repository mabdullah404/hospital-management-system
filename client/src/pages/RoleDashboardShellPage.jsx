import { useState } from 'react';
import { ArrowRight, BookOpen, CalendarDays, ClipboardList, CreditCard, FlaskConical, Pill, Stethoscope, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { ROLES, ROLE_META } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const DASHBOARD_CONTENT = {
  [ROLES.SUPER_ADMIN]: {
    intro: 'কর্মী, বিভাগ, ডাক্তার এবং হাসপাতালের প্রশাসনিক কার্যক্রম পরিচালনা করুন।',
    modules: [
      { title: 'কর্মী ও ভূমিকা', description: 'কর্মীদের অ্যাকাউন্ট, ভূমিকা ও সক্রিয় অবস্থা পরিচালনা করুন।', to: '/app/admin/users', icon: UsersRound, action: 'কর্মী তালিকা খুলুন' },
      { title: 'ডাক্তার ও বিভাগ', description: 'ডাক্তারের প্রোফাইল, বিভাগ এবং কাজের সময়সূচি সাজান।', to: '/app/admin/doctors', icon: Stethoscope, action: 'ডাক্তার পরিচালনা করুন' },
      { title: 'রোগী ও অ্যাপয়েন্টমেন্ট', description: 'রোগীর তথ্য এবং হাসপাতালের অ্যাপয়েন্টমেন্ট দেখুন।', to: '/app/appointments', icon: CalendarDays, action: 'অ্যাপয়েন্টমেন্ট দেখুন' },
    ],
  },
  [ROLES.DOCTOR]: {
    intro: 'রোগীর পরামর্শ, চিকিৎসা নথি, প্রেসক্রিপশন ও পরীক্ষার কাজ এক জায়গা থেকে করুন।',
    modules: [
      { title: 'আজকের অ্যাপয়েন্টমেন্ট', description: 'রোগীর সাক্ষাৎ, পরামর্শের অবস্থা ও চিকিৎসার ধারাবাহিকতা দেখুন।', to: '/app/appointments', icon: CalendarDays, action: 'অ্যাপয়েন্টমেন্ট খুলুন' },
      { title: 'চিকিৎসা নথি', description: 'রোগীর নথি পর্যালোচনা করে পরামর্শ ও চিকিৎসা লিখুন।', to: '/app/emr', icon: ClipboardList, action: 'চিকিৎসা নথি খুলুন' },
      { title: 'প্রেসক্রিপশন', description: 'রোগীর জন্য ওষুধের নির্দেশনা লিখুন ও চূড়ান্ত করুন।', to: '/app/prescriptions', icon: Pill, action: 'প্রেসক্রিপশন খুলুন' },
    ],
  },
  [ROLES.RECEPTIONIST]: {
    intro: 'রোগী নিবন্ধন, অ্যাপয়েন্টমেন্ট এবং আগত রোগীদের সহায়তা করুন।',
    modules: [
      { title: 'রোগী ব্যবস্থাপনা', description: 'রোগীর প্রোফাইল খুঁজুন, নতুন রোগী নথিভুক্ত করুন এবং তথ্য হালনাগাদ করুন।', to: '/app/patients', icon: UsersRound, action: 'রোগী তালিকা খুলুন' },
      { title: 'অ্যাপয়েন্টমেন্ট', description: 'রোগীর সাক্ষাতের সময়সূচি এবং আগমনের অবস্থা পরিচালনা করুন।', to: '/app/appointments', icon: CalendarDays, action: 'সময়সূচি খুলুন' },
      { title: 'ভর্তি ও বিল', description: 'ভর্তি সংক্রান্ত তথ্য এবং রোগীর বিল দেখুন।', to: '/app/admissions', icon: CreditCard, action: 'ভর্তি তথ্য খুলুন' },
    ],
  },
  [ROLES.NURSE]: {
    intro: 'রোগীর প্রাথমিক পরীক্ষা, vital signs, নমুনা এবং ওয়ার্ডের কাজ সামলান।',
    modules: [
      { title: 'রোগী ও ট্রায়াজ', description: 'অপেক্ষমাণ রোগীদের অগ্রাধিকার ও প্রাথমিক স্বাস্থ্যতথ্য নথিভুক্ত করুন।', to: '/app/appointments', icon: UsersRound, action: 'ট্রায়াজ তালিকা খুলুন' },
      { title: 'ল্যাব নমুনা', description: 'নমুনা সংগ্রহ এবং পরীক্ষার অগ্রগতি দেখুন।', to: '/app/labs', icon: FlaskConical, action: 'ল্যাব কাজ খুলুন' },
      { title: 'ওয়ার্ড ও বেড', description: 'ভর্তি রোগী এবং বেডের বর্তমান অবস্থা দেখুন।', to: '/app/wards', icon: ClipboardList, action: 'ওয়ার্ড বোর্ড খুলুন' },
    ],
  },
  [ROLES.ACCOUNTANT]: {
    intro: 'ইনভয়েস, পেমেন্ট এবং আর্থিক প্রতিবেদন যাচাই ও হালনাগাদ করুন।',
    modules: [
      { title: 'ইনভয়েস ও পেমেন্ট', description: 'রোগীর বিল, পাওনা এবং পেমেন্টের অবস্থা পরিচালনা করুন।', to: '/app/billing', icon: CreditCard, action: 'বিলিং খুলুন' },
      { title: 'আর্থিক প্রতিবেদন', description: 'অনুমোদিত আর্থিক প্রতিবেদন ও হিসাবের সারাংশ দেখুন।', to: '/app/reports', icon: ClipboardList, action: 'প্রতিবেদন খুলুন' },
      { title: 'হাসপাতালের সেবা', description: 'বিলিংয়ে ব্যবহৃত সেবার তালিকা ও মূল্য দেখুন।', to: '/app/services', icon: BookOpen, action: 'সেবা তালিকা খুলুন' },
    ],
  },
  [ROLES.PATIENT]: {
    intro: 'ডাক্তার খুঁজুন, সুবিধাজনক সময় বেছে অ্যাপয়েন্টমেন্ট নিন এবং নিজের স্বাস্থ্যতথ্য দেখুন।',
    modules: [
      { title: 'ডাক্তার খুঁজুন', description: 'বিভাগ ও বিশেষজ্ঞতা অনুযায়ী ডাক্তার এবং তাঁদের সময়সূচি দেখুন।', to: '/doctors', icon: Stethoscope, action: 'ডাক্তার দেখুন' },
      { title: 'অ্যাপয়েন্টমেন্ট নিন', description: 'উপলভ্য তারিখ ও সময়ের মধ্য থেকে সাক্ষাতের সময় নিশ্চিত করুন।', to: '/app/patient/appointments', icon: CalendarDays, action: 'অ্যাপয়েন্টমেন্ট নিন' },
      { title: 'আমার স্বাস্থ্য নথি', description: 'নিজের চিকিৎসা সারাংশ, প্রেসক্রিপশন ও পরীক্ষার ফলাফল দেখুন।', to: '/app/patient/record', icon: ClipboardList, action: 'স্বাস্থ্য নথি খুলুন' },
    ],
  },
};

export function RoleDashboardShellPage() {
  const { user } = useAuth();
  const roleMeta = ROLE_META[user?.role];
  const content = DASHBOARD_CONTENT[user?.role] || {
    intro: 'আপনার কাজের স্থান এবং সহায়তার নির্দেশনা দেখুন।',
    modules: [],
  };
  const welcomeKey = `medicare-onboarding-complete:${user?.id}`;
  const [showWelcome, setShowWelcome] = useState(() => localStorage.getItem(welcomeKey) !== 'true');

  function dismissWelcome() {
    localStorage.setItem(welcomeKey, 'true');
    setShowWelcome(false);
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <header className="rounded-2xl bg-gradient-to-r from-emerald-950 to-emerald-800 p-6 text-white shadow-sm sm:p-8">
          <p className="text-sm font-medium text-emerald-200">{roleMeta?.label || 'কর্মক্ষেত্র'}</p>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            স্বাগতম, {user?.fullName || 'ব্যবহারকারী'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50">{content.intro}</p>
          <Link
            to={user?.role === ROLES.PATIENT ? '/doctors' : '/app/help'}
            className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-50"
          >
            {user?.role === ROLES.PATIENT ? 'ডাক্তার খুঁজুন' : 'ব্যবহার নির্দেশিকা দেখুন'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </header>

        {showWelcome && (
          <Card className="border-emerald-200 bg-emerald-50/70">
            <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
              <div>
                <p className="font-semibold text-emerald-950">আপনার নতুন কর্মক্ষেত্রে স্বাগতম</p>
                <p className="mt-1 text-sm text-emerald-900">
                  এই পাতার কাজের কার্ডগুলো থেকে শুরু করুন, অথবা ধাপে ধাপে নির্দেশিকা দেখুন।
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/app/help" className="inline-flex min-h-10 items-center rounded-lg border border-emerald-300 px-3 text-sm font-medium text-emerald-900 hover:bg-white">
                  নির্দেশিকা
                </Link>
                <Button type="button" variant="ghost" onClick={dismissWelcome}>
                  বুঝেছি
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <section>
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-slate-900">আপনার কাজের মডিউল</h2>
            <p className="mt-1 text-sm text-slate-600">প্রতিটি কার্ডে কী করা যায় এবং কোথা থেকে শুরু করবেন তা দেখুন।</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {content.modules.map((module) => {
              const Icon = module.icon;
              return (
                <Card key={module.title} className="border-emerald-100 transition hover:-translate-y-0.5 hover:shadow-md">
                  <CardHeader>
                    <div className="mb-1 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                      <Icon className="h-5 w-5" />
                    </div>
                    <CardTitle>{module.title}</CardTitle>
                    <CardDescription className="leading-6">{module.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Link to={module.to} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-emerald-800 hover:text-emerald-950">
                      {module.action}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
