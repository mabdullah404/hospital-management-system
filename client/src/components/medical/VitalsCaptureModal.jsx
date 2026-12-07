import { useCallback, useEffect, useState } from 'react';
import { Activity, HeartPulse } from 'lucide-react';
import { medicalRecordsApi } from '@/services/medicalRecordsApi';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

const VITAL_BOUNDS = Object.freeze({
  systolicBp: { label: 'Systolic BP (mmHg)', min: 40, max: 300, step: '1' },
  diastolicBp: { label: 'Diastolic BP (mmHg)', min: 20, max: 200, step: '1' },
  heartRate: { label: 'Heart Rate (bpm)', min: 20, max: 250, step: '1' },
  temperatureC: { label: 'Temperature (°C)', min: 30, max: 45, step: '0.1' },
  respiratoryRate: { label: 'Respiratory Rate (/min)', min: 5, max: 60, step: '1' },
  spo2: { label: 'SpO2 (%)', min: 50, max: 100, step: '1' },
  weightKg: { label: 'Weight (kg)', min: 0.5, max: 500, step: '0.1' },
  heightCm: { label: 'Height (cm)', min: 20, max: 260, step: '0.1' },
});

const INITIAL_FORM = {
  systolicBp: '',
  diastolicBp: '',
  heartRate: '',
  temperatureC: '',
  respiratoryRate: '',
  spo2: '',
  weightKg: '',
  heightCm: '',
  notes: '',
};

function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function VitalsCaptureModal({
  open,
  onClose,
  patientId,
  patientLabel = '',
  appointmentId = null,
  onSuccess,
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [recentVitals, setRecentVitals] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadRecent = useCallback(async () => {
    if (!open || !patientId) return;
    setLoadingRecent(true);
    try {
      const res = await medicalRecordsApi.getPatientVitals(patientId, { limit: 5 });
      setRecentVitals(res.data?.vitals || []);
    } catch {
      setRecentVitals([]);
    } finally {
      setLoadingRecent(false);
    }
  }, [open, patientId]);

  useEffect(() => {
    if (open) {
      setForm(INITIAL_FORM);
      setError('');
      loadRecent();
    }
  }, [open, loadRecent]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setError('');

    const payload = {
      patientId,
      ...(appointmentId ? { appointmentId } : {}),
    };

    let hasVital = false;
    for (const [key, config] of Object.entries(VITAL_BOUNDS)) {
      const raw = String(form[key] ?? '').trim();
      if (raw !== '') {
        const num = Number(raw);
        if (!Number.isFinite(num) || num < config.min || num > config.max) {
          setError(`${config.label} must be between ${config.min} and ${config.max}.`);
          return;
        }
        payload[key] = num;
        hasVital = true;
      }
    }

    if (!hasVital) {
      setError('Enter at least one vital sign measurement.');
      return;
    }

    if (
      payload.systolicBp !== undefined &&
      payload.diastolicBp !== undefined &&
      payload.diastolicBp >= payload.systolicBp
    ) {
      setError('Diastolic BP must be strictly less than Systolic BP.');
      return;
    }

    if (form.notes.trim()) {
      if (form.notes.trim().length > 500) {
        setError('Notes cannot exceed 500 characters.');
        return;
      }
      payload.notes = form.notes.trim();
    }

    setSubmitting(true);
    try {
      const res = await medicalRecordsApi.recordVitals(payload);
      onSuccess?.(res.data?.vitals);
      onClose?.();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to record vital signs.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title={`Record Vital Signs${patientLabel ? ` — ${patientLabel}` : ''}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert tone="rose">{error}</Alert>}

        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(VITAL_BOUNDS).map(([key, cfg]) => (
            <div key={key}>
              <Label htmlFor={`vitals-${key}`}>{cfg.label}</Label>
              <Input
                id={`vitals-${key}`}
                type="number"
                step={cfg.step}
                min={cfg.min}
                max={cfg.max}
                value={form[key]}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
              />
            </div>
          ))}
        </div>

        <div>
          <Label htmlFor="vitals-notes">Triage / Clinical Notes (Optional)</Label>
          <Input
            id="vitals-notes"
            maxLength={500}
            placeholder="Brief triage observation..."
            value={form.notes}
            onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <HeartPulse className="h-3.5 w-3.5 text-blue-600" />
            Recent Patient Vitals
          </p>
          {loadingRecent ? (
            <p className="text-xs text-slate-500">Loading recent vitals...</p>
          ) : recentVitals.length === 0 ? (
            <p className="text-xs text-slate-500">No previous vitals recorded for this patient.</p>
          ) : (
            <ul className="space-y-1 text-xs text-slate-600">
              {recentVitals.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2">
                  <span>
                    <Activity className="mr-1 inline h-3 w-3 text-slate-400" />
                    {v.systolicBp && v.diastolicBp ? `BP ${v.systolicBp}/${v.diastolicBp}` : ''}
                    {v.heartRate ? ` • HR ${v.heartRate}` : ''}
                    {v.temperatureC ? ` • Temp ${v.temperatureC}°C` : ''}
                    {v.spo2 ? ` • SpO2 ${v.spo2}%` : ''}
                  </span>
                  <span className="text-slate-400">{formatDateTime(v.recordedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Vitals'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
