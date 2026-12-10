import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Eye,
  HeartPulse,
  Plus,
  RefreshCw,
  RotateCcw,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { aiApi } from '@/services/aiApi';
import { appointmentApi } from '@/services/appointmentApi';
import { doctorApi } from '@/services/doctorApi';
import { patientApi } from '@/services/patientApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { AiAssistPanel } from '@/components/ai/AiAssistPanel';
import {
  AppointmentSlotPicker,
  getTodayDateString,
} from '@/components/appointments/AppointmentSlotPicker';
import { VitalsCaptureModal } from '@/components/medical/VitalsCaptureModal';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const STATUS_OPTIONS = [
  'Scheduled',
  'Checked_In',
  'In_Triage',
  'Ready_For_Doctor',
  'In_Consultation',
  'Completed',
  'Cancelled',
  'No_Show',
];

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
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatVisitType(value) {
  return VISIT_TYPE_OPTIONS.find((v) => v.value === value)?.label || value || '—';
}

export function AppointmentsPage() {
  const { user } = useAuth();
  const role = user?.role;
  const isReceptionist = role === ROLES.RECEPTIONIST;
  const isNurse = role === ROLES.NURSE;
  const isDoctor = role === ROLES.DOCTOR;
  const isSuperAdmin = role === ROLES.SUPER_ADMIN;

  const [appointments, setAppointments] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);

  const [filters, setFilters] = useState({
    status: '',
    date: '',
    doctorProfileId: '',
    page: 1,
  });

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Modal states
  const [bookOpen, setBookOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [detailTarget, setDetailTarget] = useState(null);
  const [vitalsTarget, setVitalsTarget] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [aiSymptoms, setAiSymptoms] = useState('');
  const [aiSeverity, setAiSeverity] = useState('moderate');
  const [slotRefreshKey, setSlotRefreshKey] = useState(0);

  const [bookForm, setBookForm] = useState({
    patientId: '',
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

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await appointmentApi.getAppointments({
        status: filters.status,
        date: filters.date,
        doctorProfileId: !isDoctor ? filters.doctorProfileId : '',
        page: filters.page,
        limit: 20,
      });
      setAppointments(res.data?.appointments || []);
      setMeta({
        page: res.meta?.page ?? 1,
        limit: res.meta?.limit ?? 20,
        total: res.meta?.total ?? 0,
        totalPages: res.meta?.totalPages ?? 1,
      });
    } catch (err) {
      setPageError(err.message || 'Failed to load appointments.');
    } finally {
      setLoading(false);
    }
  }, [filters, isDoctor]);

  const fetchCatalogs = useCallback(async () => {
    try {
      const requests = [doctorApi.getDoctors({ limit: 100 })];
      if (isReceptionist) {
        requests.push(patientApi.listPatients({ isActive: 'true', limit: 100 }));
      }
      const [docRes, patRes] = await Promise.all(requests);
      setDoctors(docRes.data?.doctors || []);
      if (patRes) {
        setPatients(patRes.data?.patients || []);
      }
    } catch {
      // Catalog fetch errors will surface cleanly if booking modal is opened
    }
  }, [isReceptionist]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  useEffect(() => {
    fetchCatalogs();
  }, [fetchCatalogs]);

  const pageTitle = useMemo(() => {
    if (isDoctor) return 'My Appointments';
    if (isNurse) return 'Triage Queue';
    if (isSuperAdmin) return 'Appointments Summary';
    return 'Appointments Management';
  }, [isDoctor, isNurse, isSuperAdmin]);

  const pageSubtitle = useMemo(() => {
    if (isDoctor) return 'Review your scheduled patients and manage consultation progression.';
    if (isNurse) return 'Track checked-in patients through triage and clinical readiness.';
    if (isSuperAdmin) return 'Read-only operational overview (clinical notes excluded).';
    return 'Book, check in, reschedule, and manage outpatient appointments.';
  }, [isDoctor, isNurse, isSuperAdmin]);

  function openBookModal() {
    setModalError('');
    setBookForm({
      patientId: patients[0]?.id || '',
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

  async function openDetailModal(appointment) {
    if (isSuperAdmin) return;
    setModalError('');
    setDetailTarget(appointment);
    setDetailLoading(true);
    try {
      const res = await appointmentApi.getAppointmentById(appointment.id);
      if (res.data?.appointment) {
        setDetailTarget(res.data.appointment);
      }
    } catch (err) {
      setModalError(err.message || 'Failed to load appointment details.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleBookSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setModalError('');

    if (!bookForm.patientId) {
      setModalError('Please select a patient.');
      return;
    }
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
      const res = await appointmentApi.createAppointment({
        patientId: bookForm.patientId,
        doctorProfileId: bookForm.doctorProfileId,
        scheduledStart: bookForm.scheduledStart,
        visitType: bookForm.visitType,
        ...(bookForm.reason.trim() ? { reason: bookForm.reason.trim() } : {}),
      });
      setBookOpen(false);
      setFeedback(`Booked appointment ${res.data?.appointment?.appointmentNo || ''}.`);
      await fetchAppointments();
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
      await fetchAppointments();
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

  async function handleDirectStatusTransition(appointment, nextStatus) {
    if (submitting) return;
    setPageError('');
    setFeedback('');
    setSubmitting(true);
    try {
      await appointmentApi.updateAppointmentStatus(appointment.id, { status: nextStatus });
      setFeedback(`Updated ${appointment.appointmentNo} to ${nextStatus.replace(/_/g, ' ')}.`);
      await fetchAppointments();
    } catch (err) {
      setPageError(err.message || 'Failed to update appointment status.');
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
      await fetchAppointments();
    } catch (err) {
      setModalError(err.message || 'Failed to cancel appointment.');
    } finally {
      setSubmitting(false);
    }
  }

  function renderRoleActions(appointment) {
    if (isSuperAdmin) {
      return <span className="text-xs text-slate-400">Read-only</span>;
    }

    return (
      <div className="flex flex-wrap justify-end gap-1.5">
        <Button size="sm" variant="outline" onClick={() => openDetailModal(appointment)}>
          <Eye className="h-3.5 w-3.5" />
          Details
        </Button>

        {isReceptionist && appointment.status === 'Scheduled' && (
          <>
            <Button
              size="sm"
              variant="secondary"
              disabled={submitting}
              onClick={() => handleDirectStatusTransition(appointment, 'Checked_In')}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Check In
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={submitting}
              onClick={() => openRescheduleModal(appointment)}
            >
              Reschedule
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={submitting}
              onClick={() => {
                setModalError('');
                setCancellationReason('');
                setCancelTarget(appointment);
              }}
            >
              <XCircle className="h-3.5 w-3.5 text-rose-600" />
              Cancel
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={submitting}
              onClick={() => handleDirectStatusTransition(appointment, 'No_Show')}
            >
              No-Show
            </Button>
          </>
        )}

        {isNurse &&
          ['Checked_In', 'In_Triage', 'Ready_For_Doctor', 'In_Consultation'].includes(
            appointment.status
          ) && (
            <Button
              size="sm"
              variant="outline"
              disabled={submitting}
              onClick={() => setVitalsTarget(appointment)}
            >
              <HeartPulse className="h-3.5 w-3.5 text-blue-600" />
              Record Vitals
            </Button>
          )}

        {isNurse && appointment.status === 'Checked_In' && (
          <Button
            size="sm"
            variant="secondary"
            disabled={submitting}
            onClick={() => handleDirectStatusTransition(appointment, 'In_Triage')}
          >
            Start Triage
          </Button>
        )}

        {isNurse && appointment.status === 'In_Triage' && (
          <Button
            size="sm"
            variant="primary"
            disabled={submitting}
            onClick={() => handleDirectStatusTransition(appointment, 'Ready_For_Doctor')}
          >
            Ready for Doctor
          </Button>
        )}

        {isDoctor && (
          <Link to={`/app/emr?patientId=${appointment.patientId}&appointmentId=${appointment.id}`}>
            <Button size="sm" variant="outline">
              Open EMR
            </Button>
          </Link>
        )}

        {isDoctor && appointment.status === 'Checked_In' && (
          <Button
            size="sm"
            variant="outline"
            disabled={submitting}
            onClick={() => handleDirectStatusTransition(appointment, 'Ready_For_Doctor')}
          >
            Mark Ready
          </Button>
        )}

        {isDoctor && appointment.status === 'Ready_For_Doctor' && (
          <Button
            size="sm"
            variant="primary"
            disabled={submitting}
            onClick={() => handleDirectStatusTransition(appointment, 'In_Consultation')}
          >
            <Stethoscope className="h-3.5 w-3.5" />
            Start Consultation
          </Button>
        )}

        {isDoctor && appointment.status === 'In_Consultation' && (
          <Button
            size="sm"
            variant="secondary"
            disabled={submitting}
            onClick={() => handleDirectStatusTransition(appointment, 'Completed')}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Complete
          </Button>
        )}
      </div>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">{pageTitle}</h1>
            <p className="mt-1 text-sm text-slate-600">{pageSubtitle}</p>
          </div>
          {isReceptionist && (
            <Button onClick={openBookModal}>
              <Plus className="h-4 w-4" />
              Book Appointment
            </Button>
          )}
        </div>

        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-blue-600" />
              Schedule &amp; Queue Filters
            </CardTitle>
            <CardDescription>
              Filter appointments by status, date, or doctor ({meta.total} total).
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Select
                aria-label="Filter by status"
                value={filters.status}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, status: e.target.value, page: 1 }))
                }
                className="sm:w-48"
              >
                <option value="">{isNurse ? 'Active Clinical Queue' : 'All Statuses'}</option>
                {STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>

              <Input
                aria-label="Filter by date"
                type="date"
                value={filters.date}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, date: e.target.value, page: 1 }))
                }
                className="sm:w-44"
              />

              {!isDoctor && (
                <Select
                  aria-label="Filter by doctor"
                  value={filters.doctorProfileId}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      doctorProfileId: e.target.value,
                      page: 1,
                    }))
                  }
                  className="sm:w-56"
                >
                  <option value="">All Doctors</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName}
                    </option>
                  ))}
                </Select>
              )}

              {(filters.status || filters.date || filters.doctorProfileId) && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() =>
                    setFilters({ status: '', date: '', doctorProfileId: '', page: 1 })
                  }
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </Button>
              )}
            </div>

            {pageError && (
              <Alert tone="rose" className="flex flex-wrap items-center justify-between gap-3">
                <span>{pageError}</span>
                <Button size="sm" variant="outline" onClick={fetchAppointments}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </Button>
              </Alert>
            )}

            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">Loading appointments...</p>
            ) : appointments.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No appointments found for the selected filters.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-3 pr-4 font-semibold">Appointment No.</th>
                      <th className="py-3 pr-4 font-semibold">Date &amp; Time</th>
                      <th className="py-3 pr-4 font-semibold">Patient</th>
                      <th className="py-3 pr-4 font-semibold">Doctor</th>
                      <th className="py-3 pr-4 font-semibold">Department</th>
                      <th className="py-3 pr-4 font-semibold">Visit Type</th>
                      <th className="py-3 pr-4 font-semibold">Status</th>
                      <th className="py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {appointments.map((apt) => (
                      <tr key={apt.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-900">
                          {apt.appointmentNo}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">
                          {formatDateTime(apt.scheduledStart)}
                        </td>
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {apt.patient?.fullName || '—'}
                          {apt.patient?.mrn && (
                            <span className="ml-1.5 font-mono text-xs text-slate-500">
                              ({apt.patient.mrn})
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">{apt.doctor?.fullName || '—'}</td>
                        <td className="py-3 pr-4 text-slate-700">
                          {apt.department ? `${apt.department.name} (${apt.department.code})` : '—'}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {formatVisitType(apt.visitType)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={STATUS_TONES[apt.status] || 'slate'}>
                            {apt.status.replace(/_/g, ' ')}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">{renderRoleActions(apt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {meta.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span>
                  Page {meta.page} of {meta.totalPages} ({meta.total} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={meta.page <= 1}
                    onClick={() =>
                      setFilters((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                    }
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={meta.page >= meta.totalPages}
                    onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Receptionist Book Appointment Modal */}
      <Modal
        open={bookOpen}
        onClose={() => !submitting && setBookOpen(false)}
        title="Book Appointment"
      >
        <form onSubmit={handleBookSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div>
            <Label htmlFor="book-patient">Patient</Label>
            <Select
              id="book-patient"
              value={bookForm.patientId}
              onChange={(e) => setBookForm((prev) => ({ ...prev, patientId: e.target.value }))}
            >
              <option value="">Select active patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.firstName} {p.lastName} ({p.mrn})
                </option>
              ))}
            </Select>
          </div>

          <AppointmentSlotPicker
            idPrefix="recep-book"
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
            <Label htmlFor="book-visit-type">Visit Type</Label>
            <Select
              id="book-visit-type"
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

          {isReceptionist && (
            <AiAssistPanel
              title="AI Appointment Assistant"
              description="Structure intake symptoms and suggest matching departments (non-diagnostic)."
              buttonLabel="Suggest Department & Reason"
              isNonDiagnostic
              disabled={aiSymptoms.trim().length < 10}
              disabledReason="Enter at least 10 characters of intake notes below to enable AI assistance."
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
                  <Label htmlFor="recep-ai-symptoms">Intake Symptoms (10–1000 chars)</Label>
                  <Input
                    id="recep-ai-symptoms"
                    placeholder="e.g. Patient reports recurring knee pain when walking..."
                    value={aiSymptoms}
                    onChange={(e) => setAiSymptoms(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="recep-ai-severity">Severity</Label>
                  <Select
                    id="recep-ai-severity"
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
          )}

          <div>
            <Label htmlFor="book-reason">Reason (Optional)</Label>
            <Input
              id="book-reason"
              placeholder="Brief reason for visit..."
              maxLength={300}
              value={bookForm.reason}
              onChange={(e) => setBookForm((prev) => ({ ...prev, reason: e.target.value }))}
            />
          </div>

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

      {/* Reschedule Appointment Modal */}
      <Modal
        open={Boolean(rescheduleTarget)}
        onClose={() => !submitting && setRescheduleTarget(null)}
        title={`Reschedule ${rescheduleTarget?.appointmentNo || ''}`}
      >
        <form onSubmit={handleRescheduleSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <AppointmentSlotPicker
            idPrefix="recep-reschedule"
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

          <div>
            <Label htmlFor="reschedule-reason">Reason (Optional)</Label>
            <Input
              id="reschedule-reason"
              maxLength={300}
              value={rescheduleForm.reason}
              onChange={(e) =>
                setRescheduleForm((prev) => ({ ...prev, reason: e.target.value }))
              }
            />
          </div>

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

      {/* Cancel Appointment Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => !submitting && setCancelTarget(null)}
        title={`Cancel ${cancelTarget?.appointmentNo || ''}`}
      >
        <form onSubmit={handleCancelSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}
          <div>
            <Label htmlFor="cancel-reason">Cancellation Reason</Label>
            <Input
              id="cancel-reason"
              placeholder="Provide reason for cancellation..."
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
            <Button type="submit" variant="destructive" disabled={submitting}>
              {submitting ? 'Cancelling...' : 'Confirm Cancel'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Appointment Details Modal (Non-Super Admin) */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Appointment ${detailTarget?.appointmentNo || ''}`}
      >
        <div className="space-y-3 text-sm">
          {modalError && <Alert tone="rose">{modalError}</Alert>}
          {detailLoading ? (
            <p className="text-slate-500">Loading details...</p>
          ) : (
            detailTarget && (
              <div className="space-y-2">
                <div className="flex justify-between border-b border-slate-100 py-1.5">
                  <span className="text-slate-500">Patient</span>
                  <span className="font-medium text-slate-900">
                    {detailTarget.patient?.fullName} ({detailTarget.patient?.mrn})
                  </span>
                </div>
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
                  <span className="text-slate-500">Visit Type</span>
                  <span className="text-slate-900">{formatVisitType(detailTarget.visitType)}</span>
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
            )
          )}
        </div>
      </Modal>

      <VitalsCaptureModal
        open={Boolean(vitalsTarget)}
        onClose={() => setVitalsTarget(null)}
        patientId={vitalsTarget?.patientId}
        patientLabel={vitalsTarget?.patient?.fullName || ''}
        appointmentId={vitalsTarget?.id || null}
        onSuccess={() => {
          setFeedback(
            `Recorded vital signs for ${vitalsTarget?.patient?.fullName || 'patient'}.`
          );
        }}
      />
    </AppShell>
  );
}
