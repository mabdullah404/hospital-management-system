import { Link } from 'react-router-dom';
import { ArrowLeft, FileQuestion, Home, LayoutDashboard } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath } from '@/utils/roles';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function NotFoundPage() {
  const { user } = useAuth();
  const dashboardPath = user ? getRoleHomePath(user.role) : '/login';

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f6faf7] px-4 py-10">
      <Card className="w-full max-w-md border-emerald-100 text-center shadow-xl shadow-emerald-950/5">
        <CardHeader className="space-y-3 pb-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200">
            <FileQuestion className="h-7 w-7" />
          </div>
          <span className="mx-auto inline-block rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold tracking-wider text-emerald-900">
            404 • NOT FOUND
          </span>
          <CardTitle className="font-display text-2xl text-slate-900">
            পাতাটি খুঁজে পাওয়া যায়নি
          </CardTitle>
          <CardDescription className="text-sm leading-relaxed text-slate-600">
            আপনি যে ঠিকানায় প্রবেশ করতে চাইছেন তা পরিবর্তিত হয়েছে অথবা বর্তমানে উপলব্ধ নয়।
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          <Link
            to="/"
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white transition hover:bg-emerald-900"
          >
            <Home className="h-4 w-4" />
            হোমপেজে ফিরুন
          </Link>
          <Link
            to={dashboardPath}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 text-sm font-semibold text-emerald-900 transition hover:bg-emerald-50"
          >
            {user ? <LayoutDashboard className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
            {user ? 'আমার ড্যাশবোর্ডে যান' : 'সাইন ইন পাতায় যান'}
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
