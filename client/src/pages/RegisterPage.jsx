import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath } from '@/utils/roles';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { useLanguage } from '@/context/LanguageContext';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function updateField(field) {
    return (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        fullName: form.fullName,
        email: form.email,
        password: form.password,
        ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
      };
      const user = await register(payload);
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      const firstDetail = err.details?.[0]?.message;
      setError(firstDetail || err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <Link to="/" className="mb-6 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white">
          <Activity className="h-5 w-5" />
        </div>
        <span className="font-display text-xl font-bold text-slate-900">MediCare HMS</span>
      </Link>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t('registerTitle')}</CardTitle>
          <CardDescription>
            {t('registerInfo')}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <Alert tone="rose">{error}</Alert>}

            <div className="space-y-1.5">
              <Label htmlFor="fullName">{t('fullName')}</Label>
              <Input
                id="fullName"
                placeholder="Tariq Hasan"
                value={form.fullName}
                onChange={updateField('fullName')}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">{t('email')}</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="tariq@example.local"
                value={form.email}
                onChange={updateField('email')}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">{t('phone')}</Label>
              <Input
                id="phone"
                placeholder="+1-555-0199"
                value={form.phone}
                onChange={updateField('phone')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password">{t('passwordRule')}</Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                placeholder="Create a strong password"
                value={form.password}
                onChange={updateField('password')}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? t('creating') : t('registerAccount')}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600">
            {t('alreadyRegistered')}{' '}
            <Link to="/login" className="font-medium text-blue-600 hover:underline">
              {t('signIn')}
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
