import { useEffect, useState } from 'react';
import { pharmacyApi } from '@/services/pharmacyApi';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

export function DispenseModal({ open, onClose, onSuccess, prescription }) {
  const [quantities, setQuantities] = useState({});
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !prescription) return;
    setError('');
    setNotes('');
    const initial = {};
    (prescription.medications || []).forEach((item) => {
      if (item.medicationId && !initial[item.medicationId]) {
        const remaining =
          item.quantityPrescribed !== null && item.quantityPrescribed !== undefined
            ? Math.max(0, item.quantityPrescribed - (item.quantityDispensed || 0))
            : 1;
        initial[item.medicationId] = remaining > 0 ? String(remaining) : '0';
      }
    });
    setQuantities(initial);
  }, [open, prescription]);

  const linkedItems = (prescription?.medications || []).filter((m) => Boolean(m.medicationId));
  const unlinkedItems = (prescription?.medications || []).filter((m) => !m.medicationId);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || !prescription) return;
    setError('');

    const itemsToDispense = [];
    for (const [medicationId, rawVal] of Object.entries(quantities)) {
      const trimmed = String(rawVal || '').trim();
      if (!trimmed || trimmed === '0') continue;
      const qty = Number(trimmed);
      if (!Number.isInteger(qty) || qty < 1) {
        setError('Dispense quantities must be positive integers.');
        return;
      }
      itemsToDispense.push({ medicationId, quantityDispensed: qty });
    }

    if (itemsToDispense.length === 0) {
      setError('Enter at least one catalog-linked medication quantity (>= 1) to dispense.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await pharmacyApi.dispensePrescription(prescription.id, {
        items: itemsToDispense,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      onSuccess?.(res.data?.prescription);
      onClose?.();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to dispense prescription.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title={`Dispense Medications — ${prescription?.prescriptionNo || ''}`}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && <Alert tone="rose">{error}</Alert>}

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          Patient: <span className="font-medium text-slate-900">{prescription?.patient?.fullName}</span>{' '}
          <span className="font-mono text-xs text-slate-500">({prescription?.patient?.mrn})</span>
        </div>

        <div className="space-y-2.5">
          {linkedItems.map((item, idx) => {
            const dispensed = item.quantityDispensed || 0;
            const prescribed = item.quantityPrescribed;
            const remaining =
              prescribed !== null && prescribed !== undefined ? Math.max(0, prescribed - dispensed) : null;
            return (
              <div
                key={`${item.medicationId}-${idx}`}
                className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="text-sm">
                  <div className="font-medium text-slate-900">
                    {item.name} ({item.dosage})
                  </div>
                  <div className="text-xs text-slate-500">
                    {item.frequency} • {item.duration} • Dispensed: {dispensed}
                    {prescribed !== null && prescribed !== undefined ? ` / ${prescribed}` : ''}
                  </div>
                </div>
                <div className="w-28 shrink-0">
                  <Label htmlFor={`dispense-qty-${item.medicationId}`}>Dispense Qty</Label>
                  <Input
                    id={`dispense-qty-${item.medicationId}`}
                    type="number"
                    min="0"
                    max={remaining !== null ? remaining : undefined}
                    step="1"
                    disabled={remaining === 0}
                    value={quantities[item.medicationId] ?? '0'}
                    onChange={(e) =>
                      setQuantities((prev) => ({
                        ...prev,
                        [item.medicationId]: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            );
          })}

          {unlinkedItems.map((item, idx) => (
            <div
              key={`unlinked-${idx}`}
              className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-sm"
            >
              <div>
                <div className="font-medium text-slate-900">
                  {item.name} ({item.dosage})
                </div>
                <div className="text-xs text-amber-800">
                  Free-text item (not linked to catalog SKU — cannot deduct inventory)
                </div>
              </div>
              <Badge tone="amber">Unlinked</Badge>
            </div>
          ))}
        </div>

        <div>
          <Label htmlFor="dispense-notes">Dispensing Notes (Optional)</Label>
          <Input
            id="dispense-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Counseling or batch note..."
            maxLength={500}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || linkedItems.length === 0}>
            {submitting ? 'Dispensing...' : 'Confirm Dispense'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
