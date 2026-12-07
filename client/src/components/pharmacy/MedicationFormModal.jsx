import { useEffect, useState } from 'react';
import { pharmacyApi } from '@/services/pharmacyApi';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

const FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Ointment', 'Drops', 'Other'];

export function MedicationFormModal({
  open,
  onClose,
  onSuccess,
  existingMedication = null,
  priceOnly = false,
}) {
  const isEditing = Boolean(existingMedication);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [form, setForm] = useState('Tablet');
  const [strength, setStrength] = useState('');
  const [stockQuantity, setStockQuantity] = useState('0');
  const [reorderLevel, setReorderLevel] = useState('10');
  const [amountMinor, setAmountMinor] = useState('');
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (existingMedication) {
      setSku(existingMedication.sku || '');
      setName(existingMedication.name || '');
      setGenericName(existingMedication.genericName || '');
      setForm(existingMedication.form || 'Tablet');
      setStrength(existingMedication.strength || '');
      setStockQuantity(String(existingMedication.stockQuantity ?? 0));
      setReorderLevel(String(existingMedication.reorderLevel ?? 10));
      setAmountMinor(String(existingMedication.unitPrice?.amountMinor ?? 0));
      setCurrencyCode(existingMedication.unitPrice?.currencyCode || 'USD');
      setIsActive(existingMedication.isActive ?? true);
    } else {
      setSku('');
      setName('');
      setGenericName('');
      setForm('Tablet');
      setStrength('');
      setStockQuantity('0');
      setReorderLevel('10');
      setAmountMinor('');
      setCurrencyCode('USD');
      setIsActive(true);
    }
  }, [open, existingMedication]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setError('');

    const parsedMinor = Number(amountMinor);
    if (!Number.isInteger(parsedMinor) || parsedMinor < 0) {
      setError('Unit price (minor units) must be a non-negative integer.');
      return;
    }

    if (priceOnly && isEditing) {
      setSubmitting(true);
      try {
        const res = await pharmacyApi.updateMedication(existingMedication.id, {
          unitPrice: {
            amountMinor: parsedMinor,
            currencyCode: currencyCode.trim().toUpperCase() || 'USD',
          },
        });
        onSuccess?.(res.data?.medication);
        onClose?.();
      } catch (err) {
        setError(err.details?.[0]?.message || err.message || 'Failed to update medication price.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (sku.trim().length < 2) {
      setError('SKU must be at least 2 characters.');
      return;
    }
    if (name.trim().length < 2) {
      setError('Medication name must be at least 2 characters.');
      return;
    }
    if (!strength.trim()) {
      setError('Strength is required.');
      return;
    }

    const parsedReorder = Number(reorderLevel);
    if (!Number.isInteger(parsedReorder) || parsedReorder < 0) {
      setError('Reorder level must be a non-negative integer.');
      return;
    }

    const parsedStock = Number(stockQuantity);
    if (!isEditing && (!Number.isInteger(parsedStock) || parsedStock < 0)) {
      setError('Initial stock quantity must be a non-negative integer.');
      return;
    }

    setSubmitting(true);
    try {
      const unitPrice = {
        amountMinor: parsedMinor,
        currencyCode: currencyCode.trim().toUpperCase() || 'USD',
      };
      if (isEditing) {
        const res = await pharmacyApi.updateMedication(existingMedication.id, {
          sku: sku.trim().toUpperCase(),
          name: name.trim(),
          genericName: genericName.trim(),
          form,
          strength: strength.trim(),
          reorderLevel: parsedReorder,
          unitPrice,
          isActive,
        });
        onSuccess?.(res.data?.medication);
      } else {
        const res = await pharmacyApi.createMedication({
          sku: sku.trim().toUpperCase(),
          name: name.trim(),
          genericName: genericName.trim(),
          form,
          strength: strength.trim(),
          stockQuantity: parsedStock,
          reorderLevel: parsedReorder,
          unitPrice,
          isActive,
        });
        onSuccess?.(res.data?.medication);
      }
      onClose?.();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to save medication.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title={
        priceOnly && isEditing
          ? `Update Unit Price — ${existingMedication?.sku}`
          : isEditing
            ? `Edit Medication — ${existingMedication?.sku}`
            : 'Add Medication'
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && <Alert tone="rose">{error}</Alert>}

        {!priceOnly && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="med-sku">SKU</Label>
                <Input
                  id="med-sku"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="MED-AMLO-5MG"
                />
              </div>
              <div>
                <Label htmlFor="med-form">Dosage Form</Label>
                <select
                  id="med-form"
                  value={form}
                  onChange={(e) => setForm(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  {FORMS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="med-name">Medication Name</Label>
                <Input
                  id="med-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Amlodipine 5mg"
                />
              </div>
              <div>
                <Label htmlFor="med-generic">Generic Name (Optional)</Label>
                <Input
                  id="med-generic"
                  value={genericName}
                  onChange={(e) => setGenericName(e.target.value)}
                  placeholder="Amlodipine Besylate"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="med-strength">Strength</Label>
                <Input
                  id="med-strength"
                  value={strength}
                  onChange={(e) => setStrength(e.target.value)}
                  placeholder="5 mg"
                />
              </div>
              {!isEditing && (
                <div>
                  <Label htmlFor="med-stock">Initial Stock</Label>
                  <Input
                    id="med-stock"
                    type="number"
                    min="0"
                    step="1"
                    value={stockQuantity}
                    onChange={(e) => setStockQuantity(e.target.value)}
                  />
                </div>
              )}
              <div>
                <Label htmlFor="med-reorder">Reorder Level</Label>
                <Input
                  id="med-reorder"
                  type="number"
                  min="0"
                  step="1"
                  value={reorderLevel}
                  onChange={(e) => setReorderLevel(e.target.value)}
                />
              </div>
            </div>
          </>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="med-amount-minor">Unit Price (Minor Units, e.g. cents)</Label>
            <Input
              id="med-amount-minor"
              type="number"
              min="0"
              step="1"
              value={amountMinor}
              onChange={(e) => setAmountMinor(e.target.value)}
              placeholder="450"
            />
          </div>
          <div>
            <Label htmlFor="med-currency">Currency Code</Label>
            <Input
              id="med-currency"
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
              maxLength={3}
              disabled={priceOnly}
            />
          </div>
        </div>

        {!priceOnly && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            Active in catalog
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? 'Saving...'
              : priceOnly
                ? 'Update Price'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Medication'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
