import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HeartPulse, LayoutDashboard, LogOut, Menu, PhoneCall, Stethoscope, User, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath } from '@/utils/roles';
import { Button } from '@/components/ui/button';

export function PublicHeader({ settings = null }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const hospitalName = settings?.hospitalName || 'MediCare HMS';
  const hospitalTagline = settings?.hospitalTagline || 'আধুনিক ও বিশ্বস্ত স্বাস্থ্যসেবা';
  const emergencyPhone = settings?.emergencyPhone || '';

  async function handleLogout() {
    await logout();
    setMenuOpen(false);
    navigate('/login');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-100 bg-white/95 backdrop-blur-md">
      {emergencyPhone && (
        <div className="bg-emerald-950 px-4 py-1.5 text-xs text-emerald-50">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-medium">
              <PhoneCall className="h-3.5 w-3.5 text-emerald-300" />
              ২৪/৭ জরুরি হটলাইন: <a href={`tel:${emergencyPhone}`} className="underline">{emergencyPhone}</a>
            </span>
            {settings?.openingHours && (
              <span className="text-emerald-200">{settings.openingHours}</span>
            )}
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800 text-white shadow-sm">
            <HeartPulse className="h-5 w-5" />
          </div>
          <div>
            <span className="block font-display text-lg font-bold leading-tight text-emerald-950">
              {hospitalName}
            </span>
            <span className="block text-[11px] font-medium text-emerald-700">
              {hospitalTagline}
            </span>
          </div>
        </Link>

        <nav aria-label="প্রধান নেভিগেশন" className="hidden items-center gap-6 text-sm font-medium text-slate-700 md:flex">
          <Link to="/" className="transition hover:text-emerald-800">হোম</Link>
          <Link to="/doctors" className="transition hover:text-emerald-800">ডাক্তারবৃন্দ</Link>
          <a href="/#departments" className="transition hover:text-emerald-800">বিভাগসমূহ</a>
          <a href="/#services" className="transition hover:text-emerald-800">সেবাসমূহ</a>
          <a href="/#contact" className="transition hover:text-emerald-800">যোগাযোগ</a>
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {user ? (
            <>
              <Link
                to={getRoleHomePath(user.role)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 text-sm font-medium text-emerald-900 hover:bg-emerald-50"
              >
                <LayoutDashboard className="h-4 w-4" />
                ড্যাশবোর্ড
              </Link>
              <Link
                to="/app/profile"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-emerald-50"
              >
                <User className="h-4 w-4" />
                প্রোফাইল
              </Link>
              <Button type="button" variant="ghost" size="sm" onClick={handleLogout} className="gap-1 text-rose-700 hover:bg-rose-50">
                <LogOut className="h-4 w-4" />
                লগআউট
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex h-9 items-center rounded-lg border border-emerald-200 bg-white px-3.5 text-sm font-medium text-emerald-900 hover:bg-emerald-50"
              >
                লগইন
              </Link>
              <Link
                to="/register"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 text-sm font-medium text-white hover:bg-emerald-900"
              >
                <Stethoscope className="h-4 w-4" />
                অ্যাপয়েন্টমেন্ট / নিবন্ধন
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="মেনু খুলুন বা বন্ধ করুন"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-100 text-emerald-900 md:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-emerald-100 bg-white px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <Link to="/" onClick={() => setMenuOpen(false)} className="rounded-lg px-2 py-1.5 hover:bg-emerald-50">হোম</Link>
            <Link to="/doctors" onClick={() => setMenuOpen(false)} className="rounded-lg px-2 py-1.5 hover:bg-emerald-50">ডাক্তারবৃন্দ</Link>
            <a href="/#departments" onClick={() => setMenuOpen(false)} className="rounded-lg px-2 py-1.5 hover:bg-emerald-50">বিভাগসমূহ</a>
            <a href="/#services" onClick={() => setMenuOpen(false)} className="rounded-lg px-2 py-1.5 hover:bg-emerald-50">সেবাসমূহ</a>
            <a href="/#contact" onClick={() => setMenuOpen(false)} className="rounded-lg px-2 py-1.5 hover:bg-emerald-50">যোগাযোগ</a>
            <div className="mt-2 flex flex-col gap-2 border-t border-emerald-100 pt-3">
              {user ? (
                <>
                  <Link
                    to={getRoleHomePath(user.role)}
                    onClick={() => setMenuOpen(false)}
                    className="inline-flex h-9 items-center justify-center rounded-lg bg-emerald-800 px-3 text-sm font-medium text-white"
                  >
                    ড্যাশবোর্ড
                  </Link>
                  <Link
                    to="/app/profile"
                    onClick={() => setMenuOpen(false)}
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-emerald-200 px-3 text-sm font-medium text-emerald-900"
                  >
                    প্রোফাইল
                  </Link>
                  <Button type="button" variant="ghost" size="sm" onClick={handleLogout} className="text-rose-700">
                    লগআউট
                  </Button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMenuOpen(false)}
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-emerald-200 px-3 text-sm font-medium text-emerald-900"
                  >
                    লগইন
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMenuOpen(false)}
                    className="inline-flex h-9 items-center justify-center rounded-lg bg-emerald-800 px-3 text-sm font-medium text-white"
                  >
                    রোগী নিবন্ধন
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
