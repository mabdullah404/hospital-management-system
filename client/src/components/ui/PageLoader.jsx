import { HeartPulse } from 'lucide-react';

export function PageLoader({ message = 'সেশন যাচাই করা হচ্ছে…' }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen items-center justify-center bg-[#f6faf7] px-4"
    >
      <div className="flex w-full max-w-xs flex-col items-center gap-4 rounded-2xl border border-emerald-100 bg-white px-6 py-8 text-center shadow-lg shadow-emerald-950/5">
        <div className="relative flex h-14 w-14 items-center justify-center">
          <span className="absolute inset-0 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-700" />
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-800">
            <HeartPulse className="h-5 w-5" />
          </div>
        </div>
        <div className="space-y-1">
          <p className="font-display text-sm font-bold text-emerald-950">MediCare HMS</p>
          <p className="text-xs font-medium text-slate-600">{message}</p>
        </div>
      </div>
    </div>
  );
}
