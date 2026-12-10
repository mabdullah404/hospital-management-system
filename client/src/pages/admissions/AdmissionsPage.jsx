import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Hospital, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { admissionApi } from '@/services/admissionApi';
import { patientApi } from '@/services/patientApi';
import { wardApi } from '@/services/wardApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

const WARD_TYPES = ['General', 'Semi_Private', 'Private', 'ICU', 'Emergency'];
const STATUS_FILTERS = [
  '',
  'Admission_Ordered',
  'Admitted_Bed_Assigned',
  'Under_Care',
  'Discharge_Initiated',
  'Billing_Clearance_Pending',
  'Discharged',
  'Admission_Cancelled',
];

function admissionTone(status) {
  if (status === 'Discharged') return 'emerald';
  if (status === 'Admission_Cancelled') return 'rose';
  if (['Discharge_Initiated', 'Billing_Clearance_Pending'].includes(status)) return 'amber';
  return 'blue';
}

export function AdmissionsPage() {
  const { user } = useAuth();
  const isDoctor = user?.role === ROLES.DOCTOR;
  const isNurse = user?.role === ROLES.NURSE;
  const isReceptionist = user?.role === ROLES.RECEPTIONIST;
  const isAccountant = user?.role === ROLES.ACCOUNTANT;
  const isPatient = user?.role === ROLES.PATIENT;
  const canSeeClinicalPhi = isDoctor || isNurse || isPatient;

  const [admissions, setAdmissions] = useState([]);
  const [patients, setPatients] = useState([]);
  const [availableBeds, setAvailableBeds] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [orderOpen, setOrderOpen] = useState(false);
  const [orderForm, setOrderForm] = useState({
    patientId: '',
    requestedWardType: 'General',
    admittingDiagnosis: '',
  });

  const [bedActionAdm, setBedActionAdm] = useState(null); // { mode: 'admit'|'transfer', admission }
  const [selectedBedId, setSelectedBedId] = useState('');
  const [transferReason, setTransferReason] = useState('');

  const [dischargeAdm, setDischargeAdm] = useState(null);
  const [dischargeSummary, setDischargeSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const admRes = await admissionApi.getAdmissions({
        ...(statusFilter ? { status: statusFilter } : {}),
        limit: 50,
      });
      setAdmissions(admRes.data?.admissions || []);

      if (isDoctor) {
        const patRes = await patientApi.listPatients({ limit: 100 });
        setPatients(patRes.data?.patients || []);
      }
      if (isNurse || isReceptionist) {
        const wardRes = await wardApi.getWardsAndBeds({ status: 'Available' });
        const flattened = [];
        for (const w of wardRes.data?.wards || []) {
          for (const b of w.beds || []) {
            flattened.push({ ...b, wardName: w.name, wardType: w.wardType, wardCode: w.code });
          }
        }
        setAvailableBeds(flattened);
      }
    } catch (err) {
      setError(err.message || 'Unable to load inpatient admissions.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, isDoctor, isNurse, isReceptionist]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runAction(fn, successMsg) {
    setError('');
    setFeedback('');
    try {
      await fn();
      setFeedback(successMsg);
      await loadData();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Action failed.');
    }
  }

  async function handleOrderSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    if (!orderForm.patientId || orderForm.admittingDiagnosis.trim().length < 2) {
      setError('Patient and admitting diagnosis (min 2 chars) are required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await admissionApi.createAdmission({
        patientId: orderForm.patientId,
        requestedWardType: orderForm.requestedWardType,
        admittingDiagnosis: orderForm.admittingDiagnosis.trim(),
      });
      setOrderOpen(false);
      setOrderForm({ patientId: '', requestedWardType: 'General', admittingDiagnosis: '' });
      setFeedback(`Created admission order ${res.data?.admission?.admissionNo || ''}.`);
      await loadData();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to create admission order.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBedActionSubmit(event) {
    event.preventDefault();
    if (submitting || !bedActionAdm) return;
    setError('');
    if (!selectedBedId) {
      setError('Please select an available bed.');
      return;
    }
    if (bedActionAdm.mode === 'transfer' && transferReason.trim().length < 2) {
      setError('Transfer reason is required.');
      return;
    }
    setSubmitting(true);
    try {
      if (bedActionAdm.mode === 'admit') {
        await admissionApi.admitPatient(bedActionAdm.admission.id, selectedBedId);
        setFeedback(`Admitted ${bedActionAdm.admission.admissionNo} to bed.`);
      } else {
        await admissionApi.transferBed(bedActionAdm.admission.id, {
          newBedId: selectedBedId,
          reason: transferReason.trim(),
        });
        setFeedback(`Transferred ${bedActionAdm.admission.admissionNo} to new bed.`);
      }
      setBedActionAdm(null);
      setSelectedBedId('');
      setTransferReason('');
      await loadData();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to update bed assignment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDischargeInitSubmit(event) {
    event.preventDefault();
    if (submitting || !dischargeAdm) return;
    setError('');
    if (dischargeSummary.trim().length < 5) {
      setError('Discharge summary must be at least 5 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await admissionApi.initiateDischarge(dischargeAdm.id, dischargeSummary.trim());
      setDischargeAdm(null);
      setDischargeSummary('');
      setFeedback(`Initiated discharge for ${dischargeAdm.admissionNo}.`);
      await loadData();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to initiate discharge.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              {isPatient ? 'My Inpatient Admissions' : 'Inpatient Admissions'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isAccountant
                ? 'Financial discharge clearance queue (clinical diagnoses masked).'
                : isReceptionist
                  ? 'Bed assignment, transfers, and final discharge coordination.'
                  : isNurse
                    ? 'Ward bed intake, care start, transfers, and nursing discharge checklists.'
                    : isDoctor
                      ? 'Order inpatient admissions, start care, and write discharge summaries.'
                      : 'View your inpatient stay history and discharge summaries.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!isPatient && (
              <Link to="/app/wards">
                <Button variant="secondary">Live Bed Board</Button>
              </Link>
            )}
            {isAccountant && (
              <Link to="/app/billing">
                <Button variant="secondary">Open Billing</Button>
              </Link>
            )}
            {isDoctor && (
              <Button
                onClick={() => {
                  setOrderForm({
                    patientId: patients[0]?.id || '',
                    requestedWardType: 'General',
                    admittingDiagnosis: '',
                  });
                  setOrderOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Order Admission
              </Button>
            )}
          </div>
        </div>

        {error && <Alert tone="rose">{error}</Alert>}
        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Hospital className="h-5 w-5 text-blue-600" />
                  Admissions ({admissions.length})
                </CardTitle>
                <CardDescription>
                  Strict state-machine lifecycle with atomic bed locking and clearance gates.
                </CardDescription>
              </div>
              <select
                aria-label="Filter by admission status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {STATUS_FILTERS.map((s) => (
                  <option key={s || 'all'} value={s}>
                    {s ? s.replaceAll('_', ' ') : 'All Statuses'}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <p className="text-sm text-slate-500">Loading admissions...</p>
            ) : admissions.length === 0 ? (
              <p className="text-sm text-slate-500">No admissions found.</p>
            ) : (
              admissions.map((adm) => (
                <div
                  key={adm.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900">
                          {adm.admissionNo}
                        </span>
                        <Badge tone={admissionTone(adm.status)}>
                          {adm.status.replaceAll('_', ' ')}
                        </Badge>
                        <Badge tone="slate">{adm.requestedWardType.replace('_', ' ')}</Badge>
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        Patient: <strong className="text-slate-900">{adm.patient?.fullName}</strong>{' '}
                        ({adm.patient?.mrn}) • Doctor: {adm.admittingDoctor?.fullName}
                        {adm.currentBed
                          ? ` • Bed: ${adm.currentWard?.name || ''} ${adm.currentBed.bedNumber}`
                          : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {isDoctor && adm.status === 'Admission_Ordered' && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            runAction(
                              () => admissionApi.cancelAdmission(adm.id),
                              `Cancelled ${adm.admissionNo}.`
                            )
                          }
                        >
                          Cancel Order
                        </Button>
                      )}

                      {(isReceptionist || isNurse) && adm.status === 'Admission_Ordered' && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setBedActionAdm({ mode: 'admit', admission: adm });
                            setSelectedBedId(availableBeds[0]?.id || '');
                            setTransferReason('');
                          }}
                        >
                          Assign Bed
                        </Button>
                      )}

                      {(isNurse || isDoctor) && adm.status === 'Admitted_Bed_Assigned' && (
                        <Button
                          size="sm"
                          onClick={() =>
                            runAction(
                              () => admissionApi.startCare(adm.id),
                              `Started inpatient care for ${adm.admissionNo}.`
                            )
                          }
                        >
                          Start Care
                        </Button>
                      )}

                      {(isNurse || isReceptionist) && adm.status === 'Under_Care' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setBedActionAdm({ mode: 'transfer', admission: adm });
                            setSelectedBedId(availableBeds[0]?.id || '');
                            setTransferReason('');
                          }}
                        >
                          Transfer Bed
                        </Button>
                      )}

                      {isDoctor && adm.status === 'Under_Care' && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setDischargeAdm(adm);
                            setDischargeSummary('');
                          }}
                        >
                          Initiate Discharge
                        </Button>
                      )}

                      {isNurse && adm.status === 'Discharge_Initiated' && (
                        <Button
                          size="sm"
                          onClick={() =>
                            runAction(
                              () => admissionApi.nursingClear(adm.id),
                              `Completed nursing checklist for ${adm.admissionNo}.`
                            )
                          }
                        >
                          Nursing Clear
                        </Button>
                      )}

                      {isAccountant &&
                        adm.status === 'Billing_Clearance_Pending' &&
                        !adm.billingClearedAt && (
                          <Button
                            size="sm"
                            onClick={() =>
                              runAction(
                                () => admissionApi.billingClear(adm.id),
                                `Billing clearance granted for ${adm.admissionNo}.`
                              )
                            }
                          >
                            Billing Clear
                          </Button>
                        )}

                      {(isReceptionist || isNurse) &&
                        adm.status === 'Billing_Clearance_Pending' &&
                        adm.nursingClearedAt &&
                        adm.billingClearedAt && (
                          <Button
                            size="sm"
                            onClick={() =>
                              runAction(
                                () => admissionApi.finalizeDischarge(adm.id),
                                `Discharged ${adm.admissionNo}.`
                              )
                            }
                          >
                            Finalize Discharge
                          </Button>
                        )}
                    </div>
                  </div>

                  {canSeeClinicalPhi && (
                    <div className="mt-2.5 space-y-1 text-xs text-slate-700">
                      <div>
                        <strong>Admitting Diagnosis:</strong> {adm.admittingDiagnosis}
                      </div>
                      {adm.dischargeSummary && (
                        <div>
                          <strong>Discharge Summary:</strong> {adm.dischargeSummary}
                        </div>
                      )}
                    </div>
                  )}

                  {adm.status === 'Billing_Clearance_Pending' && (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      <Badge tone={adm.nursingClearedAt ? 'emerald' : 'amber'}>
                        Nursing: {adm.nursingClearedAt ? 'Cleared' : 'Pending'}
                      </Badge>
                      <Badge tone={adm.billingClearedAt ? 'emerald' : 'amber'}>
                        Billing: {adm.billingClearedAt ? 'Cleared' : 'Pending'}
                      </Badge>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Modal
          open={orderOpen}
          onClose={() => !submitting && setOrderOpen(false)}
          title="Order Inpatient Admission"
        >
          <form onSubmit={handleOrderSubmit} noValidate className="space-y-4">
            <div>
              <Label htmlFor="adm-patient">Patient</Label>
              <select
                id="adm-patient"
                value={orderForm.patientId}
                onChange={(e) => setOrderForm((p) => ({ ...p, patientId: e.target.value }))}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {`${p.firstName || ''} ${p.lastName || ''}`.trim() || p.fullName} ({p.mrn})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="adm-ward-type">Requested Ward Type</Label>
              <select
                id="adm-ward-type"
                value={orderForm.requestedWardType}
                onChange={(e) =>
                  setOrderForm((p) => ({ ...p, requestedWardType: e.target.value }))
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {WARD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="adm-diagnosis">Admitting Diagnosis</Label>
              <Input
                id="adm-diagnosis"
                value={orderForm.admittingDiagnosis}
                onChange={(e) =>
                  setOrderForm((p) => ({ ...p, admittingDiagnosis: e.target.value }))
                }
                placeholder="Clinical reason for inpatient admission"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setOrderOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Create Order'}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(bedActionAdm)}
          onClose={() => !submitting && setBedActionAdm(null)}
          title={
            bedActionAdm?.mode === 'transfer'
              ? `Transfer Bed — ${bedActionAdm?.admission?.admissionNo}`
              : `Assign Bed — ${bedActionAdm?.admission?.admissionNo}`
          }
        >
          <form onSubmit={handleBedActionSubmit} noValidate className="space-y-4">
            <div>
              <Label htmlFor="adm-bed-select">Available Bed</Label>
              <select
                id="adm-bed-select"
                value={selectedBedId}
                onChange={(e) => setSelectedBedId(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">Select available bed...</option>
                {availableBeds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.wardName} ({b.wardType}) — {b.bedNumber}
                  </option>
                ))}
              </select>
            </div>
            {bedActionAdm?.mode === 'transfer' && (
              <div>
                <Label htmlFor="adm-transfer-reason">Transfer Reason</Label>
                <Input
                  id="adm-transfer-reason"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  placeholder="Step-down / clinical monitoring"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setBedActionAdm(null)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? 'Saving...'
                  : bedActionAdm?.mode === 'transfer'
                    ? 'Confirm Transfer'
                    : 'Confirm Admission'}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(dischargeAdm)}
          onClose={() => !submitting && setDischargeAdm(null)}
          title={`Initiate Discharge — ${dischargeAdm?.admissionNo || ''}`}
        >
          <form onSubmit={handleDischargeInitSubmit} noValidate className="space-y-4">
            <div>
              <Label htmlFor="adm-discharge-summary">Discharge Summary &amp; Instructions</Label>
              <Input
                id="adm-discharge-summary"
                value={dischargeSummary}
                onChange={(e) => setDischargeSummary(e.target.value)}
                placeholder="Stable at discharge; follow up in 7 days"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDischargeAdm(null)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Initiate Discharge'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
