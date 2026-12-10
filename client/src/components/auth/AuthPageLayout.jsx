import { Link } from 'react-router-dom';
import { Activity, HeartPulse, ShieldCheck } from 'lucide-react';

export function AuthPageLayout({ children }) {
  return (
    <main className="min-h-screen bg-gradient-to-br from-emerald-50 via-white to-green-50 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto grid min-h-[calc(100vh-4rem)] max-w-6xl items-center gap-8 lg:grid-cols-[1fr_0.9fr]">
        <section className="hidden rounded-3xl bg-emerald-950 p-10 text-white shadow-xl lg:block">
          <Link to="/" className="inline-flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-300 text-emerald-950">
              <Activity className="h-6 w-6" />
            </span>
            <span className="text-xl font-bold">মেডিকেয়ার</span>
          </Link>
          <div className="mt-16 max-w-md">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-emerald-900 px-3 py-1.5 text-sm text-emerald-100">
              <HeartPulse className="h-4 w-4" />
              আপনার স্বাস্থ্যসেবার পাশে
            </p>
            <h1 className="text-4xl font-bold leading-tight">
              সহজে সেবা নিন, নিশ্চিন্তে থাকুন
            </h1>
            <p className="mt-4 leading-7 text-emerald-100">
              ডাক্তার খোঁজা, অ্যাপয়েন্টমেন্ট এবং নিজের স্বাস্থ্যতথ্য—সবকিছু এক জায়গায়।
            </p>
            <div className="mt-10 flex items-center gap-3 border-t border-emerald-800 pt-5 text-sm text-emerald-100">
              <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-300" />
              আপনার অ্যাকাউন্টের তথ্য নিরাপদে সংরক্ষিত থাকে।
            </div>
          </div>
        </section>

        <div className="mx-auto w-full max-w-md">
          <Link to="/" className="mb-6 flex items-center justify-center gap-2 text-lg font-bold text-emerald-950 lg:hidden">
            <Activity className="h-6 w-6 text-emerald-700" />
            মেডিকেয়ার
          </Link>
          {children}
        </div>
      </div>
    </main>
  );
}
