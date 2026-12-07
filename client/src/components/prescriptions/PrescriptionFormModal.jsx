import { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { pharmacyApi } from '@/services/pharmacyApi';
import { prescriptionApi } from '@/services/prescriptionApi';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Modal } from '@/components/ui/dialog';

const ROUTE_OPTIONS = ['Oral', 'IV', 'IM', 'Subcutaneous', 'Topical', 'Inhalation', 'Ophthalmic'];

function createEmptyMedication() {
  return {
    medicationId: null,
    name: '',
    dosage: '',
    frequency: '',
    duration: '',
    route: 'Oral',
    instructions: '',
    quantityPrescribed: '',
  };
}

export function PrescriptionFormModal({
  open,
  onClose,
  onSuccess,
  encounter = null,
  eligibleEncounters = [],
  existingPrescription = null,
}) {
  const isEditing = Boolean(existingPrescription);

  const [encounterId, setEncounterId] = useState('');
  const [medications, setMedications] = useState([createEmptyMedication()]);
  const [catalogMeds, setCatalogMeds] = useState([]);
  const [notes, setNotes] = useState('');
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    pharmacyApi
      .getMedications({ isActive: 'true', limit: 100 })
      .then((res) => {
        if (active) {
          setCatalogMeds(res.data?.medications || []);
        }
      })
      .catch(() => {
        if (active) setCatalogMeds([]);
      });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmFinalize(false);

    if (existingPrescription) {
      setEncounterId(existingPrescription.encounterId || '');
      setMedications(
        existingPrescription.medications?.length
          ? existingPrescription.medications.map((m) => ({
              medicationId: m.medicationId || null,
              name: m.name || '',
              dosage: m.dosage || '',
              frequency: m.frequency || '',
              duration: m.duration || '',
              route: m.route || 'Oral',
              instructions: m.instructions || '',
              quantityPrescribed:
                m.quantityPrescribed !== null && m.quantityPrescribed !== undefined
                  ? String(m.quantityPrescribed)
                  : '',
            }))
          : [createEmptyMedication()]
      );
      setNotes(existingPrescription.notes || '');
    } else {
      setEncounterId(encounter?.id || eligibleEncounters[0]?.id || '');
      setMedications([createEmptyMedication()]);
      setNotes('');
    }
  }, [open, existingPrescription, encounter, eligibleEncounters]);

  function updateMedication(index, field, value) {
    setMedications((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  function handleAddRow() {
    if (medications.length >= 20) return;
    setMedications((prev) => [...prev, createEmptyMedication()]);
  }

  function handleRemoveRow(index) {
    if (medications.length <= 1) return;
    setMedications((prev) => prev.filter((_, idx) => idx !== index));
  }

  function validateAndBuildMedications() {
    if (!isEditing && !encounterId) {
      return { error: 'Please select an eligible clinical encounter.' };
    }

    if (medications.length < 1 || medications.length > 20) {
      return { error: 'Prescription must contain between 1 and 20 medications.' };
    }

    const normalized = [];
    for (let i = 0; i < medications.length; i += 1) {
      const m = medications[i];
      const rowNum = i + 1;
      if (!m.name.trim()) return { error: `Medication #${rowNum}: name is required.` };
      if (m.name.trim().length > 150) {
        return { error: `Medication #${rowNum}: name cannot exceed 150 characters.` };
      }
      if (!m.dosage.trim()) return { error: `Medication #${rowNum}: dosage is required.` };
      if (!m.frequency.trim()) return { error: `Medication #${rowNum}: frequency is required.` };
      if (!m.duration.trim()) return { error: `Medication #${rowNum}: duration is required.` };
      if (!m.route.trim()) return { error: `Medication #${rowNum}: route is required.` };
      if (m.instructions.trim().length > 500) {
        return { error: `Medication #${rowNum}: instructions cannot exceed 500 characters.` };
      }

      const item = {
        ...(m.medicationId ? { medicationId: m.medicationId } : {}),
        name: m.name.trim(),
        dosage: m.dosage.trim(),
        frequency: m.frequency.trim(),
        duration: m.duration.trim(),
        route: m.route.trim(),
        ...(m.instructions.trim() ? { instructions: m.instructions.trim() } : {}),
      };

      const rawQty = String(m.quantityPrescribed || '').trim();
      if (rawQty !== '') {
        const qty = Number(rawQty);
        if (!Number.isInteger(qty) || qty < 1 || qty > 10000) {
          return {
            error: `Medication #${rowNum}: prescribed quantity must be an integer between 1 and 10000.`,
          };
        }
        item.quantityPrescribed = qty;
      }

      normalized.push(item);
    }

    if (notes.trim().length > 1000) {
      return { error: 'Prescription notes cannot exceed 1000 characters.' };
    }

    return { normalized };
  }

  async function submitPrescription({ finalizeNow }) {
    if (submitting) return;
    setError('');

    const { error: validationError, normalized } = validateAndBuildMedications();
    if (validationError) {
      setError(validationError);
      setConfirmFinalize(false);
      return;
    }

    setSubmitting(true);
    try {
      let saved;
      if (isEditing) {
        const updateRes = await prescriptionApi.updateDraftPrescription(existingPrescription.id, {
          medications: normalized,
          notes: notes.trim(),
        });
        saved = updateRes.data?.prescription;
        if (finalizeNow) {
          const finRes = await prescriptionApi.finalizePrescription(existingPrescription.id);
          saved = finRes.data?.prescription;
        }
      } else {
        const payload = {
          encounterId,
          medications: normalized,
          ...(notes.trim() ? { notes: notes.trim() } : {}),
          ...(finalizeNow ? { finalize: true } : {}),
        };
        const createRes = await prescriptionApi.createPrescription(payload);
        saved = createRes.data?.prescription;
      }
      onSuccess?.(saved);
      onClose?.();
    } catch (err) {
      setConfirmFinalize(false);
      setError(err.details?.[0]?.message || err.message || 'Failed to save prescription.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleSaveDraft(event) {
    event.preventDefault();
    submitPrescription({ finalizeNow: false });
  }

  function handleRequestFinalize() {
    setError('');
    const { error: validationError } = validateAndBuildMedications();
    if (validationError) {
      setError(validationError);
      return;
    }
    setConfirmFinalize(true);
  }

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title={
        isEditing
          ? `Edit Draft Prescription — ${existingPrescription.prescriptionNo}`
          : 'New Digital Prescription'
      }
    >
      <form onSubmit={handleSaveDraft} noValidate className="space-y-4">
        {error && <Alert tone="rose">{error}</Alert>}

        {!isEditing && !encounter && (
          <div className="space-y-1.5">
            <Label htmlFor="rx-encounter">Clinical Encounter</Label>
            <select
              id="rx-encounter"
              value={encounterId}
              onChange={(e) => setEncounterId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              required
            >
              <option value="">Select an eligible encounter...</option>
              {eligibleEncounters.map((enc) => (
                <option key={enc.id} value={enc.id}>
                  {enc.encounterNo} ({enc.status}) — {enc.chiefComplaint}
                </option>
              ))}
            </select>
          </div>
        )}

        {encounter && !isEditing && (
          <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-2.5 text-xs text-blue-900">
            Linked Encounter: <strong className="font-mono">{encounter.encounterNo}</strong> (
            {encounter.status})
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Medications ({medications.length}/20)</Label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={medications.length >= 20 || submitting}
              onClick={handleAddRow}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Medication
            </Button>
          </div>

          <div className="max-h-80 space-y-3 overflow-y-auto pr-1">
            {medications.map((med, idx) => (
              <div
                key={idx}
                className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Medication #{idx + 1}
                  </span>
                  {medications.length > 1 && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleRemoveRow(idx)}
                      aria-label={`Remove medication ${idx + 1}`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </div>

                {catalogMeds.length > 0 && (
                  <div>
                    <Label htmlFor={`med-catalog-${idx}`}>Catalog Medication (Optional)</Label>
                    <select
                      id={`med-catalog-${idx}`}
                      value={med.medicationId || ''}
                      onChange={(e) => {
                        const selectedId = e.target.value || null;
                        if (!selectedId) {
                          updateMedication(idx, 'medicationId', null);
                          return;
                        }
                        const found = catalogMeds.find((c) => c.id === selectedId);
                        setMedications((prev) =>
                          prev.map((row, rIdx) =>
                            rIdx === idx
                              ? {
                                  ...row,
                                  medicationId: selectedId,
                                  name: found ? found.name : row.name,
                                  dosage: !row.dosage && found ? found.strength : row.dosage,
                                }
                              : row
                          )
                        );
                      }}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      <option value="">Free-text / Custom Medication</option>
                      {catalogMeds.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.sku}) — Stock: {c.stockQuantity}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <Label htmlFor={`med-name-${idx}`}>Medication Name</Label>
                    <Input
                      id={`med-name-${idx}`}
                      placeholder="e.g. Amlodipine"
                      value={med.name}
                      onChange={(e) => updateMedication(idx, 'name', e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`med-dosage-${idx}`}>Dosage</Label>
                    <Input
                      id={`med-dosage-${idx}`}
                      placeholder="e.g. 5 mg"
                      value={med.dosage}
                      onChange={(e) => updateMedication(idx, 'dosage', e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`med-frequency-${idx}`}>Frequency</Label>
                    <Input
                      id={`med-frequency-${idx}`}
                      placeholder="e.g. Once daily"
                      value={med.frequency}
                      onChange={(e) => updateMedication(idx, 'frequency', e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`med-duration-${idx}`}>Duration</Label>
                    <Input
                      id={`med-duration-${idx}`}
                      placeholder="e.g. 14 days"
                      value={med.duration}
                      onChange={(e) => updateMedication(idx, 'duration', e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`med-route-${idx}`}>Route</Label>
                    <select
                      id={`med-route-${idx}`}
                      value={med.route}
                      onChange={(e) => updateMedication(idx, 'route', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
                    >
                      {ROUTE_OPTIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label htmlFor={`med-qty-${idx}`}>Qty Prescribed (Optional)</Label>
                    <Input
                      id={`med-qty-${idx}`}
                      type="number"
                      min={1}
                      max={10000}
                      placeholder="e.g. 14"
                      value={med.quantityPrescribed}
                      onChange={(e) =>
                        updateMedication(idx, 'quantityPrescribed', e.target.value)
                      }
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor={`med-instructions-${idx}`}>Instructions (Optional)</Label>
                  <Input
                    id={`med-instructions-${idx}`}
                    placeholder="e.g. Take in the morning after breakfast"
                    value={med.instructions}
                    onChange={(e) => updateMedication(idx, 'instructions', e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rx-notes">General Prescription Notes (Optional)</Label>
          <textarea
            id="rx-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Monitor blood pressure or report side effects..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {confirmFinalize ? (
          <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-medium">
              Finalizing permanently locks this prescription and makes it visible to the patient and
              care team. Confirm finalization?
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitting}
                onClick={() => setConfirmFinalize(false)}
              >
                Back
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={() => submitPrescription({ finalizeNow: true })}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {submitting ? 'Finalizing...' : 'Confirm Finalize'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="outline" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save as Draft'}
            </Button>
            <Button type="button" disabled={submitting} onClick={handleRequestFinalize}>
              <CheckCircle2 className="h-4 w-4" />
              {isEditing ? 'Save & Finalize' : 'Create & Finalize'}
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
