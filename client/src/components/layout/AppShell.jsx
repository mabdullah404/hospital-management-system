import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen]);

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
    <div className="flex h-full flex-col overflow-hidden bg-emerald-950 text-white">
      <div className="flex h-20 shrink-0 items-center gap-2.5 border-b border-emerald-900 px-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400 text-emerald-950">
          <Activity className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-base font-bold text-white">{t('brand')}</p>
          <p className="truncate text-xs text-emerald-200">{roleLabel}</p>
        </div>
      </div>

      <nav aria-label="সাইডবার নেভিগেশন" className="min-h-0 flex-1 space-y-1 overflow-y-auto p-3">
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

            const active = hasHash
              ? hashMatches
              : baseRecordWithActiveHash
                ? false
                : item.exact
                  ? location.pathname === itemPath
                  : location.pathname === itemPath || location.pathname.startsWith(`${itemPath}/`);

            return (
              <Link
                key={item.label}
                to={item.to}
                aria-current={active && item.implemented ? 'page' : undefined}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  active && item.implemented
                    ? 'border-l-4 border-emerald-300 bg-emerald-800 text-white'
                    : 'text-emerald-100 hover:bg-emerald-900 hover:text-white'
                )}
              >
                <span>{item.label}</span>
                {!item.implemented && (
                  <span className="rounded bg-emerald-900 px-1.5 py-0.5 text-[10px] text-emerald-200">
                    পরিকল্পিত
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

      <div className="shrink-0 border-t border-emerald-900 p-4">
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
      <aside className="hidden w-64 shrink-0 border-r border-emerald-900 bg-emerald-950 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="মোবাইল নেভিগেশন মেনু"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] border-r border-emerald-900 bg-emerald-950 shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-5 rounded-lg p-1.5 text-emerald-100 hover:bg-emerald-900 hover:text-white"
              aria-label={t('closeNavigation')}
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-sm sm:px-4 lg:px-8">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 lg:hidden"
              aria-label={t('openNavigation')}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              <span>আপনি নিরাপদে প্রবেশ করেছেন</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3">
            <Link
              to="/"
              aria-label="হোম"
              className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-100 text-sm font-medium text-emerald-800 hover:bg-emerald-50 sm:w-auto sm:px-3"
            >
              <Home className="h-4 w-4" />
              <span className="hidden sm:inline">হোম</span>
            </Link>
            <Link
              to={getRoleHomePath(user?.role)}
              aria-label="ড্যাশবোর্ড"
              className="inline-flex h-9 w-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-100 text-sm font-medium text-emerald-800 hover:bg-emerald-50 md:w-auto md:px-3"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden md:inline">ড্যাশবোর্ড</span>
            </Link>
            <Link
              to="/app/help"
              aria-label="সহায়তা"
              className="inline-flex h-9 w-9 items-center justify-center gap-2 rounded-lg border border-emerald-100 text-sm text-emerald-800 hover:bg-emerald-50 sm:w-auto sm:px-3"
            >
              <CircleHelp className="h-4 w-4" />
              <span className="hidden sm:inline">সহায়তা</span>
            </Link>
            <Badge tone="emerald" className="hidden sm:inline-flex">{roleLabel}</Badge>
            <Link
              to="/app/profile"
              aria-label="আমার প্রোফাইল"
              className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-right text-sm font-medium text-slate-800 hover:bg-emerald-50 hover:text-emerald-700 sm:px-2"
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
