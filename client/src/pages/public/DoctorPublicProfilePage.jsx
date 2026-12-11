import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, CalendarClock, Clock, GraduationCap, Stethoscope } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { doctorApi } from '@/services/doctorApi';
import { settingsApi } from '@/services/settingsApi';
import { ROLES } from '@/utils/roles';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const DAY_LABELS = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];

export function DoctorPublicProfilePage() {
  const { id } = useParams();
  const { isAuthenticated, user } = useAuth();
  const [doctor, setDoctor] = useState(null);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadDoctor() {
      setLoading(true);
      setError('');
      try {
        const [docRes, setRes] = await Promise.allSettled([
          doctorApi.getPublicDoctorById(id),
          settingsApi.getPublicSettings?.(),
        ]);
        if (!active) return;
        if (docRes.status === 'fulfilled') {
          setDoctor(docRes.value?.data?.doctor || null);
        } else {
          setError('ডাক্তারের প্রোফাইল পাওয়া যায়নি।');
        }
        if (setRes.status === 'fulfilled' && setRes.value?.data?.settings) {
          setSettings(setRes.value.data.settings);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDoctor();
    return () => {
      active = false;
    };
  }, [id]);

  const availableSchedule = (doctor?.weeklySchedule || [])
    .filter((slot) => slot.isAvailable)
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek);

  return (
    <div className="min-h-screen bg-[#f6faf7] text-slate-900">
      <PublicHeader settings={settings} />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Link to="/doctors" className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-800 hover:underline">
            <ArrowLeft className="h-4 w-4" />
            সব ডাক্তার তালিকায় ফিরুন
          </Link>
        </div>

        {loading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              ডাক্তারের প্রোফাইল লোড হচ্ছে…
            </CardContent>
          </Card>
        ) : error || !doctor ? (
          <Alert tone="rose">{error || 'ডাক্তারের প্রোফাইল পাওয়া যায়নি।'}</Alert>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="border-emerald-100 lg:col-span-5">
              <CardContent className="flex flex-col items-center p-6 text-center">
                <div className="flex h-32 w-32 items-center justify-center overflow-hidden rounded-full border-4 border-emerald-50 bg-emerald-100 text-3xl font-bold text-emerald-900 shadow-sm">
                  {doctor.avatarUrl ? (
                    <img src={doctor.avatarUrl} alt={doctor.fullName} className="h-full w-full object-cover" />
                  ) : (
                    doctor.fullName?.slice(0, 2).toUpperCase() || 'DR'
                  )}
                </div>
                <h1 className="mt-4 font-display text-2xl font-bold text-slate-900">{doctor.fullName}</h1>
                <p className="mt-1 text-sm font-semibold text-emerald-800">{doctor.specialization}</p>
                {doctor.department?.name && (
                  <Badge tone="emerald" className="mt-2">
                    <Building2 className="mr-1 h-3.5 w-3.5" />
                    {doctor.department.name}
                  </Badge>
                )}

                <div className="mt-6 w-full space-y-3 border-t border-emerald-50 pt-4 text-left text-sm text-slate-700">
                  {doctor.qualification && (
                    <div className="flex items-start gap-2.5">
                      <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{doctor.qualification}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2.5">
                    <Clock className="h-4 w-4 shrink-0 text-emerald-700" />
                    <span>পরামর্শের সময়: {doctor.slotDurationMinutes} মিনিট</span>
                  </div>
                </div>

                {(!isAuthenticated || user?.role === ROLES.PATIENT) && (
                  <Link
                    to={isAuthenticated ? '/app/patient/appointments' : '/login'}
                    state={{
                      from: '/app/patient/appointments',
                      doctorProfileId: doctor.id,
                    }}
                    className="mt-6 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-semibold text-white hover:bg-emerald-900"
                  >
                    {isAuthenticated ? 'অ্যাপয়েন্টমেন্ট বুক করুন' : 'লগইন করে বুকিং করুন'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </CardContent>
            </Card>

            <div className="space-y-6 lg:col-span-7">
              <Card className="border-emerald-100">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Stethoscope className="h-5 w-5 text-emerald-700" />
                    চিকিৎসক পরিচিতি
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-slate-600">
                    {doctor.bio || 'এই চিকিৎসকের বিস্তারিত পরিচিতি শীঘ্রই হালনাগাদ করা হবে।'}
                  </p>
                </CardContent>
              </Card>

              <Card className="border-emerald-100">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <CalendarClock className="h-5 w-5 text-emerald-700" />
                    সাপ্তাহিক চেম্বার সময়সূচি
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {availableSchedule.length === 0 ? (
                    <p className="text-sm text-slate-500">সময়সূচি এখনো নির্ধারিত হয়নি।</p>
                  ) : (
                    <ul className="divide-y divide-emerald-50">
                      {availableSchedule.map((slot) => (
                        <li key={slot.dayOfWeek} className="flex items-center justify-between py-2.5 text-sm">
                          <span className="font-medium text-slate-800">
                            {DAY_LABELS[slot.dayOfWeek] ?? `দিন ${slot.dayOfWeek}`}
                          </span>
                          <span className="rounded-lg bg-emerald-50 px-3 py-1 font-mono text-xs font-semibold text-emerald-900">
                            {slot.startTime} – {slot.endTime}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>

      <PublicFooter settings={settings} />
    </div>
  );
}
