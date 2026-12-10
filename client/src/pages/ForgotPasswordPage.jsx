import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail } from 'lucide-react';
import { authApi } from '@/services/authApi';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      const response = await authApi.forgotPassword({ email: email.trim().toLowerCase() });
      setMessage(response.message || 'অ্যাকাউন্ট থাকলে পুনর্নির্ধারণের নির্দেশনা ইমেইলে পাঠানো হয়েছে।');
    } catch (err) {
      setError(
        err.status === 429
          ? 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
          : err.message || 'অনুরোধটি সম্পন্ন হয়নি। পরে আবার চেষ্টা করুন।'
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
            <Mail className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl text-emerald-950">পাসওয়ার্ড পুনরুদ্ধার</CardTitle>
          <CardDescription>
            অ্যাকাউন্টের ইমেইল লিখুন। পুনরুদ্ধার সেবা চালু থাকলে নির্দেশনাসহ একটি ইমেইল পাঠানো হবে।
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {message && <Alert tone="emerald" role="status">{message}</Alert>}
            {error && <Alert tone="rose" role="alert">{error}</Alert>}
            <div className="space-y-1.5">
              <Label htmlFor="email">ইমেইল ঠিকানা</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="আপনার নিবন্ধিত ইমেইল"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? 'অনুরোধ পাঠানো হচ্ছে…' : 'পুনরুদ্ধারের নির্দেশনা পাঠান'}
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
