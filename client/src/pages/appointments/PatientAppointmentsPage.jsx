import { useCallback, useEffect, useState } from 'react';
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
  { value: 'new_consultation', label: 'New Consultation' },
  { value: 'follow_up', label: 'Follow-Up' },
  { value: 'routine_checkup', label: 'Routine Checkup' },
  { value: 'emergency', label: 'Emergency' },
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

function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PatientAppointmentsPage() {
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
      setPageError(err.message || 'Failed to load your appointments.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchDoctors = useCallback(async () => {
    try {
      const res = await doctorApi.getDoctors({ limit: 100 });
      setDoctors(res.data?.doctors || []);
    } catch {
      // Handled gracefully if picker has no options
    }
  }, []);

  useEffect(() => {
    fetchMyAppointments();
    fetchDoctors();
  }, [fetchMyAppointments, fetchDoctors]);

  function openBookModal() {
    setModalError('');
    setBookForm({
      doctorProfileId: doctors[0]?.id || '',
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
      setModalError('Please select a doctor.');
      return;
    }
    if (!bookForm.scheduledStart) {
      setModalError('Please select an available time slot.');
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
      setFeedback(`Booked appointment ${res.data?.appointment?.appointmentNo || ''}.`);
      await fetchMyAppointments();
    } catch (err) {
      setModalError(err.message || 'Failed to book appointment.');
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
      setModalError('Please select a new available time slot.');
      return;
    }

    setSubmitting(true);
    try {
      await appointmentApi.rescheduleAppointment(rescheduleTarget.id, {
        scheduledStart: rescheduleForm.scheduledStart,
        ...(rescheduleForm.reason.trim() ? { reason: rescheduleForm.reason.trim() } : {}),
      });
      setFeedback(`Rescheduled appointment ${rescheduleTarget.appointmentNo}.`);
      setRescheduleTarget(null);
      await fetchMyAppointments();
    } catch (err) {
      setModalError(err.message || 'Failed to reschedule appointment.');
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
      setModalError('Cancellation reason is required.');
      return;
    }

    setSubmitting(true);
    try {
      await appointmentApi.updateAppointmentStatus(cancelTarget.id, {
        status: 'Cancelled',
        cancellationReason: cancellationReason.trim(),
      });
      setFeedback(`Cancelled appointment ${cancelTarget.appointmentNo}.`);
      setCancelTarget(null);
      setCancellationReason('');
      await fetchMyAppointments();
    } catch (err) {
      setModalError(err.message || 'Failed to cancel appointment.');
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
              My Appointments
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Book upcoming consultations, reschedule, or manage your scheduled visits.
            </p>
          </div>
          <Button onClick={openBookModal}>
            <Plus className="h-4 w-4" />
            Book Appointment
          </Button>
        </div>

        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        {pageError && (
          <Alert tone="rose" className="flex flex-wrap items-center justify-between gap-3">
            <span>{pageError}</span>
            <Button size="sm" variant="outline" onClick={fetchMyAppointments}>
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-blue-600" />
              Appointment History
            </CardTitle>
            <CardDescription>Only your own MediCare HMS appointments are shown.</CardDescription>
          </CardHeader>

          <CardContent>
            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Loading your appointments...
              </p>
            ) : appointments.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                You have no appointments yet. Click &ldquo;Book Appointment&rdquo; to schedule a
                visit.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-3 pr-4 font-semibold">Appointment No.</th>
                      <th className="py-3 pr-4 font-semibold">Date &amp; Time</th>
                      <th className="py-3 pr-4 font-semibold">Doctor</th>
                      <th className="py-3 pr-4 font-semibold">Department</th>
                      <th className="py-3 pr-4 font-semibold">Visit Type</th>
                      <th className="py-3 pr-4 font-semibold">Status</th>
                      <th className="py-3 text-right font-semibold">Actions</th>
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
                              {apt.status.replace(/_/g, ' ')}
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
                                Details
                              </Button>
                              {canModify && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openRescheduleModal(apt)}
                                >
                                  Reschedule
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
                                  Cancel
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
        title="Book Appointment"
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

          <div>
            <Label htmlFor="patient-visit-type">Visit Type</Label>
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
            <Label htmlFor="patient-book-reason">Reason (Optional)</Label>
            <Input
              id="patient-book-reason"
              placeholder="Briefly describe your symptoms or visit goal..."
              maxLength={300}
              value={bookForm.reason}
              onChange={(e) => setBookForm((prev) => ({ ...prev, reason: e.target.value }))}
            />
          </div>

          <AiAssistPanel
            title="AI Appointment Assistant"
            description="Organize symptoms and see suggested departments (booking aid only)."
            buttonLabel="Suggest Department & Reason"
            isNonDiagnostic
            disabled={aiSymptoms.trim().length < 10}
            disabledReason="Enter at least 10 characters of symptoms below to enable AI guidance."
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
                <Label htmlFor="patient-ai-symptoms">Describe Symptoms (10–1000 chars)</Label>
                <Input
                  id="patient-ai-symptoms"
                  placeholder="e.g. Persistent mild chest tightness for two days..."
                  value={aiSymptoms}
                  onChange={(e) => setAiSymptoms(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="patient-ai-severity">Severity</Label>
                <Select
                  id="patient-ai-severity"
                  value={aiSeverity}
                  onChange={(e) => setAiSeverity(e.target.value)}
                >
                  <option value="mild">Mild</option>
                  <option value="moderate">Moderate</option>
                  <option value="severe">Severe</option>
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
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Booking...' : 'Confirm Booking'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => !submitting && setRescheduleTarget(null)}
        title={`Reschedule ${rescheduleTarget?.appointmentNo || ''}`}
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
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save New Slot'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => !submitting && setCancelTarget(null)}
        title={`Cancel ${cancelTarget?.appointmentNo || ''}`}
      >
        <form onSubmit={handleCancelSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}
          <div>
            <Label htmlFor="patient-cancel-reason">Cancellation Reason</Label>
            <Input
              id="patient-cancel-reason"
              placeholder="Please provide a reason for cancelling..."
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
              Keep Appointment
            </Button>
            <Button type="submit" variant="danger" disabled={submitting}>
              {submitting ? 'Cancelling...' : 'Confirm Cancel'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Appointment ${detailTarget?.appointmentNo || ''}`}
      >
        {detailTarget && (
          <div className="space-y-2 text-sm">
            <div className="flex justify-between border-b border-slate-100 py-1.5">
              <span className="text-slate-500">Doctor</span>
              <span className="font-medium text-slate-900">{detailTarget.doctor?.fullName}</span>
            </div>
            <div className="flex justify-between border-b border-slate-100 py-1.5">
              <span className="text-slate-500">Department</span>
              <span className="text-slate-900">
                {detailTarget.department?.name} ({detailTarget.department?.code})
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 py-1.5">
              <span className="text-slate-500">Scheduled Time</span>
              <span className="flex items-center gap-1 text-slate-900">
                <CalendarClock className="h-3.5 w-3.5 text-blue-600" />
                {formatDateTime(detailTarget.scheduledStart)}
              </span>
            </div>
            <div className="flex justify-between border-b border-slate-100 py-1.5">
              <span className="text-slate-500">Status</span>
              <Badge tone={STATUS_TONES[detailTarget.status] || 'slate'}>
                {detailTarget.status.replace(/_/g, ' ')}
              </Badge>
            </div>
            {detailTarget.reason && (
              <div className="pt-1">
                <p className="text-xs font-medium text-slate-500">Reason</p>
                <p className="mt-0.5 text-slate-800">{detailTarget.reason}</p>
              </div>
            )}
            {detailTarget.cancellationReason && (
              <div className="pt-1">
                <p className="text-xs font-medium text-rose-600">Cancellation Reason</p>
                <p className="mt-0.5 text-slate-800">{detailTarget.cancellationReason}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
