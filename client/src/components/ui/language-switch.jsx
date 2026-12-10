import { Languages } from 'lucide-react';
import { useLanguage } from '@/context/LanguageContext';
import { cn } from '@/lib/utils';

export function LanguageSwitch({ className }) {
  const { language, setLanguage } = useLanguage();

  return (
    <div
      className={cn(
        'inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm',
        className
      )}
      aria-label="Choose language"
    >
      <Languages className="mx-1 my-auto h-4 w-4 text-slate-500" aria-hidden="true" />
      <button
        type="button"
        onClick={() => setLanguage('bn')}
        className={cn(
          'rounded-md px-2 py-1 text-xs font-semibold transition-colors',
          language === 'bn'
            ? 'bg-emerald-700 text-white'
            : 'text-slate-600 hover:bg-slate-50'
        )}
      >
        বাংলা
      </button>
      <button
        type="button"
        onClick={() => setLanguage('en')}
        className={cn(
          'rounded-md px-2 py-1 text-xs font-semibold transition-colors',
          language === 'en'
            ? 'bg-emerald-700 text-white'
            : 'text-slate-600 hover:bg-slate-50'
        )}
      >
        EN
      </button>
    </div>
  );
}
