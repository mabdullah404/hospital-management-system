import { useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authApi';
import { AppShell } from '@/components/layout/AppShell';
import { PasswordField } from '@/components/auth/PasswordField';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

export function ProfilePage() {
  const { user, setUser } = useAuth();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });
  const [savingPw, setSavingPw] = useState(false);

  async function handleProfileSubmit(event) {
    event.preventDefault();
    setProfileMsg({ type: '', text: '' });
    setSavingProfile(true);
    try {
      const response = await authApi.updateProfile({ fullName, phone: phone || null });
      setUser(response.data.user);
      setProfileMsg({ type: 'emerald', text: 'আপনার তথ্য সংরক্ষণ করা হয়েছে।' });
    } catch {
      setProfileMsg({ type: 'rose', text: 'তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(event) {
    event.preventDefault();
    setPwMsg({ type: '', text: '' });
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: 'rose', text: 'নতুন পাসওয়ার্ড দুটি মিলছে না।' });
      return;
    }
    if (newPassword === currentPassword) {
      setPwMsg({ type: 'rose', text: 'নতুন পাসওয়ার্ডটি বর্তমান পাসওয়ার্ড থেকে আলাদা হতে হবে।' });
      return;
    }

    setSavingPw(true);
    try {
      const response = await authApi.changePassword({ currentPassword, newPassword });
      setUser(response.data.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ type: 'emerald', text: 'পাসওয়ার্ড পরিবর্তন হয়েছে। আপনার সক্রিয় সেশন হালনাগাদ করা হয়েছে।' });
    } catch (error) {
      setPwMsg({
        type: 'rose',
        text: error.status === 401
          ? 'বর্তমান পাসওয়ার্ড সঠিক নয়।'
          : error.details?.[0]?.message || 'পাসওয়ার্ড পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।',
      });
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <header>
          <p className="text-sm font-semibold text-emerald-800">ব্যক্তিগত সেটিংস</p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-slate-900">প্রোফাইল ও নিরাপত্তা</h1>
          <p className="mt-1 text-sm text-slate-600">যোগাযোগের তথ্য হালনাগাদ করুন বা অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তন করুন।</p>
        </header>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="border-emerald-100">
            <CardHeader>
              <CardTitle>ব্যক্তিগত তথ্য</CardTitle>
              <CardDescription>নাম ও ফোন নম্বর হালনাগাদ করতে পারবেন।</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProfileSubmit} className="space-y-4">
                {profileMsg.text && <Alert tone={profileMsg.type} role="status">{profileMsg.text}</Alert>}
                <div className="space-y-1.5">
                  <Label htmlFor="profileName">পূর্ণ নাম</Label>
                  <Input
                    id="profileName"
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    required
                    minLength={2}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="profileEmail">ইমেইল ঠিকানা</Label>
                  <Input id="profileEmail" value={user?.email || ''} readOnly aria-readonly="true" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="profilePhone">ফোন নম্বর</Label>
                  <Input
                    id="profilePhone"
                    type="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    maxLength={30}
                  />
                </div>
                <Button type="submit" disabled={savingProfile}>
                  {savingProfile ? 'সংরক্ষণ হচ্ছে…' : 'তথ্য সংরক্ষণ করুন'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="border-emerald-100">
            <CardHeader>
              <CardTitle>পাসওয়ার্ড পরিবর্তন</CardTitle>
              <CardDescription>পরিবর্তনের পর অন্য সব সক্রিয় সেশন বন্ধ হয়ে যাবে।</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                {pwMsg.text && <Alert tone={pwMsg.type} role={pwMsg.type === 'rose' ? 'alert' : 'status'}>{pwMsg.text}</Alert>}
                <PasswordField
                  id="currentPassword"
                  label="বর্তমান পাসওয়ার্ড"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                />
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
                <Button type="submit" disabled={savingPw}>
                  {savingPw ? 'পরিবর্তন হচ্ছে…' : 'পাসওয়ার্ড হালনাগাদ করুন'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
