import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Activity, CircleHelp, Home, LayoutDashboard, LogOut, Menu, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath, getSidebarItemsForRole, ROLE_META } from '@/utils/roles';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/LanguageContext';

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { t } = useLanguage();

  const roleLabelKeys = {
    super_admin: 'roleSuperAdmin',
    doctor: 'roleDoctor',
    receptionist: 'roleReceptionist',
    nurse: 'roleNurse',
    accountant: 'roleAccountant',
    patient: 'rolePatient',
  };
  const roleMeta = ROLE_META[user?.role] || { label: user?.role };
  const roleLabel = t(roleLabelKeys[user?.role]) || roleMeta.label;
  const navItems = getSidebarItemsForRole(user?.role);

  async function handleLogout() {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      navigate('/login', {
        replace: true,
        state: { notice: 'আপনি এই ডিভাইস থেকে বের হয়েছেন, তবে সার্ভারের সেশন যাচাই করা যায়নি।' },
      });
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-emerald-950 text-white">
      <div>
        <div className="flex h-20 items-center gap-2.5 border-b border-emerald-900 px-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400 text-emerald-950">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display text-base font-bold text-white">{t('brand')}</p>
            <p className="text-xs text-emerald-200">{roleLabel}</p>
          </div>
        </div>

        <nav className="space-y-1 p-3">
          {navItems.map((item) => {
            const [itemPath, itemHash] = String(item.to || '').split('#');
            const hasHash = Boolean(itemHash);
            const hashMatches =
              hasHash &&
              location.pathname === itemPath &&
              location.hash === `#${itemHash}`;
            const baseRecordWithActiveHash =
              !hasHash &&
              itemPath === '/app/patient/record' &&
              location.pathname === '/app/patient/record' &&
              Boolean(location.hash);

            return (
              <NavLink
                key={item.label}
                to={item.to}
                end={Boolean(item.exact)}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => {
                  const active = hasHash
                    ? hashMatches
                    : baseRecordWithActiveHash
                      ? false
                      : isActive;
                  return cn(
                    'flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    active && item.implemented
                      ? 'border-l-4 border-emerald-300 bg-emerald-800 text-white'
                      : 'text-emerald-100 hover:bg-emerald-900 hover:text-white'
                  );
                }}
              >
                <span>{item.label}</span>
                {!item.implemented && (
                  <span className="rounded bg-emerald-900 px-1.5 py-0.5 text-[10px] text-emerald-200">
                    পরিকল্পিত
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-emerald-900 p-4">
        <Button variant="ghost" className="w-full justify-start text-emerald-100 hover:bg-emerald-900 hover:text-white" onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          লগ আউট
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-emerald-900 bg-emerald-950 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-72 border-r border-slate-200 bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              aria-label={t('closeNavigation')}
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
              aria-label={t('openNavigation')}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <span>আপনি নিরাপদে প্রবেশ করেছেন</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-100 px-3 text-sm font-medium text-emerald-800 hover:bg-emerald-50"
            >
              <Home className="h-4 w-4" />
              <span className="hidden sm:inline">হোম</span>
            </Link>
            <Link
              to={getRoleHomePath(user?.role)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-100 px-3 text-sm font-medium text-emerald-800 hover:bg-emerald-50"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden md:inline">ড্যাশবোর্ড</span>
            </Link>
            <Link
              to="/app/help"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-emerald-100 px-3 text-sm text-emerald-800 hover:bg-emerald-50"
            >
              <CircleHelp className="h-4 w-4" />
              <span className="hidden sm:inline">সহায়তা</span>
            </Link>
            <Badge tone="emerald">{roleLabel}</Badge>
            <Link
              to="/app/profile"
              className="flex items-center gap-2 rounded-lg px-2 py-1 text-right text-sm font-medium text-slate-800 hover:bg-emerald-50 hover:text-emerald-700"
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  className="h-8 w-8 rounded-full border border-emerald-200 object-cover"
                />
              ) : (
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
                  <User className="h-4 w-4" />
                </span>
              )}
              <span className="hidden sm:inline">{user?.fullName}</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
