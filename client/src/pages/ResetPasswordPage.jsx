import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { authApi } from '@/services/authApi';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { PasswordField } from '@/components/auth/PasswordField';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function ResetPasswordPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [token] = useState(() => searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState(
    token ? '' : 'পুনর্নির্ধারণ লিংকটি অসম্পূর্ণ। নতুন লিংকের জন্য অনুরোধ করুন।'
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (token) setSearchParams({}, { replace: true });
  }, [setSearchParams, token]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!token) {
      setError('পুনর্নির্ধারণ লিংকটি অসম্পূর্ণ। নতুন লিংকের জন্য অনুরোধ করুন।');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('দুটি পাসওয়ার্ড মিলছে না। আবার যাচাই করুন।');
      return;
    }

    setSubmitting(true);
    try {
      const response = await authApi.resetPassword({ token, newPassword });
      setMessage(response.message || 'পাসওয়ার্ড পরিবর্তন হয়েছে। নতুন পাসওয়ার্ড দিয়ে সাইন ইন করুন।');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(
        err.status === 401
          ? 'লিংকটি অকার্যকর বা মেয়াদোত্তীর্ণ। নতুন পুনরুদ্ধার লিংকের অনুরোধ করুন।'
          : err.status === 400
            ? 'পাসওয়ার্ডের ন্যূনতম শর্ত পূরণ করুন এবং আবার চেষ্টা করুন।'
            : err.message || 'পাসওয়ার্ড পরিবর্তন করা যায়নি।'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthPageLayout>
      <Card className="border-emerald-100 shadow-xl shadow-emerald-950/5">
        <CardHeader>
          <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800">
            <KeyRound className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl text-emerald-950">নতুন পাসওয়ার্ড দিন</CardTitle>
          <CardDescription>নিরাপদ নতুন পাসওয়ার্ড বেছে নিন এবং নিশ্চিত করতে আবার লিখুন।</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {message && <Alert tone="emerald" role="status">{message}</Alert>}
            {error && <Alert tone="rose" role="alert">{error}</Alert>}
            <PasswordField
              id="newPassword"
              label="নতুন পাসওয়ার্ড"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              showStrength
            />
            <PasswordField
              id="confirmPassword"
              label="নতুন পাসওয়ার্ড আবার লিখুন"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
            />
            <Button type="submit" className="w-full" disabled={!token || submitting || Boolean(message)}>
              {submitting ? 'পাসওয়ার্ড পরিবর্তন হচ্ছে…' : 'নতুন পাসওয়ার্ড সংরক্ষণ করুন'}
            </Button>
          </form>
          <Link to="/login" className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-emerald-800 hover:underline">
            <ArrowLeft className="h-4 w-4" />
            সাইন ইন পেজে ফিরুন
          </Link>
        </CardContent>
      </Card>
    </AuthPageLayout>
  );
}
