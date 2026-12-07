import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Edit2, FileText, Lock, Pill, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { aiApi } from '@/services/aiApi';
import { medicalRecordsApi } from '@/services/medicalRecordsApi';
import { patientApi } from '@/services/patientApi';
import { prescriptionApi } from '@/services/prescriptionApi';
import { AppShell } from '@/components/layout/AppShell';
import { AiAssistPanel } from '@/components/ai/AiAssistPanel';
import { PrescriptionFormModal } from '@/components/prescriptions/PrescriptionFormModal';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';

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

export function PrescriptionsPage() {
  const { user } = useAuth();
  const [prescriptions, setPrescriptions] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [patientFilter, setPatientFilter] = useState('');
  const [page, setPage] = useState(1);

  const [patients, setPatients] = useState([]);
  const [eligibleEncounters, setEligibleEncounters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRx, setEditingRx] = useState(null);
  const [finalizeTarget, setFinalizeTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const loadPrescriptions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await prescriptionApi.getPrescriptions({
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(patientFilter ? { patientId: patientFilter } : {}),
        page,
        limit: 20,
      });
      setPrescriptions(res.data?.prescriptions || []);
      setMeta(res.data?.meta || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.message || 'Unable to load prescriptions.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, patientFilter, page]);

  const loadClinicalCatalog = useCallback(async () => {
    try {
      const [patRes, encRes] = await Promise.all([
        patientApi.listPatients({ page: 1, limit: 100 }),
        medicalRecordsApi.getEncounters({ page: 1, limit: 100 }),
      ]);
      setPatients(patRes.data?.patients || []);
      const allEncounters = encRes.data?.encounters || [];
      setEligibleEncounters(
        allEncounters.filter(
          (enc) => enc.status === 'Finalized' || (enc.status === 'Draft' && enc.doctorId === user?.id)
        )
      );
    } catch {
      // Non-blocking for prescription list
    }
  }, [user?.id]);

  useEffect(() => {
    loadPrescriptions();
  }, [loadPrescriptions]);

  useEffect(() => {
    loadClinicalCatalog();
  }, [loadClinicalCatalog]);

  async function handleConfirmFinalize() {
    if (!finalizeTarget || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await prescriptionApi.finalizePrescription(finalizeTarget.id);
      const finalized = res.data?.prescription;
      setFeedback(`Finalized prescription ${finalized?.prescriptionNo || ''}.`);
      setFinalizeTarget(null);
      await loadPrescriptions();
    } catch (err) {
      setFinalizeTarget(null);
      setError(err.details?.[0]?.message || err.message || 'Failed to finalize prescription.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Digital Prescriptions
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Author, update Draft orders, and finalize immutable patient prescriptions.
            </p>
          </div>
          <Button
            disabled={eligibleEncounters.length === 0}
            onClick={() => {
              setEditingRx(null);
              setModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Prescription
          </Button>
        </div>

        {error && <Alert tone="rose">{error}</Alert>}
        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <Card>
          <CardContent className="flex flex-wrap items-end gap-4 pt-5">
            <div className="min-w-[180px] space-y-1">
              <label htmlFor="rx-status-filter" className="text-xs font-medium text-slate-600">
                Status
              </label>
              <select
                id="rx-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Accessible</option>
                <option value="Draft">Draft</option>
                <option value="Finalized">Finalized</option>
              </select>
            </div>

            <div className="min-w-[220px] flex-1 space-y-1">
              <label htmlFor="rx-patient-filter" className="text-xs font-medium text-slate-600">
                Patient
              </label>
              <select
                id="rx-patient-filter"
                value={patientFilter}
                onChange={(e) => {
                  setPatientFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Care-Scope Patients</option>
                {patients.map((pat) => (
                  <option key={pat.id} value={pat.id}>
                    {pat.mrn} — {pat.firstName} {pat.lastName}
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setStatusFilter('');
                setPatientFilter('');
                setPage(1);
              }}
            >
              Reset
            </Button>
          </CardContent>
        </Card>

        {loading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              Loading prescriptions...
            </CardContent>
          </Card>
        ) : prescriptions.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              {eligibleEncounters.length === 0
                ? 'No prescriptions or eligible encounters found within your care scope.'
                : 'No prescriptions match your current filters.'}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {prescriptions.map((rx) => {
              const isOwnDraft = rx.status === 'Draft' && rx.doctorId === user?.id;
              return (
                <Card key={rx.id}>
                  <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="flex items-center gap-2 text-base">
                          <Pill className="h-4 w-4 text-blue-600" />
                          <span className="font-mono">{rx.prescriptionNo}</span>
                        </CardTitle>
                        <Badge tone={rx.status === 'Finalized' ? 'emerald' : 'amber'}>
                          {rx.status}
                        </Badge>
                        {rx.status === 'Finalized' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <Lock className="h-3.5 w-3.5" />
                            Finalized (Read-Only)
                          </span>
                        )}
                      </div>
                      <CardDescription className="mt-1">
                        {rx.patient
                          ? `${rx.patient.fullName} (${rx.patient.mrn})`
                          : 'Assigned Patient'}{' '}
                        • {rx.doctor?.fullName || 'Prescribing Clinician'} •{' '}
                        {rx.encounter?.encounterNo ? `Encounter ${rx.encounter.encounterNo} • ` : ''}
                        {rx.status === 'Finalized'
                          ? `Finalized ${formatDateTime(rx.finalizedAt)}`
                          : `Created ${formatDateTime(rx.createdAt)}`}
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {rx.patientId && (
                        <Link to={`/app/emr?patientId=${rx.patientId}`}>
                          <Button type="button" size="sm" variant="outline">
                            <FileText className="h-3.5 w-3.5" />
                            Open EMR
                          </Button>
                        </Link>
                      )}
                      {isOwnDraft && (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingRx(rx);
                              setModalOpen(true);
                            }}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                            Edit Draft
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setFinalizeTarget(rx)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Finalize
                          </Button>
                        </>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 text-sm">
                    <div className="space-y-2">
                      {rx.medications.map((med, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs"
                        >
                          <p className="font-semibold text-slate-900">
                            {med.name} — {med.dosage}
                          </p>
                          <p className="mt-0.5 text-slate-600">
                            {med.frequency} • {med.duration} • Route: {med.route}
                            {med.quantityPrescribed ? ` • Qty: ${med.quantityPrescribed}` : ''}
                          </p>
                          {med.instructions && (
                            <p className="mt-1 text-slate-700">
                              Instructions: {med.instructions}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>

                    {rx.notes && (
                      <p className="text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">Notes:</span> {rx.notes}
                      </p>
                    )}

                    {rx.status === 'Finalized' && (
                      <AiAssistPanel
                        title="AI Prescription Explanation"
                        description="Generate a plain-language medication breakdown and discussion points."
                        buttonLabel="Explain Prescription"
                        onInvoke={() => aiApi.explainPrescription(rx.id)}
                      />
                    )}
                  </CardContent>
                </Card>
              );
            })}

            {meta.totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
                <span>
                  Page {meta.page} of {meta.totalPages} ({meta.total} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <PrescriptionFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        existingPrescription={editingRx}
        eligibleEncounters={eligibleEncounters}
        onSuccess={(saved) => {
          setFeedback(
            saved?.status === 'Finalized'
              ? `Finalized prescription ${saved?.prescriptionNo || ''}.`
              : `Saved Draft prescription ${saved?.prescriptionNo || ''}.`
          );
          loadPrescriptions();
        }}
      />

      <Modal
        open={Boolean(finalizeTarget)}
        onClose={() => !submitting && setFinalizeTarget(null)}
        title={`Finalize ${finalizeTarget?.prescriptionNo || ''}`}
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Finalizing permanently locks this prescription and makes it visible to the patient and
            authorized care team. Proceed?
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setFinalizeTarget(null)}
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
