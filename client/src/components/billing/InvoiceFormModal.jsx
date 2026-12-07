import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { billingApi } from '@/services/billingApi';
import { formatMinorMoney } from '@/utils/money';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

export function InvoiceFormModal({
  open,
  onClose,
  onSuccess,
  patients = [],
  services = [],
  admissions = [],
  settings = { currencyCode: 'USD', minorUnitDigits: 2 },
  isAccountant = false,
  existingDraft = null,
}) {
  const isEditing = Boolean(existingDraft);
  const activeServices = services.filter((s) => s.isActive);

  const [patientId, setPatientId] = useState('');
  const [admissionId, setAdmissionId] = useState('');
  const [items, setItems] = useState([{ serviceId: '', quantity: '1' }]);
  const [discountAmountMinor, setDiscountAmountMinor] = useState('0');
  const [asDraft, setAsDraft] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (existingDraft) {
      setPatientId(existingDraft.patient?.id || '');
      setItems(
        existingDraft.lineItems?.length
          ? existingDraft.lineItems.map((i) => ({
              serviceId: i.serviceId,
              quantity: String(i.quantity),
            }))
          : [{ serviceId: activeServices[0]?.id || '', quantity: '1' }]
      );
      setDiscountAmountMinor(String(existingDraft.discountAmountMinor ?? 0));
      setAsDraft(true);
    } else {
      setPatientId(patients[0]?.id || '');
      setAdmissionId('');
      setItems([{ serviceId: activeServices[0]?.id || '', quantity: '1' }]);
      setDiscountAmountMinor('0');
      setAsDraft(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existingDraft]);

  useEffect(() => {
    if (!open || isEditing) return;
    if (!patientId && patients[0]?.id) {
      setPatientId(patients[0].id);
    }
    if (items.length === 1 && !items[0].serviceId && activeServices[0]?.id) {
      setItems([{ serviceId: activeServices[0].id, quantity: '1' }]);
    }
  }, [open, isEditing, patientId, patients, items, activeServices]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setError('');

    if (!isEditing && !patientId) {
      setError('Please select a patient.');
      return;
    }

    const normalizedItems = [];
    for (let i = 0; i < items.length; i += 1) {
      const row = items[i];
      if (!row.serviceId) {
        setError(`Item #${i + 1}: please select a service.`);
        return;
      }
      const qty = Number(row.quantity);
      if (!Number.isInteger(qty) || qty < 1) {
        setError(`Item #${i + 1}: quantity must be an integer >= 1.`);
        return;
      }
      normalizedItems.push({ serviceId: row.serviceId, quantity: qty });
    }

    const parsedDiscount = isAccountant ? Number(discountAmountMinor || 0) : 0;
    if (isAccountant && (!Number.isInteger(parsedDiscount) || parsedDiscount < 0)) {
      setError('Discount (minor units) must be a non-negative integer.');
      return;
    }

    setSubmitting(true);
    try {
      let res;
      if (isEditing) {
        res = await billingApi.updateDraftInvoice(existingDraft.id, {
          items: normalizedItems,
          discountAmountMinor: parsedDiscount,
        });
      } else {
        res = await billingApi.createInvoice({
          patientId,
          ...(admissionId ? { admissionId } : {}),
          items: normalizedItems,
          ...(isAccountant ? { discountAmountMinor: parsedDiscount, asDraft } : {}),
        });
      }
      onSuccess?.(res.data?.invoice);
      onClose?.();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to save invoice.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title={isEditing ? `Edit Draft — ${existingDraft?.invoiceNo}` : 'Create Invoice'}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && <Alert tone="rose">{error}</Alert>}

        {!isEditing && (
          <div>
            <Label htmlFor="inv-patient">Patient</Label>
            <select
              id="inv-patient"
              value={patientId}
              onChange={(e) => {
                setPatientId(e.target.value);
                setAdmissionId('');
              }}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName || `${p.firstName || ''} ${p.lastName || ''}`.trim()} ({p.mrn})
                </option>
              ))}
            </select>
          </div>
        )}

        {!isEditing &&
          admissions.filter(
            (a) => a.patient?.id === patientId && a.status !== 'Admission_Cancelled'
          ).length > 0 && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <Label htmlFor="inv-admission">Linked Inpatient Admission (Optional)</Label>
              <div className="flex flex-wrap gap-2">
                <select
                  id="inv-admission"
                  value={admissionId}
                  onChange={(e) => setAdmissionId(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">None (Outpatient / General)</option>
                  {admissions
                    .filter(
                      (a) => a.patient?.id === patientId && a.status !== 'Admission_Cancelled'
                    )
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.admissionNo} — {a.currentWard?.name || a.requestedWardType} (
                        {a.status.replaceAll('_', ' ')})
                      </option>
                    ))}
                </select>
                {(() => {
                  const selectedAdm = admissions.find((a) => a.id === admissionId);
                  const rateSvcId = selectedAdm?.currentWard?.dailyRateServiceId;
                  if (!selectedAdm || !rateSvcId || !selectedAdm.admittedAt) return null;
                  return (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const startMs = new Date(selectedAdm.admittedAt).getTime();
                        const endMs = selectedAdm.dischargedAt
                          ? new Date(selectedAdm.dischargedAt).getTime()
                          : Date.now();
                        const days = Math.max(1, Math.ceil((endMs - startMs) / 86400000));
                        setItems((prev) => {
                          const hasRate = prev.some((r) => r.serviceId === rateSvcId);
                          if (hasRate) {
                            return prev.map((r) =>
                              r.serviceId === rateSvcId ? { ...r, quantity: String(days) } : r
                            );
                          }
                          if (prev.length === 1 && !prev[0].serviceId) {
                            return [{ serviceId: rateSvcId, quantity: String(days) }];
                          }
                          return [...prev, { serviceId: rateSvcId, quantity: String(days) }];
                        });
                      }}
                    >
                      Calculate Bed Stay
                    </Button>
                  );
                })()}
              </div>
            </div>
          )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Service Items ({settings.currencyCode})</Label>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                setItems((prev) => [...prev, { serviceId: activeServices[0]?.id || '', quantity: '1' }])
              }
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add Item
            </Button>
          </div>

          {items.map((row, idx) => (
            <div key={idx} className="flex items-end gap-2">
              <div className="flex-1">
                <Label htmlFor={`inv-svc-${idx}`}>Service</Label>
                <select
                  id={`inv-svc-${idx}`}
                  value={row.serviceId}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, serviceId: e.target.value } : r))
                    )
                  }
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">Select service...</option>
                  {activeServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name} ({formatMinorMoney(s.unitPrice?.amountMinor, s.unitPrice?.currencyCode, settings.minorUnitDigits)}, Tax {s.taxRatePercent}%)
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-24">
                <Label htmlFor={`inv-qty-${idx}`}>Qty</Label>
                <Input
                  id={`inv-qty-${idx}`}
                  type="number"
                  min="1"
                  step="1"
                  value={row.quantity}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
                    )
                  }
                />
              </div>
              {items.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove item ${idx + 1}`}
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4 text-rose-600" />
                </Button>
              )}
            </div>
          ))}
        </div>

        {isAccountant && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="inv-discount">Discount (Minor Units)</Label>
              <Input
                id="inv-discount"
                type="number"
                min="0"
                step="1"
                value={discountAmountMinor}
                onChange={(e) => setDiscountAmountMinor(e.target.value)}
              />
            </div>
            {!isEditing && (
              <label className="mt-6 flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={asDraft}
                  onChange={(e) => setAsDraft(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Save as Draft
              </label>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting
              ? 'Saving...'
              : isEditing
                ? 'Update Draft'
                : asDraft
                  ? 'Create Draft'
                  : 'Create & Issue Invoice'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
