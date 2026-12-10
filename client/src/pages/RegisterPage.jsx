import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, UserRoundPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath } from '@/utils/roles';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { PasswordField } from '@/components/auth/PasswordField';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

function getRegistrationError(error) {
  if (error.status === 409) return 'এই ইমেইল দিয়ে আগে থেকেই একটি অ্যাকাউন্ট আছে।';
  if (error.status === 429) return 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
  if (error.status === 400) return 'নাম, ইমেইল ও পাসওয়ার্ডের তথ্য যাচাই করে আবার চেষ্টা করুন।';
  if (!error.status) return 'সার্ভারের সঙ্গে যোগাযোগ করা যাচ্ছে না। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
  return 'নিবন্ধন সম্পন্ন হয়নি। আবার চেষ্টা করুন।';
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function updateField(field) {
    return (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (form.password !== form.confirmPassword) {
      setError('দুটি পাসওয়ার্ড মিলছে না। আবার যাচাই করুন।');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
      };
      const user = await register(payload);
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(getRegistrationError(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPageLayout>
      <Card className="border-emerald-100 shadow-xl shadow-emerald-950/5">
        <CardHeader className="space-y-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <UserRoundPlus className="h-6 w-6" />
          </div>
          <div>
            <CardTitle className="text-2xl text-emerald-950">রোগী অ্যাকাউন্ট তৈরি করুন</CardTitle>
            <CardDescription className="mt-2">
              আপনার তথ্য দিয়ে নিবন্ধন করুন। পরে প্রোফাইল থেকে তথ্য হালনাগাদ করতে পারবেন।
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert tone="rose" role="alert">{error}</Alert>}
            <div className="space-y-1.5">
              <Label htmlFor="fullName">পূর্ণ নাম</Label>
              <Input
                id="fullName"
                autoComplete="name"
                placeholder="আপনার পূর্ণ নাম"
                value={form.fullName}
                onChange={updateField('fullName')}
                minLength={2}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">ইমেইল ঠিকানা</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={form.email}
                onChange={updateField('email')}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">ফোন নম্বর <span className="font-normal text-slate-500">(ঐচ্ছিক)</span></Label>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                placeholder="+880 1XXX-XXXXXX"
                value={form.phone}
                onChange={updateField('phone')}
              />
            </div>
            <PasswordField
              id="password"
              label="পাসওয়ার্ড"
              value={form.password}
              onChange={updateField('password')}
              autoComplete="new-password"
              showStrength
            />
            <PasswordField
              id="confirmPassword"
              label="পাসওয়ার্ড আবার লিখুন"
              value={form.confirmPassword}
              onChange={updateField('confirmPassword')}
              autoComplete="new-password"
            />
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'অ্যাকাউন্ট তৈরি হচ্ছে…' : 'নিবন্ধন সম্পন্ন করুন'}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </Button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
            আগে থেকেই অ্যাকাউন্ট আছে?{' '}
            <Link to="/login" className="font-semibold text-emerald-800 hover:underline">
              সাইন ইন করুন
            </Link>
          </p>
        </CardContent>
      </Card>
    </AuthPageLayout>
  );
}
