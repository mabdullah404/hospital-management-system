import { cn } from '@/lib/utils';

const BADGE_STYLES = {
  blue: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  emerald: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function Badge({ className, tone = 'blue', ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
        BADGE_STYLES[tone] || BADGE_STYLES.blue,
        className
      )}
      {...props}
    />
  );
}

export function Alert({ className, tone = 'rose', ...props }) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-lg border px-4 py-3 text-sm',
        BADGE_STYLES[tone] || BADGE_STYLES.rose,
        className
      )}
      {...props}
    />
  );
}
