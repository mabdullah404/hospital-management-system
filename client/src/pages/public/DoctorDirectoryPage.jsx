import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Clock,
  RefreshCw,
  RotateCcw,
  Search,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { doctorApi } from '@/services/doctorApi';
import { settingsApi } from '@/services/settingsApi';
import { ROLES } from '@/utils/roles';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const DAY_LABELS = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহস্পতি', 'শুক্র', 'শনি'];

function formatScheduleSummary(weeklySchedule = []) {
  const availableSlots = weeklySchedule.filter((slot) => slot.isAvailable);
  if (availableSlots.length === 0) {
    return ['সময়সূচি পরে জানানো হবে'];
  }
  return availableSlots
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map(
      (slot) =>
        `${DAY_LABELS[slot.dayOfWeek] ?? `দিন ${slot.dayOfWeek}`} ${slot.startTime}–${slot.endTime}`
    );
}

export function DoctorDirectoryPage() {
  const { isAuthenticated, user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get('search') || '';
  const initialDept = searchParams.get('departmentId') || '';

  const [doctors, setDoctors] = useState([]);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [settings, setSettings] = useState(null);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [filters, setFilters] = useState({ search: initialSearch, departmentId: initialDept });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    settingsApi.getPublicSettings?.().then((res) => {
      if (res?.data?.settings) setSettings(res.data.settings);
    }).catch(() => {});
  }, []);

  const fetchPublicDoctors = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await doctorApi.getPublicDoctors({
        search: filters.search,
        departmentId: filters.departmentId,
        limit: 50,
      });
      const list = res.data?.doctors || [];
      setDoctors(list);

      // Build unique department filter options from public doctor responses (avoids auth-only /departments call)
      setDepartmentOptions((prev) => {
        const map = new Map(prev.map((d) => [d.id, d]));
        for (const doc of list) {
          if (doc.department?.id) {
            map.set(doc.department.id, doc.department);
          }
        }
        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
      });
    } catch (err) {
      setError(
        err.status === 429
          ? 'অনেকবার অনুরোধ করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
          : 'ডাক্তারদের তথ্য আনা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
      );
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchPublicDoctors();
  }, [fetchPublicDoctors]);

  function handleSearchSubmit(event) {
    event.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput.trim() }));
  }

  function handleResetFilters() {
    setSearchInput('');
    setFilters({ search: '', departmentId: '' });
  }

  return (
    <div className="min-h-screen bg-[#f6faf7] text-slate-900">
      <PublicHeader settings={settings} />

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <Badge tone="emerald" className="mb-2">
              ডাক্তার ও বিশেষজ্ঞ
            </Badge>
            <h1 className="font-display text-3xl font-bold text-slate-900">
              আপনার জন্য ডাক্তার খুঁজুন
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              বিভাগ ও বিশেষজ্ঞতা অনুযায়ী ডাক্তার, তাঁদের যোগ্যতা এবং সাপ্তাহিক সময়সূচি দেখুন।
            </p>
          </div>
          <Link to="/">
            <Button variant="outline">হোমে ফিরুন</Button>
          </Link>
        </div>

        <Card>
          <CardContent className="pt-6">
            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  aria-label="ডাক্তারের নাম বা বিশেষজ্ঞতা দিয়ে খুঁজুন"
                  placeholder="ডাক্তারের নাম বা বিশেষজ্ঞতা লিখুন"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select
                aria-label="বিভাগ অনুযায়ী বাছাই করুন"
                value={filters.departmentId}
                onChange={(e) => setFilters((prev) => ({ ...prev, departmentId: e.target.value }))}
                className="sm:w-56"
              >
                <option value="">সব বিভাগ</option>
                {departmentOptions.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name} ({dept.code})
                  </option>
                ))}
              </Select>
              <Button type="submit" variant="secondary">
                খুঁজুন
              </Button>
              {(filters.search || filters.departmentId) && (
                <Button type="button" variant="ghost" onClick={handleResetFilters}>
                  <RotateCcw className="h-4 w-4" />
                  মুছুন
                </Button>
              )}
            </form>
          </CardContent>
        </Card>

        {error && (
          <Alert tone="rose" className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={fetchPublicDoctors}>
              <RefreshCw className="h-3.5 w-3.5" />
              আবার চেষ্টা করুন
            </Button>
          </Alert>
        )}

        {loading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              ডাক্তারদের তথ্য আনা হচ্ছে…
            </CardContent>
          </Card>
        ) : doctors.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              এই খোঁজের সঙ্গে মেলে এমন ডাক্তার পাওয়া যায়নি।
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {doctors.map((doctor) => {
              const scheduleLines = formatScheduleSummary(doctor.weeklySchedule);
              return (
                <Card key={doctor.id} className="flex flex-col justify-between">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      {doctor.avatarUrl ? (
                        <img
                          src={doctor.avatarUrl}
                          alt={doctor.fullName}
                          className="h-12 w-12 rounded-xl border border-emerald-100 object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                          <Stethoscope className="h-5 w-5" />
                        </div>
                      )}
                      {doctor.department && (
                        <Badge tone="emerald">
                          <Building2 className="mr-1 h-3 w-3" />
                          {doctor.department.name}
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="mt-3 text-lg">{doctor.fullName}</CardTitle>
                    <CardDescription className="font-medium text-emerald-800">
                      {doctor.specialization}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-3 text-sm">
                    {doctor.qualification && (
                      <p className="text-xs font-medium text-slate-700">{doctor.qualification}</p>
                    )}
                    {doctor.bio && <p className="text-slate-600">{doctor.bio}</p>}

                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      <span>পরামর্শের সময় {doctor.slotDurationMinutes} মিনিট</span>
                    </div>

                    <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <CalendarClock className="h-3.5 w-3.5 text-emerald-700" />
                        সাপ্তাহিক সময়সূচি
                      </p>
                      <ul className="space-y-0.5 text-xs text-slate-600">
                        {scheduleLines.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                    </div>
                  </CardContent>
                  <div className="space-y-2 px-6 pb-5">
                    <Link
                      to={`/doctors/${doctor.id}`}
                      className="inline-flex min-h-9 w-full items-center justify-center rounded-lg border border-emerald-200 bg-white px-4 py-1.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-50"
                    >
                      প্রোফাইল দেখুন
                    </Link>
                    {(!isAuthenticated || user?.role === ROLES.PATIENT) && (
                      <Link
                        to={isAuthenticated ? '/app/patient/appointments' : '/login'}
                        state={{
                          from: '/app/patient/appointments',
                          doctorProfileId: doctor.id,
                        }}
                        className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                      >
                        {isAuthenticated ? 'এই ডাক্তারের সময় বেছে নিন' : 'সাইন ইন করে সময় বেছে নিন'}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>
      <PublicFooter settings={settings} />
    </div>
  );
}
