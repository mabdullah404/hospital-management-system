import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Calendar,
  Camera,
  Check,
  Home,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Save,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { toast } from 'react-toastify';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authApi';
import { getRoleHomePath, ROLE_META } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { PasswordField } from '@/components/auth/PasswordField';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const ACTION_LABELS = {
  LOGIN_SUCCESS: 'অ্যাকাউন্টে লগইন করেছেন',
  LOGIN_FAILED: 'অসফল লগইন প্রচেষ্টা',
  LOGOUT: 'লগআউট করেছেন',
  PASSWORD_CHANGE: 'পাসওয়ার্ড পরিবর্তন করেছেন',
  PROFILE_UPDATE: 'প্রোফাইল তথ্য হালনাগাদ করেছেন',
  AVATAR_UPDATE: 'প্রোফাইল ছবি পরিবর্তন করেছেন',
  USER_REGISTER: 'অ্যাকাউন্ট নিবন্ধন করেছেন',
};

function formatDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function formatDisplayDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatActivityTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function getInitials(name) {
  if (!name) return 'U';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const fileInputRef = useRef(null);

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [dateOfBirth, setDateOfBirth] = useState(formatDateInput(user?.dateOfBirth));
  const [gender, setGender] = useState(user?.gender || '');
  const [address, setAddress] = useState(user?.address || '');
  const [avatarPreview, setAvatarPreview] = useState(user?.avatarUrl || '');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [profileMsg, setProfileMsg] = useState({ type: '', text: '' });
  const [savingProfile, setSavingProfile] = useState(false);

  const [activities, setActivities] = useState([]);
  const [loadingActivities, setLoadingActivities] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState({ type: '', text: '' });
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    setFullName(user?.fullName || '');
    setPhone(user?.phone || '');
    setDateOfBirth(formatDateInput(user?.dateOfBirth));
    setGender(user?.gender || '');
    setAddress(user?.address || '');
    setAvatarPreview(user?.avatarUrl || '');
  }, [user]);

  useEffect(() => {
    let active = true;
    async function loadActivities() {
      if (typeof authApi.getMyActivity !== 'function') return;
      setLoadingActivities(true);
      try {
        const res = await authApi.getMyActivity();
        if (active) {
          setActivities(res?.data?.activities || []);
        }
      } catch {
        if (active) {
          setActivities([]);
        }
      } finally {
        if (active) {
          setLoadingActivities(false);
        }
      }
    }
    loadActivities();
    return () => {
      active = false;
    };
  }, [user?.id]);

  function handleResetForm() {
    setFullName(user?.fullName || '');
    setPhone(user?.phone || '');
    setDateOfBirth(formatDateInput(user?.dateOfBirth));
    setGender(user?.gender || '');
    setAddress(user?.address || '');
    setProfileMsg({ type: '', text: '' });
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      const msg = 'শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করা যাবে।';
      setProfileMsg({ type: 'rose', text: msg });
      toast.error(msg);
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      const msg = 'ছবির আকার সর্বোচ্চ ২ মেগাবাইট হতে পারবে।';
      setProfileMsg({ type: 'rose', text: msg });
      toast.error(msg);
      return;
    }

    setSelectedFileName(file.name);
    const localUrl = typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : '';
    if (localUrl) setAvatarPreview(localUrl);

    setUploadingAvatar(true);
    setProfileMsg({ type: '', text: '' });
    try {
      const response = await authApi.uploadAvatar(file);
      if (response?.data?.user) {
        setUser(response.data.user);
        setAvatarPreview(response.data.user.avatarUrl || localUrl);
      }
      const successMsg = 'প্রোফাইল ছবি সফলভাবে আপলোড হয়েছে।';
      setProfileMsg({ type: 'emerald', text: successMsg });
      toast.success(successMsg);
    } catch (error) {
      setAvatarPreview(user?.avatarUrl || '');
      const errMsg = error?.message || 'প্রোফাইল ছবি আপলোড করা যায়নি।';
      setProfileMsg({ type: 'rose', text: errMsg });
      toast.error(errMsg);
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleProfileSubmit(event) {
    event.preventDefault();
    setProfileMsg({ type: '', text: '' });
    setSavingProfile(true);
    try {
      const response = await authApi.updateProfile({
        fullName,
        phone: phone || null,
        dateOfBirth: dateOfBirth || null,
        gender: gender || null,
        address: address || null,
      });
      setUser(response.data.user);
      const successMsg = 'আপনার তথ্য সংরক্ষণ করা হয়েছে।';
      setProfileMsg({ type: 'emerald', text: successMsg });
      toast.success(successMsg);
    } catch (error) {
      const errMsg = error?.details?.[0]?.message || 'তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।';
      setProfileMsg({ type: 'rose', text: errMsg });
      toast.error(errMsg);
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
      const successMsg = 'পাসওয়ার্ড পরিবর্তন হয়েছে। আপনার সক্রিয় সেশন হালনাগাদ করা হয়েছে।';
      setPwMsg({ type: 'emerald', text: successMsg });
      toast.success(successMsg);
    } catch (error) {
      const errMsg = error.status === 401
        ? 'বর্তমান পাসওয়ার্ড সঠিক নয়।'
        : error.details?.[0]?.message || 'পাসওয়ার্ড পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।';
      setPwMsg({ type: 'rose', text: errMsg });
      toast.error(errMsg);
    } finally {
      setSavingPw(false);
    }
  }

  const roleHome = getRoleHomePath(user?.role);

  return (
    <AppShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-100 bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/60 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-700 text-white shadow-sm">
              <UserIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">আমার প্রোফাইল</h1>
              <p className="text-xs text-slate-600 sm:text-sm">আপনার ব্যক্তিগত তথ্য এখানে দেখুন এবং প্রয়োজন হলে আপডেট করুন</p>
            </div>
          </div>
          <nav aria-label="ব্রেডক্রাম্ব" className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Home className="h-3.5 w-3.5 text-emerald-700" />
            <Link to={roleHome} className="hover:text-emerald-800">ড্যাশবোর্ড</Link>
            <span>&gt;</span>
            <span className="text-emerald-900">আমার প্রোফাইল</span>
          </nav>
        </header>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="overflow-hidden border-emerald-100 lg:col-span-4">
            <div className="relative h-28 bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-600">
              <div className="absolute -bottom-8 -right-8 h-32 w-32 rounded-full bg-white/10" />
              <div className="absolute -left-6 -top-6 h-24 w-24 rounded-full bg-white/10" />
            </div>
            <CardContent className="-mt-14 space-y-5 px-6 pb-6">
              <div className="flex flex-col items-center text-center">
                <div className="relative">
                  <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-emerald-100 text-2xl font-bold text-emerald-900 shadow-md">
                    {avatarPreview ? (
                      <img src={avatarPreview} alt={user?.fullName || 'প্রোফাইল ছবি'} className="h-full w-full object-cover" />
                    ) : (
                      <span>{getInitials(user?.fullName)}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    aria-label="প্রোফাইল ছবি পরিবর্তন করুন"
                    className="absolute bottom-1 right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-emerald-700 text-white shadow transition hover:bg-emerald-800 disabled:opacity-60"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                </div>

                <h2 className="mt-3 font-display text-lg font-bold text-slate-900">{user?.fullName || 'ব্যবহারকারী'}</h2>
                <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200">
                  <UserIcon className="h-3.5 w-3.5" />
                  {ROLE_META[user?.role]?.label || user?.role || 'ব্যবহারকারী'}
                </span>
              </div>

              <div className="space-y-3 border-t border-emerald-100 pt-4 text-sm text-slate-700">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span className="truncate">{user?.email || '—'}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{user?.phone || 'ফোন নম্বর যুক্ত করা হয়নি'}</span>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{user?.address || 'ঠিকানা যুক্ত করা হয়নি'}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Calendar className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>নিবন্ধিত: {formatDisplayDate(user?.createdAt)}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-emerald-950">অ্যাকাউন্ট সক্রিয়</p>
                  <p className="text-xs text-emerald-800">আপনার অ্যাকাউন্ট নিরাপদ আছে</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-emerald-100 lg:col-span-8">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-emerald-50 pb-4">
              <div>
                <CardTitle className="text-lg">প্রোফাইল তথ্য আপডেট</CardTitle>
                <CardDescription>সঠিক তথ্য সংরক্ষণ করুন যেন হাসপাতাল সেবা সহজে পান।</CardDescription>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={handleResetForm} className="gap-1.5 border-emerald-200 text-emerald-800">
                <RotateCcw className="h-3.5 w-3.5" />
                পরিবর্তন বাতিল
              </Button>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleProfileSubmit} className="space-y-4">
                {profileMsg.text && <Alert tone={profileMsg.type} role="status">{profileMsg.text}</Alert>}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="profileName">পূর্ণ নাম *</Label>
                    <Input
                      id="profileName"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      required
                      minLength={2}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profileEmail">ইমেইল ঠিকানা *</Label>
                    <Input id="profileEmail" value={user?.email || ''} readOnly aria-readonly="true" className="bg-slate-50" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profilePhone">মোবাইল নম্বর</Label>
                    <Input
                      id="profilePhone"
                      type="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="+880 17..."
                      maxLength={30}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profileDob">জন্ম তারিখ</Label>
                    <Input
                      id="profileDob"
                      type="date"
                      value={dateOfBirth}
                      onChange={(event) => setDateOfBirth(event.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profileAddress">ঠিকানা</Label>
                    <textarea
                      id="profileAddress"
                      rows={2}
                      value={address}
                      onChange={(event) => setAddress(event.target.value)}
                      maxLength={300}
                      placeholder="আপনার বর্তমান ঠিকানা লিখুন"
                      className="w-full rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="profileGender">লিঙ্গ</Label>
                    <select
                      id="profileGender"
                      value={gender}
                      onChange={(event) => setGender(event.target.value)}
                      className="h-10 w-full rounded-xl border border-emerald-200 bg-white px-3 text-sm text-slate-900 shadow-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                    >
                      <option value="">নির্বাচন করুন</option>
                      <option value="male">পুরুষ</option>
                      <option value="female">মহিলা</option>
                      <option value="other">অন্যান্য</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-dashed border-emerald-200 bg-emerald-50/40 p-3.5">
                  <div className="space-y-1">
                    <Label htmlFor="profileAvatarFile">প্রোফাইল ছবি পরিবর্তন</Label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        id="profileAvatarFile"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleAvatarChange}
                        className="sr-only"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingAvatar}
                      >
                        {uploadingAvatar ? 'আপলোড হচ্ছে…' : 'ছবি নির্বাচন করুন'}
                      </Button>
                      <span className="text-xs text-slate-600">
                        {selectedFileName || 'কোনো নতুন ফাইল নির্বাচিত হয়নি'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">JPG, PNG বা WebP ফাইল (সর্বোচ্চ ২ মেগাবাইট)</p>
                  </div>
                  {avatarPreview && (
                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-emerald-200 bg-white">
                      <img src={avatarPreview} alt="প্রিভিউ" className="h-full w-full object-cover" />
                      <span className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-700 text-white">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    </div>
                  )}
                </div>

                <Button type="submit" disabled={savingProfile} className="w-full gap-2 bg-emerald-800 hover:bg-emerald-900">
                  <Save className="h-4 w-4" />
                  {savingProfile ? 'সংরক্ষণ হচ্ছে…' : 'তথ্য সংরক্ষণ করুন'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="border-emerald-100 lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Activity className="h-5 w-5 text-emerald-700" />
                সাম্প্রতিক কার্যক্রম
              </CardTitle>
              <CardDescription>আপনার অ্যাকাউন্টের সাম্প্রতিক লগইন ও নিরাপত্তা কার্যক্রম।</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingActivities ? (
                <p className="text-sm text-slate-500">কার্যক্রম লোড হচ্ছে…</p>
              ) : activities.length === 0 ? (
                <p className="rounded-xl border border-emerald-100 bg-emerald-50/40 p-4 text-sm text-slate-600">
                  সাম্প্রতিক কোনো কার্যক্রম পাওয়া যায়নি।
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {activities.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/50 px-4 py-3 text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-700 text-white">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                        <div>
                          <p className="font-medium text-slate-900">{ACTION_LABELS[item.action] || item.action}</p>
                          <p className="text-xs text-slate-500">{formatActivityTime(item.createdAt)}</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
                        {item.outcome === 'success' ? 'সফল' : item.outcome}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card className="border-emerald-100 lg:col-span-5">
            <CardHeader>
              <CardTitle>পাসওয়ার্ড পরিবর্তন</CardTitle>
              <CardDescription>পরিবর্তনের পর অন্য সব সক্রিয় সেশন বন্ধ হয়ে যাবে।</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                {pwMsg.text && <Alert tone={pwMsg.type} role="status">{pwMsg.text}</Alert>}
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
                <Button type="submit" disabled={savingPw} className="w-full">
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
