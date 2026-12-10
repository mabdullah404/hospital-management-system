import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CircleHelp } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const GUIDES = {
  [ROLES.SUPER_ADMIN]: {
    title: 'প্রশাসনিক কাজের নির্দেশিকা',
    description: 'কর্মী, ডাক্তার, বিভাগ এবং হাসপাতালের প্রশাসনিক সেটিংস পরিচালনা করুন।',
    steps: [
      ['কর্মী অ্যাকাউন্ট', 'কর্মী ও ভূমিকা পাতায় যান, নাম-ইমেইল দিন এবং উপযুক্ত ভূমিকা নির্ধারণ করুন। প্রাথমিক Super Admin অ্যাকাউন্টটি আলাদা provisioning প্রক্রিয়ায় তৈরি হয়।', '/app/admin/users', 'কর্মী পরিচালনা'],
      ['ডাক্তার ও বিভাগ', 'বিভাগ যোগ বা হালনাগাদ করুন, এরপর ডাক্তার প্রোফাইলে যোগ্যতা, বিভাগ ও সাপ্তাহিক সময়সূচি সংরক্ষণ করুন।', '/app/admin/doctors', 'ডাক্তার পরিচালনা'],
      ['পর্যালোচনা', 'রিপোর্ট ও নিরাপত্তা লগ থেকে অনুমোদিত কার্যক্রম পর্যবেক্ষণ করুন।', '/app/reports', 'রিপোর্ট দেখুন'],
    ],
  },
  [ROLES.DOCTOR]: {
    title: 'ডাক্তারের কাজের নির্দেশিকা',
    description: 'রোগী দেখা থেকে শুরু করে চিকিৎসা নথি ও প্রেসক্রিপশন সম্পন্ন করুন।',
    steps: [
      ['অ্যাপয়েন্টমেন্ট', 'অপেক্ষমাণ তালিকা দেখুন, রোগীর আগমন ও পরামর্শের অবস্থা অনুযায়ী কাজ এগিয়ে নিন।', '/app/appointments', 'অ্যাপয়েন্টমেন্ট খুলুন'],
      ['চিকিৎসা নথি', 'রোগী নির্বাচন করে সাক্ষাতের নোট লিখুন, প্রয়োজনীয় পর্যবেক্ষণ যোগ করুন এবং নথি সম্পন্ন করুন।', '/app/emr', 'চিকিৎসা নথি খুলুন'],
      ['প্রেসক্রিপশন', 'রোগী ও সাক্ষাৎ নির্বাচন করে ওষুধের নির্দেশনা লিখুন এবং যাচাই করে চূড়ান্ত করুন।', '/app/prescriptions', 'প্রেসক্রিপশন খুলুন'],
    ],
  },
  [ROLES.RECEPTIONIST]: {
    title: 'রিসেপশনের কাজের নির্দেশিকা',
    description: 'রোগীর তথ্য ঠিক রাখুন এবং অ্যাপয়েন্টমেন্ট ও আগমনের কাজ সহজে পরিচালনা করুন।',
    steps: [
      ['রোগী খুঁজুন বা নিবন্ধন করুন', 'রোগীর নাম, ফোন বা পরিচিতি নম্বর দিয়ে খুঁজুন। নতুন হলে রোগীর তথ্য যোগ করে সংরক্ষণ করুন।', '/app/patients', 'রোগী ব্যবস্থাপনা'],
      ['অ্যাপয়েন্টমেন্ট', 'ডাক্তারের সময়সূচি দেখে রোগীর সাক্ষাৎ নির্ধারণ করুন এবং আগমনের সময় অবস্থা হালনাগাদ করুন।', '/app/appointments', 'অ্যাপয়েন্টমেন্ট খুলুন'],
      ['ভর্তি ও বিল', 'ভর্তির অবস্থা যাচাই করুন এবং প্রযোজ্য বিলিং নথি দেখুন।', '/app/admissions', 'ভর্তি তথ্য খুলুন'],
    ],
  },
  [ROLES.NURSE]: {
    title: 'নার্সিং কাজের নির্দেশিকা',
    description: 'রোগীর প্রাথমিক পরীক্ষা, নমুনা এবং ওয়ার্ডের কাজ ধারাবাহিকভাবে নথিভুক্ত করুন।',
    steps: [
      ['রোগী ও প্রাথমিক পরীক্ষা', 'অপেক্ষমাণ রোগী নির্বাচন করে প্রাথমিক তথ্য ও vital signs সংরক্ষণ করুন।', '/app/appointments', 'রোগী তালিকা খুলুন'],
      ['ল্যাব নমুনা', 'নমুনা সংগ্রহের কাজ দেখুন এবং প্রতিটি পরীক্ষার অবস্থা সঠিকভাবে হালনাগাদ করুন।', '/app/labs', 'ল্যাব কাজ খুলুন'],
      ['ওয়ার্ড', 'ভর্তি রোগী এবং বেডের অবস্থা দেখুন; পরিবর্তন হলে সংশ্লিষ্ট নথিতে হালনাগাদ করুন।', '/app/wards', 'ওয়ার্ড বোর্ড খুলুন'],
    ],
  },
  [ROLES.ACCOUNTANT]: {
    title: 'হিসাব বিভাগের নির্দেশিকা',
    description: 'রোগীর ইনভয়েস, পেমেন্ট এবং নির্ধারিত আর্থিক প্রতিবেদন সামলান।',
    steps: [
      ['ইনভয়েস যাচাই', 'রোগী বা ইনভয়েস নম্বর দিয়ে নথি খুঁজুন, চার্জ মিলিয়ে বিল সংরক্ষণ করুন।', '/app/billing', 'বিলিং খুলুন'],
      ['পেমেন্ট নথিভুক্তি', 'প্রাপ্তির পরিমাণ, পদ্ধতি ও রেফারেন্স যাচাই করে পেমেন্ট সংরক্ষণ করুন।', '/app/billing', 'পেমেন্ট দেখুন'],
      ['প্রতিবেদন', 'নির্বাচিত সময়সীমা ও অনুমোদিত ফিল্টার ব্যবহার করে প্রতিবেদন তৈরি করুন।', '/app/reports', 'প্রতিবেদন খুলুন'],
    ],
  },
  [ROLES.PATIENT]: {
    title: 'রোগী পোর্টাল ব্যবহারের নির্দেশিকা',
    description: 'ডাক্তার খুঁজে সময় বেছে অ্যাপয়েন্টমেন্ট নিন এবং নিজের স্বাস্থ্যতথ্য দেখুন।',
    steps: [
      ['ডাক্তার খুঁজুন', 'বিভাগ বা বিশেষজ্ঞতা বেছে ডাক্তার, যোগ্যতা এবং সাপ্তাহিক সময়সূচি দেখুন।', '/doctors', 'ডাক্তার খুঁজুন'],
      ['সময় বেছে বুক করুন', 'অ্যাপয়েন্টমেন্ট পাতায় ডাক্তার ও তারিখ নির্বাচন করুন। শুধু উপলভ্য সময় থেকেই একটি স্লট বেছে নিয়ে তথ্য যাচাই করে নিশ্চিত করুন।', '/app/patient/appointments', 'অ্যাপয়েন্টমেন্ট নিন'],
      ['বুকিং পরিচালনা', 'আপনার অ্যাপয়েন্টমেন্টের অবস্থা দেখুন। ভবিষ্যতের নির্ধারিত সাক্ষাৎ বাতিল বা পুনর্নির্ধারণের জন্য পাতায় থাকা নিয়ম অনুসরণ করুন।', '/app/patient/appointments', 'আমার অ্যাপয়েন্টমেন্ট'],
      ['স্বাস্থ্য নথি', 'চিকিৎসা সারাংশ, প্রেসক্রিপশন ও পরীক্ষার ফলাফল নিজের নথিতে দেখুন।', '/app/patient/record', 'স্বাস্থ্য নথি খুলুন'],
    ],
  },
};

export function HelpPage() {
  const { user } = useAuth();
  const guide = GUIDES[user?.role] || {
    title: 'ব্যবহার নির্দেশিকা',
    description: 'আপনার ভূমিকার উপযোগী কাজের জন্য ড্যাশবোর্ডের নির্দেশনা অনুসরণ করুন।',
    steps: [],
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <header className="rounded-2xl bg-emerald-950 p-6 text-white sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-300 text-emerald-950">
              <BookOpen className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm text-emerald-200">সহায়তা কেন্দ্র</p>
              <h1 className="mt-1 text-2xl font-bold">{guide.title}</h1>
            </div>
          </div>
          <p className="mt-4 max-w-3xl leading-7 text-emerald-50">{guide.description}</p>
        </header>

        <section>
          <div className="mb-4 flex items-center gap-2">
            <CircleHelp className="h-5 w-5 text-emerald-700" />
            <h2 className="text-lg font-semibold text-slate-900">কাজ শুরু করার ধাপ</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {guide.steps.map(([title, description, to, action], index) => (
              <Card key={title} className="border-emerald-100">
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-900">
                      {index + 1}
                    </span>
                    <div>
                      <CardTitle>{title}</CardTitle>
                      <CardDescription className="mt-2 leading-6">{description}</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <Link to={to} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-emerald-800 hover:text-emerald-950">
                    {action}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <Card className="border-amber-200 bg-amber-50/70">
          <CardContent className="p-5 text-sm leading-6 text-amber-950">
            কোনো পাতা খুলতে না পারলে বা আপনার ভূমিকার বাইরে কোনো কাজের প্রয়োজন হলে হাসপাতালের প্রশাসকের সঙ্গে যোগাযোগ করুন। জরুরি চিকিৎসার জন্য এই পোর্টাল ব্যবহার না করে সরাসরি জরুরি সেবা নিন।
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
