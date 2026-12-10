import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, Label } from '@/components/ui/input';

function getPasswordStrength(password) {
  if (!password) return 0;
  return [
    password.length >= 8,
    password.length >= 12,
    /[A-Za-z]/.test(password) && /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
}

const strengthLabels = ['দুর্বল', 'মাঝারি', 'ভালো', 'শক্তিশালী'];
const strengthColors = ['bg-rose-500', 'bg-amber-500', 'bg-lime-600', 'bg-emerald-600'];

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete = 'current-password',
  showStrength = false,
  required = true,
}) {
  const [visible, setVisible] = useState(false);
  const strength = getPasswordStrength(value);

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          maxLength={128}
          value={value}
          onChange={onChange}
          required={required}
          className="pr-12"
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-800"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখান'}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {showStrength && value && (
        <div className="space-y-1" aria-live="polite">
          <div className="flex gap-1" aria-label="পাসওয়ার্ডের শক্তি">
            {[1, 2, 3, 4].map((step) => (
              <span
                key={step}
                className={`h-1.5 flex-1 rounded-full ${
                  strength >= step ? strengthColors[strength - 1] : 'bg-slate-200'
                }`}
              />
            ))}
          </div>
          <p className="text-xs text-slate-600">
            পাসওয়ার্ডের মান: {strengthLabels[Math.max(0, strength - 1)]}
            {' · '}কমপক্ষে ৮ অক্ষর, একটি ইংরেজি অক্ষর ও একটি সংখ্যা দিন।
          </p>
        </div>
      )}
    </div>
  );
}
