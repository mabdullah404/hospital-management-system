import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BedDouble,
  CalendarCheck,
  ChevronDown,
  Clock,
  FileCheck2,
  FlaskConical,
  HeartHandshake,
  Mail,
  MapPin,
  Phone,
  PhoneCall,
  Pill,
  Receipt,
  Search,
  ShieldCheck,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { doctorApi } from '@/services/doctorApi';
import { settingsApi } from '@/services/settingsApi';
import { getRoleHomePath } from '@/utils/roles';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const DAY_LABELS = {
  sun: 'রবি',
  mon: 'সোম',
  tue: 'মঙ্গল',
  wed: 'বুধ',
  thu: 'বৃহঃ',
  fri: 'শুক্র',
  sat: 'শনি',
};

const HOSPITAL_SERVICES = [
  {
    icon: Stethoscope,
    title: 'বহির্বিভাগ ও বিশেষজ্ঞ পরামর্শ',
    description: 'বিশেষজ্ঞ চিকিৎসকদের চেম্বার সময়সূচি দেখে সহজেই অনলাইনে অ্যাপয়েন্টমেন্ট বুক করুন।',
  },
  {
    icon: FileCheck2,
    title: 'ডিজিটাল ইএমআর ও প্রেসক্রিপশন',
    description: 'রোগীর সম্পূর্ণ চিকিৎসা ইতিহাস, নোট এবং নিরাপদ ডিজিটাল প্রেসক্রিপশন সংরক্ষণ।',
  },
  {
    icon: FlaskConical,
    title: 'আধুনিক ল্যাব ও ডায়াগনস্টিক',
    description: 'দ্রুত পরীক্ষা-নিরীক্ষা ও অনলাইনে যাচাইকৃত ল্যাব রিপোর্ট দেখার সুবিধা।',
  },
  {
    icon: Pill,
    title: 'সমন্বিত ফার্মেসি সেবা',
    description: 'প্রেসক্রিপশন অনুযায়ী সঠিক ওষুধ সরবরাহ এবং স্টক ব্যবস্থাপনা।',
  },
  {
    icon: BedDouble,
    title: 'ওয়ার্ড ও ভর্তি ব্যবস্থাপনা',
    description: 'রোগী ভর্তি, শয্যা বরাদ্দ, নার্সিং পর্যবেক্ষণ এবং নিরাপদ ছুটি প্রক্রিয়া।',
  },
  {
    icon: Receipt,
    title: 'স্বচ্ছ বিলিং ও পেমেন্ট',
    description: 'বিস্তারিত ইনভয়েস, পেমেন্ট হিস্ট্রি এবং নিরাপদ অনলাইন পেমেন্ট সুবিধা।',
  },
];

const APPOINTMENT_STEPS = [
  {
    step: '০১',
    title: 'ডাক্তার ও বিভাগ খুঁজুন',
    description: 'আপনার প্রয়োজন অনুযায়ী বিভাগ বা বিশেষজ্ঞ ডাক্তারের প্রোফাইল ও সময়সূচি দেখুন।',
  },
  {
    step: '০২',
    title: 'রোগী নিবন্ধন বা লগইন',
    description: 'এক মিনিটে রোগী হিসেবে নিবন্ধন করুন অথবা আপনার অ্যাকাউন্টে লগইন করুন।',
  },
  {
    step: '০৩',
    title: 'সুবিধাজনক সময় নির্বাচন',
    description: 'উপলব্ধ স্লট থেকে পছন্দের তারিখ ও সময় বেছে নিয়ে বুকিং নিশ্চিত করুন।',
  },
  {
    step: '০৪',
    title: 'চিকিৎসা ও ডিজিটাল নথি',
    description: 'পরামর্শ শেষে প্রেসক্রিপশন, ল্যাব রিপোর্ট এবং বিল পোর্টালেই পেয়ে যান।',
  },
];

const FAQ_ITEMS = [
  {
    q: 'অনলাইনে কীভাবে ডাক্তারের অ্যাপয়েন্টমেন্ট বুক করব?',
    a: 'হোমপেজ বা ডাক্তার ডিরেক্টরি থেকে পছন্দের ডাক্তার নির্বাচন করে নিবন্ধন/লগইন করুন এবং রোগী ড্যাশবোর্ড থেকে উপলব্ধ স্লটে বুকিং সম্পন্ন করুন।',
  },
  {
    q: 'আমার প্রেসক্রিপশন ও ল্যাব রিপোর্ট কি অনলাইনে দেখা যাবে?',
    a: 'হ্যাঁ, রোগী হিসেবে লগইন করার পর আপনার ড্যাশবোর্ডের স্বাস্থ্য নথি অংশে আপনার সব চূড়ান্ত প্রেসক্রিপশন ও প্রকাশিত ল্যাব রিপোর্ট দেখতে পারবেন।',
  },
  {
    q: 'হাসপাতালের জরুরি সেবা কখন খোলা থাকে?',
    a: 'আমাদের জরুরি সেবা সংক্রান্ত হালনাগাদ সময়সূচি ও হটলাইন নম্বর এই পাতার জরুরি যোগাযোগ অংশে ও ফুটারে প্রদর্শিত হয়।',
  },
  {
    q: 'রোগীর ব্যক্তিগত ও চিকিৎসা তথ্য কি নিরাপদ?',
    a: 'অবশ্যই। প্রতিটি ব্যবহারকারীর ভূমিকা অনুযায়ী কঠোর অ্যাক্সেস নিয়ন্ত্রণ এবং নিরাপদ সেশন ব্যবস্থাপনা অনুসরণ করা হয়।',
  },
];

function summarizeSchedule(weeklySchedule = []) {
  const activeDays = (weeklySchedule || []).filter((d) => d.isAvailable);
  if (activeDays.length === 0) return 'সময়সূচি শীঘ্রই যুক্ত হবে';
  return activeDays
    .slice(0, 3)
    .map((d) => DAY_LABELS[d.dayOfWeek] || d.dayOfWeek)
    .join(', ');
}

export function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();

  const [doctors, setDoctors] = useState([]);
  const [totalDoctors, setTotalDoctors] = useState(0);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    let active = true;
    async function loadPublicData() {
      setLoading(true);
      const [docResult, setResult] = await Promise.allSettled([
        doctorApi.getPublicDoctors({ limit: 6 }),
        settingsApi.getPublicSettings?.(),
      ]);

      if (!active) return;

      if (docResult.status === 'fulfilled') {
        const list = docResult.value?.data?.doctors || [];
        setDoctors(list);
        setTotalDoctors(docResult.value?.meta?.total ?? list.length);
      }

      if (setResult.status === 'fulfilled' && setResult.value?.data?.settings) {
        setSettings(setResult.value.data.settings);
      }

      setLoading(false);
    }
    loadPublicData();
    return () => {
      active = false;
    };
  }, []);

  const departments = useMemo(() => {
    const map = new Map();
    for (const doc of doctors) {
      if (doc.department?.id && !map.has(doc.department.id)) {
        map.set(doc.department.id, doc.department);
      }
    }
    return Array.from(map.values());
  }, [doctors]);

  function handleSearchSubmit(event) {
    event.preventDefault();
    const qs = searchTerm.trim() ? `?search=${encodeURIComponent(searchTerm.trim())}` : '';
    navigate(`/doctors${qs}`);
  }

  const fadeUp = shouldReduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 18 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, amount: 0.2 },
        transition: { duration: 0.45, ease: 'easeOut' },
      };

  const bookingTarget = user ? getRoleHomePath(user.role) : '/register';

  return (
    <div className="min-h-screen bg-[#f6faf7] text-slate-900">
      <PublicHeader settings={settings} />

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 text-white">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(110,231,183,0.18),transparent_55%)]" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
            <motion.div
              className="space-y-6 lg:col-span-7"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-800/60 px-3.5 py-1 text-xs font-semibold text-emerald-100">
                <ShieldCheck className="h-4 w-4 text-emerald-300" />
                {settings?.hospitalName || 'MediCare HMS'} • সমন্বিত ডিজিটাল হাসপাতাল
              </span>

              <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
                আপনার ও পরিবারের সুস্থতায় বিশ্বস্ত আধুনিক স্বাস্থ্যসেবা
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-emerald-100/90 sm:text-base">
                বিশেষজ্ঞ ডাক্তার খুঁজুন, অনলাইনে অ্যাপয়েন্টমেন্ট বুক করুন এবং একই প্ল্যাটফর্ম থেকে
                ডিজিটাল প্রেসক্রিপশন, ল্যাব রিপোর্ট ও বিলিং সেবা গ্রহণ করুন।
              </p>

              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-col gap-2.5 rounded-2xl border border-emerald-700/60 bg-white/10 p-2 backdrop-blur-md sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-200" />
                  <Input
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="ডাক্তারের নাম বা বিশেষজ্ঞতা লিখুন (যেমন: Cardiology)"
                    aria-label="ডাক্তার খুঁজুন"
                    className="border-0 bg-transparent pl-10 text-white placeholder:text-emerald-200/75 focus-visible:ring-0"
                  />
                </div>
                <Button type="submit" className="gap-2 bg-emerald-500 text-emerald-950 hover:bg-emerald-400">
                  <Search className="h-4 w-4" />
                  ডাক্তার খুঁজুন
                </Button>
              </form>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to={bookingTarget}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-emerald-950 shadow-sm transition hover:bg-emerald-50"
                >
                  <CalendarCheck className="h-4 w-4" />
                  {user ? 'আমার ড্যাশবোর্ডে যান' : 'অ্যাপয়েন্টমেন্ট বুক করুন'}
                </Link>
                <Link
                  to="/doctors"
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-emerald-300/50 bg-emerald-900/40 px-5 text-sm font-semibold text-white transition hover:bg-emerald-800/70"
                >
                  সব ডাক্তার দেখুন
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </motion.div>

            <motion.div
              className="grid gap-4 sm:grid-cols-2 lg:col-span-5"
              initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.1 }}
            >
              <div className="rounded-2xl border border-emerald-700/60 bg-emerald-900/60 p-5 backdrop-blur-sm">
                <UserCheck className="h-7 w-7 text-emerald-300" />
                <p className="mt-3 text-2xl font-bold text-white">
                  {totalDoctors > 0 ? `${totalDoctors}+` : 'বিশেষজ্ঞ'}
                </p>
                <p className="mt-1 text-xs text-emerald-200">সক্রিয় বিশেষজ্ঞ চিকিৎসক</p>
              </div>
              <div className="rounded-2xl border border-emerald-700/60 bg-emerald-900/60 p-5 backdrop-blur-sm">
                <Activity className="h-7 w-7 text-emerald-300" />
                <p className="mt-3 text-2xl font-bold text-white">
                  {departments.length > 0 ? `${departments.length}+` : 'বহুবিভাগীয়'}
                </p>
                <p className="mt-1 text-xs text-emerald-200">চিকিৎসা বিভাগ ও সেবা</p>
              </div>
              <div className="rounded-2xl border border-emerald-700/60 bg-emerald-900/60 p-5 backdrop-blur-sm sm:col-span-2">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                    <HeartHandshake className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-white">একই ছাদের নিচে সম্পূর্ণ স্বাস্থ্যসেবা</p>
                    <p className="text-xs text-emerald-200">
                      অ্যাপয়েন্টমেন্ট, ইএমআর, ল্যাব, ফার্মেসি, ভর্তি ও স্বচ্ছ বিলিং
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* About Hospital */}
        <motion.section id="about" {...fadeUp} className="scroll-mt-28 mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid items-center gap-8 rounded-3xl border border-emerald-100 bg-white p-6 shadow-sm sm:p-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <span className="inline-block rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                আমাদের হাসপাতাল সম্পর্কে
              </span>
              <h2 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                রোগীকেন্দ্রিক আধুনিক ও মানবিক চিকিৎসা ব্যবস্থা
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                {settings?.hospitalName || 'MediCare HMS'} রোগী, চিকিৎসক, নার্স, রিসেপশন, ফার্মেসি ও হিসাব
                বিভাগকে একটি সমন্বিত ডিজিটাল ব্যবস্থায় যুক্ত করেছে—যাতে প্রতিটি রোগী দ্রুত, নির্ভুল
                এবং ঝামেলামুক্ত চিকিৎসা সেবা পান।
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5">
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
                <p className="mt-2 font-semibold text-emerald-950">সুরক্ষিত স্বাস্থ্য নথি</p>
                <p className="mt-1 text-xs text-slate-600">রোগীর গোপনীয়তা ও ডেটা সুরক্ষা নিশ্চিত করা হয়।</p>
              </div>
              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4">
                <Clock className="h-5 w-5 text-emerald-700" />
                <p className="mt-2 font-semibold text-emerald-950">সময়মতো সেবা</p>
                <p className="mt-1 text-xs text-slate-600">অনলাইন স্লট বুকিংয়ে অপেক্ষার সময় কমে।</p>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Medical Departments */}
        <motion.section id="departments" {...fadeUp} className="scroll-mt-28 mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">চিকিৎসা বিভাগ</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                আমাদের বিশেষায়িত বিভাগসমূহ
              </h2>
            </div>
            <Link
              to="/doctors"
              className="inline-flex h-9 items-center rounded-lg border border-emerald-200 bg-white px-3.5 text-sm font-medium text-emerald-900 hover:bg-emerald-50"
            >
              বিভাগ অনুযায়ী খুঁজুন
            </Link>
          </div>

          {departments.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-emerald-100 bg-white p-6 text-sm text-slate-600">
              সক্রিয় চিকিৎসা বিভাগসমূহ ডাক্তার ডিরেক্টরির সাথে সমন্বয় করে প্রদর্শিত হয়।
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {departments.map((dept) => (
                <Link
                  key={dept.id}
                  to={`/doctors?departmentId=${dept.id}`}
                  className="group rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 transition group-hover:bg-emerald-700 group-hover:text-white">
                    <Stethoscope className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 font-display text-base font-bold text-slate-900">{dept.name}</h3>
                  {dept.code && <p className="mt-1 text-xs font-medium text-emerald-700">কোড: {dept.code}</p>}
                </Link>
              ))}
            </div>
          )}
        </motion.section>

        {/* Featured Doctors */}
        <motion.section id="doctors" {...fadeUp} className="scroll-mt-28 mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">বিশেষজ্ঞ চিকিৎসক</p>
              <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
                আমাদের অভিজ্ঞ ডাক্তারবৃন্দ
              </h2>
            </div>
            <Link
              to="/doctors"
              className="inline-flex h-9 items-center rounded-lg bg-emerald-800 px-4 text-sm font-medium text-white hover:bg-emerald-900"
            >
              ডিরেক্টরি খুলুন
            </Link>
          </div>

          {loading ? (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div key={item} className="h-60 animate-pulse rounded-2xl border border-emerald-100 bg-white p-6" />
              ))}
            </div>
          ) : doctors.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-emerald-100 bg-white p-8 text-center text-sm text-slate-600">
              বর্তমানে কোনো প্রকাশ্য ডাক্তার প্রোফাইল পাওয়া যায়নি।
            </div>
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {doctors.map((doctor) => (
                <article
                  key={doctor.id}
                  className="flex flex-col justify-between rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start gap-4">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-emerald-100 bg-emerald-50 text-lg font-bold text-emerald-800">
                        {doctor.avatarUrl ? (
                          <img src={doctor.avatarUrl} alt={doctor.fullName} className="h-full w-full object-cover" />
                        ) : (
                          doctor.fullName?.slice(0, 2).toUpperCase() || 'DR'
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-display text-base font-bold text-slate-900">
                          {doctor.fullName}
                        </h3>
                        <p className="text-xs font-semibold text-emerald-700">{doctor.specialization}</p>
                        {doctor.department?.name && (
                          <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
                            {doctor.department.name}
                          </span>
                        )}
                      </div>
                    </div>

                    {doctor.qualification && (
                      <p className="mt-3 text-xs text-slate-600">
                        <strong className="text-slate-800">যোগ্যতা:</strong> {doctor.qualification}
                      </p>
                    )}

                    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
                      <Clock className="h-3.5 w-3.5 text-emerald-700" />
                      সময়সূচি: {summarizeSchedule(doctor.weeklySchedule)}
                    </p>
                  </div>

                  <div className="mt-5 flex flex-wrap gap-2 border-t border-emerald-50 pt-4">
                    <Link
                      to={`/doctors/${doctor.id}`}
                      className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-emerald-200 bg-white px-3 text-xs font-semibold text-emerald-900 hover:bg-emerald-50"
                    >
                      প্রোফাইল দেখুন
                    </Link>
                    <Link
                      to={bookingTarget}
                      className="inline-flex h-9 flex-1 items-center justify-center rounded-lg bg-emerald-800 px-3 text-xs font-semibold text-white hover:bg-emerald-900"
                    >
                      বুকিং করুন
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </motion.section>

        {/* Online Appointment Process */}
        <motion.section {...fadeUp} className="bg-emerald-900 py-14 text-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-300">সহজ প্রক্রিয়া</p>
              <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
                ৪টি সহজ ধাপে অনলাইন অ্যাপয়েন্টমেন্ট
              </h2>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {APPOINTMENT_STEPS.map((item) => (
                <div key={item.step} className="rounded-2xl border border-emerald-700/70 bg-emerald-950/50 p-6">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-sm font-bold text-emerald-950">
                    {item.step}
                  </span>
                  <h3 className="mt-4 font-display text-base font-bold text-white">{item.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-emerald-100/85">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </motion.section>

        {/* Services */}
        <motion.section id="services" {...fadeUp} className="scroll-mt-28 mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">হাসপাতাল সেবাসমূহ</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              আমাদের সমন্বিত চিকিৎসা ও ডিজিটাল সেবা
            </h2>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {HOSPITAL_SERVICES.map((service) => {
              const Icon = service.icon;
              return (
                <div key={service.title} className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-bold text-slate-900">{service.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{service.description}</p>
                </div>
              );
            })}
          </div>
        </motion.section>

        {/* FAQ */}
        <motion.section id="faq" {...fadeUp} className="scroll-mt-28 mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">সাধারণ জিজ্ঞাসা</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900 sm:text-3xl">
              সচরাচর জিজ্ঞাসিত প্রশ্ন
            </h2>
          </div>
          <div className="mt-8 space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="overflow-hidden rounded-2xl border border-emerald-100 bg-white">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium text-slate-900 hover:bg-emerald-50/40"
                  >
                    <span className="text-sm sm:text-base">{item.q}</span>
                    <ChevronDown className={`h-4 w-4 shrink-0 text-emerald-700 transition ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <div className="border-t border-emerald-50 px-5 py-3.5 text-sm leading-relaxed text-slate-600">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </motion.section>

        {/* Contact & Emergency */}
        <motion.section id="contact" {...fadeUp} className="scroll-mt-28 mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-teal-50 p-6 shadow-sm sm:p-10">
            <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
              <div className="space-y-3 lg:col-span-7">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-800 px-3 py-1 text-xs font-semibold text-white">
                  <PhoneCall className="h-3.5 w-3.5" />
                  যোগাযোগ ও জরুরি সহায়তা
                </span>
                <h2 className="font-display text-2xl font-bold text-slate-900">
                  যে কোনো প্রয়োজনে আমাদের সাথে যোগাযোগ করুন
                </h2>
                <p className="text-sm text-slate-600">
                  রোগী নিবন্ধন, অ্যাপয়েন্টমেন্ট বা জরুরি চিকিৎসা সহায়তার জন্য নিচের তথ্য ব্যবহার করুন।
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5">
                {settings?.emergencyPhone && (
                  <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                    <p className="text-xs font-medium text-emerald-700">জরুরি হটলাইন</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <PhoneCall className="h-4 w-4 text-emerald-700" />
                      {settings.emergencyPhone}
                    </p>
                  </div>
                )}
                {settings?.contactPhone && (
                  <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                    <p className="text-xs font-medium text-emerald-700">সাধারণ যোগাযোগ</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Phone className="h-4 w-4 text-emerald-700" />
                      {settings.contactPhone}
                    </p>
                  </div>
                )}
                {settings?.contactEmail && (
                  <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                    <p className="text-xs font-medium text-emerald-700">ইমেইল</p>
                    <p className="mt-1 flex items-center gap-1.5 truncate text-sm font-semibold text-slate-900">
                      <Mail className="h-4 w-4 shrink-0 text-emerald-700" />
                      {settings.contactEmail}
                    </p>
                  </div>
                )}
                {settings?.contactAddress && (
                  <div className="rounded-2xl border border-emerald-200 bg-white p-4">
                    <p className="text-xs font-medium text-emerald-700">ঠিকানা</p>
                    <p className="mt-1 flex items-start gap-1.5 text-sm font-semibold text-slate-900">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      {settings.contactAddress}
                    </p>
                  </div>
                )}
                {!settings?.emergencyPhone &&
                  !settings?.contactPhone &&
                  !settings?.contactEmail &&
                  !settings?.contactAddress && (
                    <div className="rounded-2xl border border-emerald-200 bg-white p-4 sm:col-span-2">
                      <p className="text-sm text-slate-600">
                        হাসপাতালের ঠিকানা, ফোন ও জরুরি নম্বর সুপার অ্যাডমিন সেটিংস থেকে হালনাগাদ করা হবে।
                      </p>
                    </div>
                  )}
              </div>
            </div>
          </div>
        </motion.section>
      </main>

      <PublicFooter settings={settings} />
    </div>
  );
}
