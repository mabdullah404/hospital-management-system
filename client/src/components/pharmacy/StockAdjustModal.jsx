import { useEffect, useState } from 'react';
import { pharmacyApi } from '@/services/pharmacyApi';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

export function StockAdjustModal({ open, onClose, onSuccess, medication }) {
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDelta('');
    setReason('');
    setError('');
  }, [open, medication?.id]);

  const currentStock = medication?.stockQuantity ?? 0;
  const parsedDelta = Number(delta);
  const isValidInt = delta.trim() !== '' && Number.isInteger(parsedDelta) && parsedDelta !== 0;
  const projectedStock = isValidInt ? currentStock + parsedDelta : currentStock;

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || !medication) return;
    setError('');

    if (!isValidInt) {
      setError('Stock delta must be a non-zero integer (positive to add, negative to deduct).');
      return;
    }
    if (projectedStock < 0) {
      setError(`Insufficient stock. Cannot reduce below 0 (current stock: ${currentStock}).`);
      return;
    }
    if (reason.trim().length < 2) {
      setError('Adjustment reason is required (min 2 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await pharmacyApi.adjustStock(medication.id, {
        delta: parsedDelta,
        reason: reason.trim(),
      });
      onSuccess?.(res.data?.medication);
      onClose?.();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to adjust stock.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title={`Adjust Stock — ${medication?.name || ''}`}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && <Alert tone="rose">{error}</Alert>}

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
          <div>
            SKU: <span className="font-mono font-medium">{medication?.sku}</span>
          </div>
          <div className="mt-1">
            Current Stock: <span className="font-semibold">{currentStock}</span>{' '}
            {isValidInt && (
              <span className="text-slate-500">
                → Projected: <strong className={projectedStock < 0 ? 'text-rose-600' : 'text-slate-900'}>{projectedStock}</strong>
              </span>
            )}
          </div>
        </div>

        <div>
          <Label htmlFor="stock-delta">Quantity Change (Delta)</Label>
          <Input
            id="stock-delta"
            type="number"
            step="1"
            value={delta}
            onChange={(e) => setDelta(e.target.value)}
            placeholder="e.g. 25 or -5"
          />
        </div>

        <div>
          <Label htmlFor="stock-reason">Reason</Label>
          <Input
            id="stock-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Supplier restock / damaged batch"
            maxLength={300}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Updating...' : 'Apply Adjustment'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
