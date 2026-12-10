import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Calendar, CalendarClock, Eye, Plus, RefreshCw, XCircle } from 'lucide-react';
import { aiApi } from '@/services/aiApi';
import { appointmentApi } from '@/services/appointmentApi';
import { doctorApi } from '@/services/doctorApi';
import { AppShell } from '@/components/layout/AppShell';
import { AiAssistPanel } from '@/components/ai/AiAssistPanel';
import {
  AppointmentSlotPicker,
  getTodayDateString,
} from '@/components/appointments/AppointmentSlotPicker';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const VISIT_TYPE_OPTIONS = [
  { value: 'new_consultation', label: 'নতুন পরামর্শ' },
  { value: 'follow_up', label: 'ফলো-আপ' },
  { value: 'routine_checkup', label: 'নিয়মিত স্বাস্থ্য পরীক্ষা' },
  { value: 'emergency', label: 'জরুরি' },
];

const STATUS_TONES = {
  Scheduled: 'blue',
  Checked_In: 'amber',
  In_Triage: 'amber',
  Ready_For_Doctor: 'emerald',
  In_Consultation: 'blue',
  Completed: 'emerald',
  Cancelled: 'rose',
  No_Show: 'slate',
};
const STATUS_LABELS = {
  Scheduled: 'নির্ধারিত',
  Checked_In: 'উপস্থিত',
  In_Triage: 'প্রাথমিক পরীক্ষা',
  Ready_For_Doctor: 'ডাক্তারের অপেক্ষায়',
  In_Consultation: 'পরামর্শ চলছে',
  Completed: 'সম্পন্ন',
  Cancelled: 'বাতিল',
  No_Show: 'অনুপস্থিত',
};

function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('bn-BD', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getAppointmentError(error, fallback) {
  if (error.status === 409) return 'নির্বাচিত সময়টি আর উপলভ্য নেই। নতুন সময় বেছে আবার চেষ্টা করুন।';
  if (error.status === 403) return 'এই কাজটি করার অনুমতি নেই।';
  if (error.status === 429) return 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
  if (!error.status) return 'সার্ভারের সঙ্গে যোগাযোগ করা যাচ্ছে না। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
  return fallback;
}

export function PatientAppointmentsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const requestedDoctorProfileId = location.state?.doctorProfileId || '';
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [bookOpen, setBookOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [detailTarget, setDetailTarget] = useState(null);
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [slotRefreshKey, setSlotRefreshKey] = useState(0);
  const [aiSymptoms, setAiSymptoms] = useState('');
  const [aiSeverity, setAiSeverity] = useState('moderate');

  const [bookForm, setBookForm] = useState({
    doctorProfileId: '',
    date: getTodayDateString(),
    scheduledStart: '',
    visitType: 'new_consultation',
    reason: '',
  });

  const [rescheduleForm, setRescheduleForm] = useState({
    doctorProfileId: '',
    date: getTodayDateString(),
    scheduledStart: '',
    reason: '',
  });

  const [cancellationReason, setCancellationReason] = useState('');

  const fetchMyAppointments = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await appointmentApi.getAppointments({ limit: 50 });
      setAppointments(res.data?.appointments || []);
    } catch (err) {
      setPageError(getAppointmentError(err, 'আপনার অ্যাপয়েন্টমেন্ট আনা যায়নি। আবার চেষ্টা করুন।'));
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchDoctors = useCallback(async () => {
    try {
      const res = await doctorApi.getDoctors({ limit: 100 });
      setDoctors(res.data?.doctors || []);
    } catch {
      setPageError('ডাক্তারের তালিকা আনা যায়নি। পরে আবার চেষ্টা করুন।');
    }
  }, []);

  useEffect(() => {
    fetchMyAppointments();
    fetchDoctors();
  }, [fetchMyAppointments, fetchDoctors]);

  useEffect(() => {
    if (!requestedDoctorProfileId || !doctors.length) return;
    const doctorExists = doctors.some((doctor) => doctor.id === requestedDoctorProfileId);
    if (!doctorExists) return;
    setBookForm({
      doctorProfileId: requestedDoctorProfileId,
      date: getTodayDateString(),
      scheduledStart: '',
      visitType: 'new_consultation',
      reason: '',
    });
    setBookOpen(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [doctors, location.pathname, navigate, requestedDoctorProfileId]);

  useEffect(() => {
    if (!bookOpen || bookForm.doctorProfileId || doctors.length === 0) return;
    setBookForm((previous) =>
      previous.doctorProfileId
        ? previous
        : { ...previous, doctorProfileId: doctors[0].id }
    );
  }, [bookForm.doctorProfileId, bookOpen, doctors]);

  function openBookModal(doctorProfileId = '') {
    setModalError('');
    setBookForm({
      doctorProfileId: doctorProfileId || doctors[0]?.id || '',
      date: getTodayDateString(),
      scheduledStart: '',
      visitType: 'new_consultation',
      reason: '',
    });
    setBookOpen(true);
  }

  function openRescheduleModal(appointment) {
    const matchedProfile = doctors.find((d) => d.userId === appointment.doctorId);
    setModalError('');
    setRescheduleTarget(appointment);
    setRescheduleForm({
      doctorProfileId: matchedProfile?.id || '',
      date: getTodayDateString(),
      scheduledStart: '',
      reason: appointment.reason || '',
    });
  }

  async function handleBookSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setModalError('');

    if (!bookForm.doctorProfileId) {
      setModalError('একজন ডাক্তার নির্বাচন করুন।');
      return;
    }
    if (!bookForm.scheduledStart) {
      setModalError('উপলভ্য সময় থেকে একটি স্লট নির্বাচন করুন।');
      return;
    }

    setSubmitting(true);
    try {
      // Patient booking never sends patientId or scheduledEnd; server derives both
      const res = await appointmentApi.createAppointment({
        doctorProfileId: bookForm.doctorProfileId,
        scheduledStart: bookForm.scheduledStart,
        visitType: bookForm.visitType,
        ...(bookForm.reason.trim() ? { reason: bookForm.reason.trim() } : {}),
      });
      setBookOpen(false);
      setFeedback(`আপনার অ্যাপয়েন্টমেন্ট ${res.data?.appointment?.appointmentNo || ''} নিশ্চিত হয়েছে।`);
      await fetchMyAppointments();
    } catch (err) {
      setModalError(getAppointmentError(err, 'অ্যাপয়েন্টমেন্ট বুক করা যায়নি। আবার চেষ্টা করুন।'));
      if (err.status === 409) {
        setBookForm((prev) => ({ ...prev, scheduledStart: '' }));
        setSlotRefreshKey((k) => k + 1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRescheduleSubmit(event) {
    event.preventDefault();
    if (submitting || !rescheduleTarget) return;
    setModalError('');

    if (!rescheduleForm.scheduledStart) {
      setModalError('নতুন উপলভ্য সময় নির্বাচন করুন।');
      return;
    }

    setSubmitting(true);
    try {
      await appointmentApi.rescheduleAppointment(rescheduleTarget.id, {
        scheduledStart: rescheduleForm.scheduledStart,
        ...(rescheduleForm.reason.trim() ? { reason: rescheduleForm.reason.trim() } : {}),
      });
      setFeedback(`অ্যাপয়েন্টমেন্ট ${rescheduleTarget.appointmentNo} পুনর্নির্ধারণ করা হয়েছে।`);
      setRescheduleTarget(null);
      await fetchMyAppointments();
    } catch (err) {
      setModalError(getAppointmentError(err, 'সময় পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।'));
      if (err.status === 409) {
        setRescheduleForm((prev) => ({ ...prev, scheduledStart: '' }));
        setSlotRefreshKey((k) => k + 1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelSubmit(event) {
    event.preventDefault();
    if (submitting || !cancelTarget) return;
    setModalError('');

    if (!cancellationReason.trim()) {
      setModalError('বাতিলের কারণ লিখুন।');
      return;
    }

    setSubmitting(true);
    try {
      await appointmentApi.updateAppointmentStatus(cancelTarget.id, {
        status: 'Cancelled',
        cancellationReason: cancellationReason.trim(),
      });
      setFeedback(`অ্যাপয়েন্টমেন্ট ${cancelTarget.appointmentNo} বাতিল করা হয়েছে।`);
      setCancelTarget(null);
      setCancellationReason('');
      await fetchMyAppointments();
    } catch (err) {
      setModalError(getAppointmentError(err, 'অ্যাপয়েন্টমেন্ট বাতিল করা যায়নি। আবার চেষ্টা করুন।'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              আমার অ্যাপয়েন্টমেন্ট
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              নতুন সাক্ষাতের সময় নিন, আগের বুকিং দেখুন এবং প্রযোজ্য হলে সময় পরিবর্তন বা বাতিল করুন।
            </p>
          </div>
          <Button onClick={() => openBookModal()}>
            <Plus className="h-4 w-4" />
            অ্যাপয়েন্টমেন্ট নিন
          </Button>
        </div>

        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        {pageError && (
          <Alert tone="rose" className="flex flex-wrap items-center justify-between gap-3">
            <span>{pageError}</span>
            <Button size="sm" variant="outline" onClick={fetchMyAppointments}>
              <RefreshCw className="h-3.5 w-3.5" />
              আবার চেষ্টা করুন
            </Button>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-emerald-700" />
              অ্যাপয়েন্টমেন্টের তালিকা
            </CardTitle>
            <CardDescription>এখানে শুধু আপনার নিজের অ্যাপয়েন্টমেন্ট দেখানো হয়।</CardDescription>
          </CardHeader>

          <CardContent>
            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">
                অ্যাপয়েন্টমেন্ট আনা হচ্ছে…
              </p>
            ) : appointments.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                এখনো কোনো অ্যাপয়েন্টমেন্ট নেই। নতুন সাক্ষাতের সময় নিতে উপরের বোতামটি চাপুন।
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-3 pr-4 font-semibold">অ্যাপয়েন্টমেন্ট নম্বর</th>
                      <th className="py-3 pr-4 font-semibold">তারিখ ও সময়</th>
                      <th className="py-3 pr-4 font-semibold">ডাক্তার</th>
                      <th className="py-3 pr-4 font-semibold">বিভাগ</th>
                      <th className="py-3 pr-4 font-semibold">সাক্ষাতের ধরন</th>
                      <th className="py-3 pr-4 font-semibold">অবস্থা</th>
                      <th className="py-3 text-right font-semibold">কাজ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {appointments.map((apt) => {
                      const canModify =
                        apt.status === 'Scheduled' &&
                        new Date(apt.scheduledStart).getTime() > Date.now();
                      return (
                        <tr key={apt.id} className="hover:bg-slate-50/70">
                          <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-900">
                            {apt.appointmentNo}
                          </td>
                          <td className="py-3 pr-4 text-slate-700">
                            {formatDateTime(apt.scheduledStart)}
                          </td>
                          <td className="py-3 pr-4 font-medium text-slate-900">
                            {apt.doctor?.fullName || '—'}
                          </td>
                          <td className="py-3 pr-4 text-slate-700">
                            {apt.department ? `${apt.department.name} (${apt.department.code})` : '—'}
                          </td>
                          <td className="py-3 pr-4 text-slate-600">
                            {VISIT_TYPE_OPTIONS.find((v) => v.value === apt.visitType)?.label ||
                              apt.visitType}
                          </td>
                          <td className="py-3 pr-4">
                            <Badge tone={STATUS_TONES[apt.status] || 'slate'}>
                              {STATUS_LABELS[apt.status] || apt.status}
                            </Badge>
                          </td>
                          <td className="py-3 text-right">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setDetailTarget(apt)}
                              >
                                <Eye className="h-3.5 w-3.5" />
                                বিস্তারিত
                              </Button>
                              {canModify && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openRescheduleModal(apt)}
                                >
                                  সময় পরিবর্তন
                                </Button>
                              )}
                              {apt.status === 'Scheduled' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setModalError('');
                                    setCancellationReason('');
                                    setCancelTarget(apt);
                                  }}
                                >
                                  <XCircle className="h-3.5 w-3.5 text-rose-600" />
                                  বাতিল
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Patient Book Appointment Modal */}
      <Modal
        open={bookOpen}
        onClose={() => !submitting && setBookOpen(false)}
        title="অ্যাপয়েন্টমেন্ট বুক করুন"
      >
        <form onSubmit={handleBookSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <AppointmentSlotPicker
            idPrefix="patient-book"
            doctors={doctors}
            selectedDoctorProfileId={bookForm.doctorProfileId}
            onDoctorChange={(val) => setBookForm((prev) => ({ ...prev, doctorProfileId: val }))}
            selectedDate={bookForm.date}
            onDateChange={(val) => setBookForm((prev) => ({ ...prev, date: val }))}
            selectedSlotStart={bookForm.scheduledStart}
            onSelectSlot={(val) => setBookForm((prev) => ({ ...prev, scheduledStart: val }))}
            refreshKey={slotRefreshKey}
          />

          {bookForm.scheduledStart && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="font-semibold text-emerald-950">বুকিং নিশ্চিত করার আগে যাচাই করুন</p>
              <p className="mt-2 text-sm text-emerald-900">
                ডাক্তার: {doctors.find((doctor) => doctor.id === bookForm.doctorProfileId)?.fullName || '—'}
              </p>
              <p className="mt-1 text-sm text-emerald-900">
                তারিখ ও সময়: {formatDateTime(bookForm.scheduledStart)}
              </p>
            </div>
          )}

          <div>
            <Label htmlFor="patient-visit-type">সাক্ষাতের ধরন</Label>
            <Select
              id="patient-visit-type"
              value={bookForm.visitType}
              onChange={(e) => setBookForm((prev) => ({ ...prev, visitType: e.target.value }))}
            >
              {VISIT_TYPE_OPTIONS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="patient-book-reason">সাক্ষাতের কারণ <span className="font-normal text-slate-500">(ঐচ্ছিক)</span></Label>
            <Input
              id="patient-book-reason"
              placeholder="সমস্যা বা সাক্ষাতের কারণ সংক্ষেপে লিখুন"
              maxLength={300}
              value={bookForm.reason}
              onChange={(e) => setBookForm((prev) => ({ ...prev, reason: e.target.value }))}
            />
          </div>

          <AiAssistPanel
            title="লক্ষণ সাজাতে সহায়তা"
            description="আপনার লেখা লক্ষণ গুছিয়ে নিতে সাহায্য করুন। এটি রোগ নির্ণয় নয়।"
            buttonLabel="লক্ষণ সাজাতে সাহায্য নিন"
            isNonDiagnostic
            disabled={aiSymptoms.trim().length < 10}
            disabledReason="সহায়তা চালু করতে নিচে কমপক্ষে ১০ অক্ষরে লক্ষণ লিখুন।"
            onInvoke={() =>
              aiApi.assistAppointment({
                symptoms: aiSymptoms.trim(),
                preferredDate: bookForm.date || undefined,
                severity: aiSeverity,
              })
            }
            onResultReady={(data) => {
              if (data?.structuredReason && !bookForm.reason.trim()) {
                setBookForm((prev) => ({
                  ...prev,
                  reason: data.structuredReason.slice(0, 300),
                }));
              }
            }}
          >
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Label htmlFor="patient-ai-symptoms">লক্ষণ লিখুন (১০–১০০০ অক্ষর)</Label>
                <Input
                  id="patient-ai-symptoms"
                  placeholder="যেমন: দুই দিন ধরে বুকে হালকা চাপ অনুভব করছি"
                  value={aiSymptoms}
                  onChange={(e) => setAiSymptoms(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="patient-ai-severity">তীব্রতা</Label>
                <Select
                  id="patient-ai-severity"
                  value={aiSeverity}
                  onChange={(e) => setAiSeverity(e.target.value)}
                >
                  <option value="mild">কম</option>
                  <option value="moderate">মাঝারি</option>
                  <option value="severe">বেশি</option>
                </Select>
              </div>
            </div>
          </AiAssistPanel>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setBookOpen(false)}
            >
              বন্ধ করুন
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'বুকিং হচ্ছে…' : 'অ্যাপয়েন্টমেন্ট নিশ্চিত করুন'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => !submitting && setRescheduleTarget(null)}
        title={`সময় পরিবর্তন ${rescheduleTarget?.appointmentNo || ''}`}
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <AppointmentSlotPicker
            idPrefix="patient-reschedule"
            doctors={doctors}
            doctorDisabled
            selectedDoctorProfileId={rescheduleForm.doctorProfileId}
            onDoctorChange={(val) =>
              setRescheduleForm((prev) => ({ ...prev, doctorProfileId: val }))
            }
            selectedDate={rescheduleForm.date}
            onDateChange={(val) => setRescheduleForm((prev) => ({ ...prev, date: val }))}
            selectedSlotStart={rescheduleForm.scheduledStart}
            onSelectSlot={(val) =>
              setRescheduleForm((prev) => ({ ...prev, scheduledStart: val }))
            }
            refreshKey={slotRefreshKey}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setRescheduleTarget(null)}
            >
              বন্ধ করুন
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'সংরক্ষণ হচ্ছে…' : 'নতুন সময় সংরক্ষণ করুন'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => !submitting && setCancelTarget(null)}
        title={`অ্যাপয়েন্টমেন্ট বাতিল ${cancelTarget?.appointmentNo || ''}`}
      >
        <form onSubmit={handleCancelSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}
          <div>
            <Label htmlFor="patient-cancel-reason">বাতিলের কারণ</Label>
            <Input
              id="patient-cancel-reason"
              placeholder="বাতিলের কারণ লিখুন"
              maxLength={300}
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setCancelTarget(null)}
            >
              অ্যাপয়েন্টমেন্ট রাখুন
            </Button>
            <Button type="submit" variant="destructive" disabled={submitting}>
              {submitting ? 'বাতিল হচ্ছে…' : 'বাতিল নিশ্চিত করুন'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`অ্যাপয়েন্টমেন্ট ${detailTarget?.appointmentNo || ''}`}
      >
        {detailTarget && (
          <div className="space-y-2 text-sm">
            <div className="flex justify-between border-b border-slate-100 py-1.5">
              <span className="text-slate-500">ডাক্তার</span>
              <span className="font-medium text-slate-900">{detailTarget.doctor?.fullName}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 py-1.5">
              <span className="text-slate-500">বিভাগ</span>
              <span className="text-slate-900">
                {detailTarget.department?.name} ({detailTarget.department?.code})
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 py-1.5">
              <span className="text-slate-500">নির্ধারিত সময়</span>
              <span className="flex items-center gap-1 text-slate-900">
                <CalendarClock className="h-3.5 w-3.5 text-emerald-700" />
                {formatDateTime(detailTarget.scheduledStart)}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 py-1.5">
              <span className="text-slate-500">অবস্থা</span>
              <Badge tone={STATUS_TONES[detailTarget.status] || 'slate'}>
                {STATUS_LABELS[detailTarget.status] || detailTarget.status}
              </Badge>
            </div>
            {detailTarget.reason && (
              <div className="pt-1">
                <p className="text-xs font-medium text-slate-500">কারণ</p>
                <p className="mt-0.5 text-slate-800">{detailTarget.reason}</p>
              </div>
            )}
            {detailTarget.cancellationReason && (
              <div className="pt-1">
                <p className="text-xs font-medium text-rose-600">বাতিলের কারণ</p>
                <p className="mt-0.5 text-slate-800">{detailTarget.cancellationReason}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
