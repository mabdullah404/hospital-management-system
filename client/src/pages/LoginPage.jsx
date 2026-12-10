import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath, ROLES } from '@/utils/roles';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { PasswordField } from '@/components/auth/PasswordField';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

function getLoginError(error) {
  if (error.status === 401) return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।';
  if (error.status === 403) return 'আপনার অ্যাকাউন্টটি নিষ্ক্রিয়। সহায়তার জন্য প্রশাসকের সঙ্গে যোগাযোগ করুন।';
  if (error.status === 429) return 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
  if (!error.status) return 'সার্ভারের সঙ্গে যোগাযোগ করা যাচ্ছে না। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
  return error.message || 'সাইন ইন করা যায়নি। আবার চেষ্টা করুন।';
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const user = await login({ email: email.trim().toLowerCase(), password });
      const returnToBooking =
        user.role === ROLES.PATIENT && location.state?.doctorProfileId;
      navigate(
        returnToBooking
          ? '/app/patient/appointments'
          : location.state?.from || getRoleHomePath(user.role),
        {
            replace: true,
            state: returnToBooking
              ? { doctorProfileId: location.state.doctorProfileId }
              : undefined,
        }
      );
    } catch (err) {
      setError(getLoginError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPageLayout>
      <Card className="border-emerald-100 shadow-xl shadow-emerald-950/5">
        <CardHeader className="space-y-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <LockKeyhole className="h-6 w-6" />
          </div>
          <div>
            <CardTitle className="text-2xl text-emerald-950">আপনার অ্যাকাউন্টে প্রবেশ করুন</CardTitle>
            <CardDescription className="mt-2">
              কর্মী বা রোগীর নিবন্ধিত ইমেইল ও পাসওয়ার্ড ব্যবহার করুন।
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            {location.state?.notice && <Alert tone="amber" role="status">{location.state.notice}</Alert>}
            {error && <Alert tone="rose" role="alert">{error}</Alert>}
            <div className="space-y-1.5">
              <Label htmlFor="email">ইমেইল ঠিকানা</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                placeholder="আপনার ইমেইল লিখুন"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <PasswordField
              id="password"
              label="পাসওয়ার্ড"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <div className="flex justify-end">
              <Link to="/forgot-password" className="text-sm font-medium text-emerald-800 hover:underline">
                পাসওয়ার্ড ভুলে গেছেন?
              </Link>
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'প্রবেশ করা হচ্ছে…' : 'সাইন ইন'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
            নতুন রোগী?{' '}
            <Link to="/register" className="font-semibold text-emerald-800 hover:underline">
              রোগী অ্যাকাউন্ট তৈরি করুন
            </Link>
          </p>
        </CardContent>
      </Card>
    </AuthPageLayout>
  );
}
