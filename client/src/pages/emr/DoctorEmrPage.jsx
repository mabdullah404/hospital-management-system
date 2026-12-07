import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ClipboardPlus,
  Edit2,
  FileCheck2,
  FlaskConical,
  HeartPulse,
  Lock,
  Pill,
  Plus,
  RefreshCw,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { aiApi } from '@/services/aiApi';
import { appointmentApi } from '@/services/appointmentApi';
import { labApi } from '@/services/labApi';
import { medicalRecordsApi } from '@/services/medicalRecordsApi';
import { patientApi } from '@/services/patientApi';
import { serviceCatalogApi } from '@/services/serviceCatalogApi';
import { AppShell } from '@/components/layout/AppShell';
import { AiAssistPanel } from '@/components/ai/AiAssistPanel';
import { LabOrderModal } from '@/components/labs/LabOrderModal';
import { VitalsCaptureModal } from '@/components/medical/VitalsCaptureModal';
import { PrescriptionFormModal } from '@/components/prescriptions/PrescriptionFormModal';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const ACTIVE_CARE_STATUSES = new Set([
  'Scheduled',
  'Checked_In',
  'In_Triage',
  'Ready_For_Doctor',
  'In_Consultation',
]);

const COMPLETABLE_APPOINTMENT_STATUSES = new Set(['Ready_For_Doctor', 'In_Consultation']);

const ENCOUNTER_TYPES = [
  { value: 'outpatient', label: 'Outpatient Consultation' },
  { value: 'inpatient_round', label: 'Inpatient Round' },
  { value: 'discharge_summary', label: 'Discharge Summary' },
];

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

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

async function fetchAllPages(fetchPage, extractList) {
  const all = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && page <= 20) {
    const res = await fetchPage(page);
    const items = extractList(res) || [];
    all.push(...items);
    totalPages = res.meta?.totalPages || 1;
    page += 1;
  }

  return all;
}

export function DoctorEmrPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialPatientId = searchParams.get('patientId') || '';
  const initialAppointmentId = searchParams.get('appointmentId') || '';

  const [authorizedPatients, setAuthorizedPatients] = useState([]);
  const [activeAppointments, setActiveAppointments] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState(initialPatientId);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState(initialAppointmentId);

  const [emr, setEmr] = useState(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [emrLoading, setEmrLoading] = useState(false);
  const [pageError, setPageError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Encounter editor/viewer states
  const [editorMode, setEditorMode] = useState('create'); // 'create' | 'edit' | 'view'
  const [activeEncounter, setActiveEncounter] = useState(null);
  const [encounterForm, setEncounterForm] = useState({
    encounterType: 'outpatient',
    chiefComplaint: '',
    clinicalNotes: '',
    diagnosis: '',
    careInstructions: '',
  });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Finalize confirmation modal
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const [completeAppointment, setCompleteAppointment] = useState(false);

  // Addendum form
  const [addendumNote, setAddendumNote] = useState('');

  // Vitals modal
  const [vitalsOpen, setVitalsOpen] = useState(false);

  // Prescription modal
  const [rxModalOpen, setRxModalOpen] = useState(false);
  const [editingRx, setEditingRx] = useState(null);

  // Lab order modal
  const [labModalOpen, setLabModalOpen] = useState(false);
  const [labServices, setLabServices] = useState([]);

  useEffect(() => {
    serviceCatalogApi
      .getServices({ category: 'laboratory', isActive: 'true', limit: 100 })
      .then((res) => setLabServices(res.data?.services || []))
      .catch(() => {});
  }, []);

  const loadAuthorizedCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [allAppointments, allPatients] = await Promise.all([
        fetchAllPages(
          (page) => appointmentApi.getAppointments({ page, limit: 100 }),
          (res) => res.data?.appointments
        ),
        fetchAllPages(
          (page) => patientApi.listPatients({ page, limit: 100 }),
          (res) => res.data?.patients
        ),
      ]);

      const activeAppts = allAppointments.filter((a) => ACTIVE_CARE_STATUSES.has(a.status));
      setActiveAppointments(activeAppts);

      const patientMap = new Map();
      for (const appt of activeAppts) {
        if (appt.patientId && !patientMap.has(appt.patientId)) {
          patientMap.set(appt.patientId, {
            id: appt.patientId,
            mrn: appt.patient?.mrn || '',
            fullName: appt.patient?.fullName || 'Authorized Patient',
          });
        }
      }

      for (const pat of allPatients) {
        const isAssigned = (pat.assignedClinicianIds || []).some(
          (cid) => String(cid) === String(user?.id)
        );
        if (isAssigned && !patientMap.has(pat.id)) {
          patientMap.set(pat.id, {
            id: pat.id,
            mrn: pat.mrn || '',
            fullName: `${pat.firstName || ''} ${pat.lastName || ''}`.trim(),
          });
        }
      }

      const list = Array.from(patientMap.values());
      setAuthorizedPatients(list);

      if (!initialPatientId && list.length > 0) {
        setSelectedPatientId((prev) => prev || list[0].id);
      }
    } catch (err) {
      setPageError(err.message || 'Failed to load authorized patient scope.');
    } finally {
      setCatalogLoading(false);
    }
  }, [initialPatientId, user?.id]);

  const loadEmr = useCallback(async (patientId) => {
    if (!patientId) {
      setEmr(null);
      return;
    }
    setEmrLoading(true);
    setPageError('');
    try {
      const res = await medicalRecordsApi.getPatientEmr(patientId);
      setEmr(res.data || null);
    } catch (err) {
      setEmr(null);
      setPageError(err.message || 'Unable to load patient EMR.');
    } finally {
      setEmrLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuthorizedCatalog();
  }, [loadAuthorizedCatalog]);

  useEffect(() => {
    if (selectedPatientId) {
      loadEmr(selectedPatientId);
    } else {
      setEmr(null);
    }
  }, [selectedPatientId, loadEmr]);

  const patientActiveAppointments = useMemo(
    () => activeAppointments.filter((a) => a.patientId === selectedPatientId),
    [activeAppointments, selectedPatientId]
  );

  const selectedLinkedAppointment = useMemo(() => {
    const apptId =
      editorMode === 'create'
        ? selectedAppointmentId
        : activeEncounter?.appointmentId || selectedAppointmentId;
    if (!apptId) return null;
    return activeAppointments.find((a) => a.id === apptId) || null;
  }, [activeAppointments, activeEncounter?.appointmentId, editorMode, selectedAppointmentId]);

  const canCompleteLinkedAppointment = Boolean(
    selectedLinkedAppointment &&
      COMPLETABLE_APPOINTMENT_STATUSES.has(selectedLinkedAppointment.status)
  );

  function startNewDraft() {
    setEditorMode('create');
    setActiveEncounter(null);
    setFormError('');
    setEncounterForm({
      encounterType: 'outpatient',
      chiefComplaint: '',
      clinicalNotes: '',
      diagnosis: '',
      careInstructions: '',
    });
  }

  function openEncounter(encounter) {
    setFormError('');
    setAddendumNote('');
    setActiveEncounter(encounter);
    if (encounter.status === 'Draft' && encounter.doctorId === user?.id) {
      setEditorMode('edit');
      setEncounterForm({
        encounterType: encounter.encounterType,
        chiefComplaint: encounter.chiefComplaint || '',
        clinicalNotes: encounter.clinicalNotes || '',
        diagnosis: encounter.diagnosis || '',
        careInstructions: encounter.careInstructions || '',
      });
    } else {
      setEditorMode('view');
    }
  }

  async function handleSaveEncounter(event) {
    event.preventDefault();
    if (submitting || !selectedPatientId) return;
    setFormError('');
    setFeedback('');

    if (encounterForm.chiefComplaint.trim().length < 2) {
      setFormError('Chief complaint must be at least 2 characters.');
      return;
    }
    if (encounterForm.clinicalNotes.trim().length < 2) {
      setFormError('Clinical notes must be at least 2 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (editorMode === 'create') {
        const payload = {
          patientId: selectedPatientId,
          ...(selectedAppointmentId ? { appointmentId: selectedAppointmentId } : {}),
          encounterType: encounterForm.encounterType,
          chiefComplaint: encounterForm.chiefComplaint.trim(),
          clinicalNotes: encounterForm.clinicalNotes.trim(),
          ...(encounterForm.diagnosis.trim() ? { diagnosis: encounterForm.diagnosis.trim() } : {}),
          ...(encounterForm.careInstructions.trim()
            ? { careInstructions: encounterForm.careInstructions.trim() }
            : {}),
        };
        const res = await medicalRecordsApi.createEncounter(payload);
        const created = res.data?.encounter;
        setFeedback(`Created Draft encounter ${created?.encounterNo || ''}.`);
        if (created) {
          openEncounter(created);
        }
      } else if (editorMode === 'edit' && activeEncounter) {
        const res = await medicalRecordsApi.updateDraftEncounter(activeEncounter.id, {
          chiefComplaint: encounterForm.chiefComplaint.trim(),
          clinicalNotes: encounterForm.clinicalNotes.trim(),
          diagnosis: encounterForm.diagnosis.trim(),
          careInstructions: encounterForm.careInstructions.trim(),
        });
        const updated = res.data?.encounter;
        setFeedback(`Saved Draft ${updated?.encounterNo || ''}.`);
        if (updated) {
          setActiveEncounter(updated);
        }
      }
      await loadEmr(selectedPatientId);
    } catch (err) {
      setFormError(err.details?.[0]?.message || err.message || 'Failed to save encounter.');
    } finally {
      setSubmitting(false);
    }
  }

  function requestFinalize() {
    setFormError('');
    if (!activeEncounter || activeEncounter.status !== 'Draft') return;
    if (!encounterForm.diagnosis.trim()) {
      setFormError('Diagnosis is required before finalizing an encounter. Save your diagnosis first.');
      return;
    }
    setCompleteAppointment(canCompleteLinkedAppointment);
    setFinalizeOpen(true);
  }

  async function handleConfirmFinalize() {
    if (submitting || !activeEncounter) return;
    setSubmitting(true);
    setFormError('');
    try {
      // Persist latest draft edits first if diagnosis/notes were modified
      await medicalRecordsApi.updateDraftEncounter(activeEncounter.id, {
        chiefComplaint: encounterForm.chiefComplaint.trim(),
        clinicalNotes: encounterForm.clinicalNotes.trim(),
        diagnosis: encounterForm.diagnosis.trim(),
        careInstructions: encounterForm.careInstructions.trim(),
      });

      const payload = canCompleteLinkedAppointment ? { completeAppointment } : {};
      const res = await medicalRecordsApi.finalizeEncounter(activeEncounter.id, payload);
      const finalized = res.data?.encounter;
      setFinalizeOpen(false);
      setFeedback(`Finalized encounter ${finalized?.encounterNo || ''}.`);
      if (finalized) {
        openEncounter(finalized);
      }
      await Promise.all([loadEmr(selectedPatientId), loadAuthorizedCatalog()]);
    } catch (err) {
      setFinalizeOpen(false);
      setFormError(err.details?.[0]?.message || err.message || 'Failed to finalize encounter.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddAddendum(event) {
    event.preventDefault();
    if (submitting || !activeEncounter) return;
    setFormError('');
    if (!addendumNote.trim()) {
      setFormError('Addendum note cannot be empty.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await medicalRecordsApi.addEncounterAddendum(activeEncounter.id, {
        note: addendumNote.trim(),
      });
      const updated = res.data?.encounter;
      setAddendumNote('');
      setFeedback(`Added addendum to ${updated?.encounterNo || ''}.`);
      if (updated) {
        setActiveEncounter(updated);
      }
      await loadEmr(selectedPatientId);
    } catch (err) {
      setFormError(err.details?.[0]?.message || err.message || 'Failed to add addendum.');
    } finally {
      setSubmitting(false);
    }
  }

  const canAuthorAddendum =
    activeEncounter?.status === 'Finalized' && activeEncounter?.doctorId === user?.id;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Clinical Workspace (EMR)
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review authorized patient vitals, draft clinical encounters, finalize diagnoses, and
              append addendums.
            </p>
          </div>
          {selectedPatientId && emr && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setVitalsOpen(true)}>
                <HeartPulse className="h-4 w-4" />
                Record Vitals
              </Button>
              <Button onClick={startNewDraft}>
                <Plus className="h-4 w-4" />
                New Draft Encounter
              </Button>
            </div>
          )}
        </div>

        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <Card>
          <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
            <div>
              <Label htmlFor="emr-patient-select">Authorized Patient (Care Scope)</Label>
              <Select
                id="emr-patient-select"
                disabled={catalogLoading}
                value={selectedPatientId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedPatientId(nextId);
                  setSelectedAppointmentId('');
                  setSearchParams(nextId ? { patientId: nextId } : {});
                  startNewDraft();
                }}
              >
                <option value="">Select authorized patient...</option>
                {authorizedPatients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.mrn})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <Label htmlFor="emr-appointment-select">Linked Active Appointment (Optional)</Label>
              <Select
                id="emr-appointment-select"
                disabled={!selectedPatientId || editorMode !== 'create'}
                value={selectedAppointmentId}
                onChange={(e) => setSelectedAppointmentId(e.target.value)}
              >
                <option value="">No specific appointment linked</option>
                {patientActiveAppointments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.appointmentNo} — {a.status.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </div>
          </CardContent>
        </Card>

        {pageError && (
          <Alert tone="rose" className="flex items-center justify-between gap-3">
            <span>{pageError}</span>
            {selectedPatientId && (
              <Button size="sm" variant="outline" onClick={() => loadEmr(selectedPatientId)}>
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </Button>
            )}
          </Alert>
        )}

        {!selectedPatientId ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              {catalogLoading
                ? 'Loading authorized patients...'
                : 'No active patients in your care scope. Select a patient once an appointment is scheduled or assigned.'}
            </CardContent>
          </Card>
        ) : emrLoading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              Loading consolidated EMR...
            </CardContent>
          </Card>
        ) : (
          emr && (
            <>
              <AiAssistPanel
                title="AI Clinical Notes Summarizer"
                description="Summarize recent authorized encounter notes with direct identifiers stripped."
                buttonLabel="Summarize Clinical Notes"
                isClinicalReview
                disabled={!emr.encounters?.length}
                disabledReason="At least one authorized encounter note is required to summarize."
                onInvoke={() => aiApi.summarizeNotes(selectedPatientId, 5)}
              />

              {/* Clinical Header */}
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle>{emr.patient.fullName}</CardTitle>
                      <CardDescription>
                        MRN: <span className="font-mono font-semibold">{emr.patient.mrn}</span> •
                        DOB: {formatDate(emr.patient.dateOfBirth)} • Gender: {emr.patient.gender}
                      </CardDescription>
                    </div>
                    <Badge tone="blue">Blood Group: {emr.patient.bloodGroup || 'Unknown'}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">Allergies</p>
                    {emr.patient.allergies?.length ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {emr.patient.allergies.map((a, idx) => (
                          <Badge key={`${a.substance}-${idx}`} tone="rose">
                            {a.substance} ({a.severity})
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">No recorded allergies.</p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      Chronic Conditions
                    </p>
                    {emr.patient.chronicConditions?.length ? (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {emr.patient.chronicConditions.map((c) => (
                          <Badge key={c} tone="amber">
                            {c}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">
                        No chronic conditions documented.
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Recent Vitals */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <HeartPulse className="h-4 w-4 text-blue-600" />
                    Recent Vital Signs ({emr.recentVitals?.length || 0})
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {!emr.recentVitals?.length ? (
                    <p className="text-sm text-slate-500">No vitals recorded yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 uppercase text-slate-500">
                            <th className="py-2 pr-3">Recorded</th>
                            <th className="py-2 pr-3">BP</th>
                            <th className="py-2 pr-3">HR</th>
                            <th className="py-2 pr-3">Temp</th>
                            <th className="py-2 pr-3">SpO2</th>
                            <th className="py-2 pr-3">By</th>
                            <th className="py-2">Notes</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {emr.recentVitals.map((v) => (
                            <tr key={v.id}>
                              <td className="py-2 pr-3">{formatDateTime(v.recordedAt)}</td>
                              <td className="py-2 pr-3">
                                {v.systolicBp && v.diastolicBp
                                  ? `${v.systolicBp}/${v.diastolicBp}`
                                  : '—'}
                              </td>
                              <td className="py-2 pr-3">{v.heartRate ? `${v.heartRate} bpm` : '—'}</td>
                              <td className="py-2 pr-3">
                                {v.temperatureC ? `${v.temperatureC} °C` : '—'}
                              </td>
                              <td className="py-2 pr-3">{v.spo2 ? `${v.spo2}%` : '—'}</td>
                              <td className="py-2 pr-3">{v.recorder?.fullName || '—'}</td>
                              <td className="py-2 text-slate-600">{v.notes || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Split Clinical Encounter Workspace */}
              <div className="grid gap-6 lg:grid-cols-12">
                <Card className="lg:col-span-5">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Stethoscope className="h-4 w-4 text-blue-600" />
                      Clinical Encounters ({emr.encounters?.length || 0})
                    </CardTitle>
                    <CardDescription>
                      Select an encounter to view or edit your Drafts.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {!emr.encounters?.length ? (
                      <p className="text-sm text-slate-500">
                        No encounters documented yet for this patient.
                      </p>
                    ) : (
                      emr.encounters.map((enc) => (
                        <button
                          key={enc.id}
                          type="button"
                          onClick={() => openEncounter(enc)}
                          className={`w-full rounded-lg border p-3 text-left transition-colors ${
                            activeEncounter?.id === enc.id
                              ? 'border-blue-600 bg-blue-50/60'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-900">
                              {enc.encounterNo}
                            </span>
                            <Badge tone={enc.status === 'Finalized' ? 'emerald' : 'amber'}>
                              {enc.status}
                            </Badge>
                          </div>
                          <p className="mt-1 line-clamp-1 text-sm font-medium text-slate-800">
                            {enc.chiefComplaint}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {enc.doctor?.fullName || 'Clinician'} • {formatDateTime(enc.createdAt)}
                          </p>
                        </button>
                      ))
                    )}
                  </CardContent>
                </Card>

                <Card className="lg:col-span-7">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      {editorMode === 'view' ? (
                        <Lock className="h-4 w-4 text-emerald-600" />
                      ) : editorMode === 'edit' ? (
                        <Edit2 className="h-4 w-4 text-amber-600" />
                      ) : (
                        <ClipboardPlus className="h-4 w-4 text-blue-600" />
                      )}
                      {editorMode === 'create'
                        ? 'New Draft Encounter'
                        : editorMode === 'edit'
                          ? `Edit Draft — ${activeEncounter?.encounterNo}`
                          : `Finalized Encounter — ${activeEncounter?.encounterNo}`}
                    </CardTitle>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {formError && <Alert tone="rose">{formError}</Alert>}

                    {editorMode === 'view' && activeEncounter ? (
                      <div className="space-y-4 text-sm">
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-xs text-emerald-800">
                          Finalized on {formatDateTime(activeEncounter.finalizedAt)}. Core clinical
                          fields are locked against mutation.
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase text-slate-500">
                            Chief Complaint
                          </p>
                          <p className="mt-1 text-slate-900">{activeEncounter.chiefComplaint}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase text-slate-500">
                            Clinical Notes
                          </p>
                          <p className="mt-1 whitespace-pre-wrap text-slate-800">
                            {activeEncounter.clinicalNotes}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase text-slate-500">Diagnosis</p>
                          <p className="mt-1 font-medium text-slate-900">
                            {activeEncounter.diagnosis}
                          </p>
                        </div>
                        {activeEncounter.careInstructions && (
                          <div>
                            <p className="text-xs font-semibold uppercase text-slate-500">
                              Care Instructions
                            </p>
                            <p className="mt-1 text-slate-800">
                              {activeEncounter.careInstructions}
                            </p>
                          </div>
                        )}

                        <div className="border-t border-slate-200 pt-3">
                          <p className="text-xs font-semibold uppercase text-slate-500">
                            Clinical Addendums ({activeEncounter.addendums?.length || 0})
                          </p>
                          {activeEncounter.addendums?.length > 0 && (
                            <ul className="mt-2 space-y-2">
                              {activeEncounter.addendums.map((add, idx) => (
                                <li
                                  key={idx}
                                  className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                                >
                                  <p className="text-slate-800">{add.note}</p>
                                  <p className="mt-1 text-slate-400">
                                    {add.addedByName || 'Authoring Doctor'} •{' '}
                                    {formatDateTime(add.addedAt)}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          )}

                          {canAuthorAddendum && (
                            <form onSubmit={handleAddAddendum} className="mt-3 space-y-2">
                              <Label htmlFor="addendum-note">Append Clinical Addendum</Label>
                              <Input
                                id="addendum-note"
                                maxLength={2000}
                                placeholder="Add append-only post-finalization note..."
                                value={addendumNote}
                                onChange={(e) => setAddendumNote(e.target.value)}
                              />
                              <Button type="submit" size="sm" disabled={submitting}>
                                {submitting ? 'Appending...' : 'Add Addendum'}
                              </Button>
                            </form>
                          )}
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleSaveEncounter} className="space-y-4">
                        {editorMode === 'create' && (
                          <div>
                            <Label htmlFor="encounter-type">Encounter Type</Label>
                            <Select
                              id="encounter-type"
                              value={encounterForm.encounterType}
                              onChange={(e) =>
                                setEncounterForm((prev) => ({
                                  ...prev,
                                  encounterType: e.target.value,
                                }))
                              }
                            >
                              {ENCOUNTER_TYPES.map((t) => (
                                <option key={t.value} value={t.value}>
                                  {t.label}
                                </option>
                              ))}
                            </Select>
                          </div>
                        )}

                        <div>
                          <Label htmlFor="encounter-chief-complaint">Chief Complaint</Label>
                          <Input
                            id="encounter-chief-complaint"
                            maxLength={1000}
                            placeholder="Primary symptoms or reason for consultation..."
                            value={encounterForm.chiefComplaint}
                            onChange={(e) =>
                              setEncounterForm((prev) => ({
                                ...prev,
                                chiefComplaint: e.target.value,
                              }))
                            }
                          />
                        </div>

                        <div>
                          <Label htmlFor="encounter-clinical-notes">Clinical Notes</Label>
                          <textarea
                            id="encounter-clinical-notes"
                            rows={4}
                            maxLength={10000}
                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            placeholder="Clinical observations, exam findings, SOAP notes..."
                            value={encounterForm.clinicalNotes}
                            onChange={(e) =>
                              setEncounterForm((prev) => ({
                                ...prev,
                                clinicalNotes: e.target.value,
                              }))
                            }
                          />
                        </div>

                        <div>
                          <Label htmlFor="encounter-diagnosis">
                            Diagnosis (Required to Finalize)
                          </Label>
                          <Input
                            id="encounter-diagnosis"
                            maxLength={1000}
                            placeholder="Clinical diagnosis..."
                            value={encounterForm.diagnosis}
                            onChange={(e) =>
                              setEncounterForm((prev) => ({ ...prev, diagnosis: e.target.value }))
                            }
                          />
                        </div>

                        <div>
                          <Label htmlFor="encounter-care-instructions">
                            Care Instructions (Optional)
                          </Label>
                          <Input
                            id="encounter-care-instructions"
                            maxLength={2000}
                            placeholder="Follow-up & home care guidance..."
                            value={encounterForm.careInstructions}
                            onChange={(e) =>
                              setEncounterForm((prev) => ({
                                ...prev,
                                careInstructions: e.target.value,
                              }))
                            }
                          />
                        </div>

                        <div className="flex flex-wrap justify-end gap-2 pt-2">
                          <Button type="submit" variant="outline" disabled={submitting}>
                            {submitting
                              ? 'Saving...'
                              : editorMode === 'create'
                                ? 'Save Draft Encounter'
                                : 'Update Draft'}
                          </Button>
                          {editorMode === 'edit' && activeEncounter?.status === 'Draft' && (
                            <Button type="button" disabled={submitting} onClick={requestFinalize}>
                              <FileCheck2 className="h-4 w-4" />
                              Finalize Encounter
                            </Button>
                          )}
                        </div>
                      </form>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Consolidated Prescriptions (TD-03) */}
              <Card>
                <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Pill className="h-4 w-4 text-emerald-600" />
                      Prescriptions ({emr.prescriptions?.length || 0})
                    </CardTitle>
                    <CardDescription>
                      Digital medication orders linked to this patient&apos;s encounters.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      !(emr.encounters || []).some(
                        (enc) =>
                          enc.status === 'Finalized' ||
                          (enc.status === 'Draft' && enc.doctorId === user?.id)
                      )
                    }
                    onClick={() => {
                      setEditingRx(null);
                      setRxModalOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Prescription
                  </Button>
                </CardHeader>
                <CardContent>
                  {!emr.prescriptions?.length ? (
                    <p className="text-sm text-slate-500">
                      No prescriptions recorded yet for this patient.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {emr.prescriptions.map((rx) => {
                        const isOwnDraft = rx.status === 'Draft' && rx.doctorId === user?.id;
                        return (
                          <div
                            key={rx.id}
                            className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-semibold text-slate-900">
                                  {rx.prescriptionNo}
                                </span>
                                <Badge tone={rx.status === 'Finalized' ? 'emerald' : 'amber'}>
                                  {rx.status}
                                </Badge>
                                {rx.status === 'Finalized' && (
                                  <span className="inline-flex items-center gap-1 text-emerald-700">
                                    <Lock className="h-3 w-3" />
                                    Read-Only
                                  </span>
                                )}
                              </div>
                              {isOwnDraft && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setEditingRx(rx);
                                    setRxModalOpen(true);
                                  }}
                                >
                                  <Edit2 className="h-3 w-3" />
                                  Edit Draft
                                </Button>
                              )}
                            </div>
                            <p className="mt-1 text-slate-500">
                              {rx.doctor?.fullName || 'Prescribing Clinician'} •{' '}
                              {rx.encounter?.encounterNo ? `${rx.encounter.encounterNo} • ` : ''}
                              {formatDateTime(
                                rx.status === 'Finalized' ? rx.finalizedAt : rx.createdAt
                              )}
                            </p>
                            <ul className="mt-2 space-y-1 text-slate-700">
                              {rx.medications.map((m, idx) => (
                                <li key={idx}>
                                  <strong>{m.name}</strong> ({m.dosage}) — {m.frequency},{' '}
                                  {m.duration}, {m.route}
                                  {m.instructions ? ` (${m.instructions})` : ''}
                                </li>
                              ))}
                            </ul>
                            {rx.notes && (
                              <p className="mt-1.5 text-slate-600">Notes: {rx.notes}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Consolidated Laboratory Orders & Results (TD-03) */}
              <Card>
                <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FlaskConical className="h-4 w-4 text-blue-600" />
                      Laboratory Orders ({emr.labOrders?.length || 0})
                    </CardTitle>
                    <CardDescription>
                      Diagnostic lab orders, results, and downloadable report attachments.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={labServices.length === 0}
                    onClick={() => setLabModalOpen(true)}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Order Lab
                  </Button>
                </CardHeader>
                <CardContent>
                  {!emr.labOrders?.length ? (
                    <p className="text-sm text-slate-500">
                      No active laboratory orders for this patient.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {emr.labOrders.map((lab) => (
                        <div
                          key={lab.id}
                          className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-slate-900">
                              {lab.orderNo} — {lab.testName}
                            </span>
                            <Badge tone={lab.status === 'Published' ? 'emerald' : 'blue'}>
                              {lab.status}
                            </Badge>
                          </div>
                          {lab.results?.length > 0 && (
                            <ul className="mt-2 space-y-1 text-slate-700">
                              {lab.results.map((r, idx) => (
                                <li key={idx}>
                                  <strong>{r.parameter}:</strong> {r.value} {r.unit} ({r.flag})
                                </li>
                              ))}
                            </ul>
                          )}
                          {lab.attachments?.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {lab.attachments.map((att) => (
                                <a
                                  key={att.id}
                                  href={labApi.getFileDownloadUrl(att.id)}
                                  className="font-medium text-blue-700 hover:underline"
                                >
                                  {att.originalName}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )
        )}
      </div>

      <VitalsCaptureModal
        open={vitalsOpen}
        onClose={() => setVitalsOpen(false)}
        patientId={selectedPatientId}
        patientLabel={emr?.patient?.fullName || ''}
        appointmentId={selectedAppointmentId || null}
        onSuccess={() => {
          setFeedback('Vital signs recorded successfully.');
          loadEmr(selectedPatientId);
        }}
      />

      <PrescriptionFormModal
        open={rxModalOpen}
        onClose={() => setRxModalOpen(false)}
        existingPrescription={editingRx}
        eligibleEncounters={(emr?.encounters || []).filter(
          (enc) =>
            enc.status === 'Finalized' || (enc.status === 'Draft' && enc.doctorId === user?.id)
        )}
        onSuccess={(saved) => {
          setFeedback(
            saved?.status === 'Finalized'
              ? `Finalized prescription ${saved?.prescriptionNo || ''}.`
              : `Saved Draft prescription ${saved?.prescriptionNo || ''}.`
          );
          loadEmr(selectedPatientId);
        }}
      />

      <LabOrderModal
        open={labModalOpen}
        onClose={() => setLabModalOpen(false)}
        defaultPatientId={selectedPatientId}
        labServices={labServices}
        eligibleEncounters={(emr?.encounters || []).filter(
          (enc) =>
            enc.status === 'Finalized' || (enc.status === 'Draft' && enc.doctorId === user?.id)
        )}
        onSuccess={(created) => {
          setFeedback(`Ordered lab test ${created?.orderNo || ''}.`);
          loadEmr(selectedPatientId);
        }}
      />

      <Modal
        open={finalizeOpen}
        onClose={() => !submitting && setFinalizeOpen(false)}
        title={`Finalize ${activeEncounter?.encounterNo || ''}`}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Finalizing this encounter will permanently lock core clinical fields. Any future
            corrections must be submitted as append-only addendums.
          </p>

          {canCompleteLinkedAppointment && (
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
              <input
                type="checkbox"
                checked={completeAppointment}
                onChange={(e) => setCompleteAppointment(e.target.checked)}
              />
              <span>
                Also mark linked appointment ({selectedLinkedAppointment.appointmentNo}) as{' '}
                <strong>Completed</strong>
              </span>
            </label>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setFinalizeOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={submitting} onClick={handleConfirmFinalize}>
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? 'Finalizing...' : 'Confirm Finalize'}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
