import { useEffect, useState } from 'react';
import { labApi } from '@/services/labApi';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Label } from '@/components/ui/input';

const PRIORITIES = ['Routine', 'Urgent', 'STAT'];

export function LabOrderModal({
  open,
  onClose,
  onSuccess,
  patients = [],
  labServices = [],
  defaultPatientId = '',
  eligibleEncounters = [],
}) {
  const [patientId, setPatientId] = useState('');
  const [encounterId, setEncounterId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [priority, setPriority] = useState('Routine');
  const [clinicalIndication, setClinicalIndication] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setPatientId(defaultPatientId || patients[0]?.id || '');
    setEncounterId(eligibleEncounters[0]?.id || '');
    setServiceId(labServices[0]?.id || '');
    setPriority('Routine');
    setClinicalIndication('');
    // Initialize form fields only when the modal opens; do not reset user edits on parent re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultPatientId]);

  useEffect(() => {
    if (!open) return;
    if (!patientId && (defaultPatientId || patients[0]?.id)) {
      setPatientId(defaultPatientId || patients[0]?.id || '');
    }
    if (!serviceId && labServices[0]?.id) {
      setServiceId(labServices[0]?.id || '');
    }
  }, [open, defaultPatientId, patients, labServices, patientId, serviceId]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setError('');

    if (!patientId) {
      setError('Please select an authorized patient.');
      return;
    }
    if (!serviceId) {
      setError('Please select an active laboratory test from the catalog.');
      return;
    }
    if (clinicalIndication.trim().length > 500) {
      setError('Clinical indication cannot exceed 500 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        patientId,
        serviceId,
        priority,
        ...(encounterId ? { encounterId } : {}),
        ...(clinicalIndication.trim() ? { clinicalIndication: clinicalIndication.trim() } : {}),
      };
      const res = await labApi.createLabOrder(payload);
      onSuccess?.(res.data?.labOrder);
      onClose?.();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to create lab order.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title="Order Laboratory Test"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && <Alert tone="rose">{error}</Alert>}

        {!defaultPatientId && (
          <div className="space-y-1.5">
            <Label htmlFor="lab-patient">Authorized Patient</Label>
            <select
              id="lab-patient"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="">Select a patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.mrn} — {p.fullName || `${p.firstName} ${p.lastName}`}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="lab-service">Laboratory Test (Catalog)</Label>
          <select
            id="lab-service"
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">Select active laboratory test...</option>
            {labServices.map((svc) => (
              <option key={svc.id} value={svc.id}>
                {svc.code} — {svc.name}
              </option>
            ))}
          </select>
        </div>

        {eligibleEncounters.length > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="lab-encounter">Linked Encounter (Optional)</Label>
            <select
              id="lab-encounter"
              value={encounterId}
              onChange={(e) => setEncounterId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="">None</option>
              {eligibleEncounters.map((enc) => (
                <option key={enc.id} value={enc.id}>
                  {enc.encounterNo} ({enc.status}) — {enc.chiefComplaint}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="lab-priority">Priority</Label>
          <select
            id="lab-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lab-indication">Clinical Indication (Optional)</Label>
          <textarea
            id="lab-indication"
            rows={2}
            value={clinicalIndication}
            onChange={(e) => setClinicalIndication(e.target.value)}
            placeholder="Reason for diagnostic test..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Ordering...' : 'Create Lab Order'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
