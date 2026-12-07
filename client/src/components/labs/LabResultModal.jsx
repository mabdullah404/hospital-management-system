import { useEffect, useState } from 'react';
import { CheckCircle2, Plus, Trash2, Upload } from 'lucide-react';
import { labApi } from '@/services/labApi';
import { Alert } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

const FLAGS = ['Normal', 'High', 'Low', 'Critical'];
const ALLOWED_TYPES = new Set(['application/pdf', 'image/png', 'image/jpeg']);
const MAX_BYTES = 5 * 1024 * 1024;

function createEmptyResultRow() {
  return {
    parameter: '',
    value: '',
    unit: '',
    referenceRange: '',
    flag: 'Normal',
  };
}

export function LabResultModal({ open, onClose, onSuccess, labOrder }) {
  const [results, setResults] = useState([createEmptyResultRow()]);
  const [interpretation, setInterpretation] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !labOrder) return;
    setError('');
    setConfirmPublish(false);
    setSelectedFile(null);
    setResults(
      labOrder.results?.length
        ? labOrder.results.map((r) => ({
            parameter: r.parameter || '',
            value: r.value || '',
            unit: r.unit || '',
            referenceRange: r.referenceRange || '',
            flag: r.flag || 'Normal',
          }))
        : [createEmptyResultRow()]
    );
    setInterpretation(labOrder.interpretation || '');
  }, [open, labOrder]);

  function updateRow(idx, field, val) {
    setResults((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  }

  function buildNormalizedResults() {
    const filled = results.filter((r) => r.parameter.trim() || r.value.trim());
    for (let i = 0; i < filled.length; i += 1) {
      if (!filled[i].parameter.trim() || !filled[i].value.trim()) {
        return { error: `Result #${i + 1}: both parameter and value are required.` };
      }
    }
    if (interpretation.trim().length > 2000) {
      return { error: 'Interpretation cannot exceed 2000 characters.' };
    }
    return {
      normalized: filled.map((r) => ({
        parameter: r.parameter.trim(),
        value: r.value.trim(),
        ...(r.unit.trim() ? { unit: r.unit.trim() } : {}),
        ...(r.referenceRange.trim() ? { referenceRange: r.referenceRange.trim() } : {}),
        flag: r.flag || 'Normal',
      })),
    };
  }

  async function handleUploadAttachment() {
    if (!selectedFile || !labOrder || submitting) return;
    setError('');

    if (!ALLOWED_TYPES.has(selectedFile.type)) {
      setError('Only PDF, PNG, and JPEG files are supported.');
      return;
    }
    if (selectedFile.size <= 0 || selectedFile.size > MAX_BYTES) {
      setError('File size must be between 1 byte and 5 MB.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await labApi.uploadLabAttachment(labOrder.id, selectedFile);
      setSelectedFile(null);
      onSuccess?.(res.data?.labOrder, 'Attachment uploaded successfully.');
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to upload attachment.');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitResults({ publish }) {
    if (!labOrder || submitting) return;
    setError('');

    const { error: valErr, normalized } = buildNormalizedResults();
    if (valErr) {
      setError(valErr);
      setConfirmPublish(false);
      return;
    }

    const existingAttachmentCount = labOrder.attachments?.length || labOrder.attachmentFileIds?.length || 0;
    if (publish && normalized.length === 0 && existingAttachmentCount === 0) {
      setError('Cannot publish without at least one result parameter or attachment.');
      setConfirmPublish(false);
      return;
    }
    if (!publish && normalized.length === 0 && !interpretation.trim()) {
      setError('Enter at least one result parameter or interpretation to save.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await labApi.updateLabResults(labOrder.id, {
        ...(normalized.length > 0 ? { results: normalized } : {}),
        ...(interpretation.trim() ? { interpretation: interpretation.trim() } : {}),
        publish,
      });
      onSuccess?.(
        res.data?.labOrder,
        publish ? `Published ${labOrder.orderNo}.` : `Saved results for ${labOrder.orderNo}.`
      );
      onClose?.();
    } catch (err) {
      setConfirmPublish(false);
      setError(err.details?.[0]?.message || err.message || 'Failed to save lab results.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !submitting && onClose?.()}
      title={`Lab Results — ${labOrder?.orderNo || ''}`}
    >
      <div className="space-y-4">
        {error && <Alert tone="rose">{error}</Alert>}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label>Structured Result Parameters</Label>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={results.length >= 50 || submitting}
              onClick={() => setResults((p) => [...p, createEmptyResultRow()])}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Parameter
            </Button>
          </div>

          <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
            {results.map((row, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Parameter #{idx + 1}</span>
                  {results.length > 1 && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setResults((p) => p.filter((_, i) => i !== idx))}
                      className="text-xs text-rose-600 hover:text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Input
                    aria-label={`Parameter ${idx + 1}`}
                    placeholder="Parameter (e.g. Hemoglobin)"
                    value={row.parameter}
                    onChange={(e) => updateRow(idx, 'parameter', e.target.value)}
                  />
                  <Input
                    aria-label={`Value ${idx + 1}`}
                    placeholder="Value (e.g. 13.8)"
                    value={row.value}
                    onChange={(e) => updateRow(idx, 'value', e.target.value)}
                  />
                  <Input
                    aria-label={`Unit ${idx + 1}`}
                    placeholder="Unit (e.g. g/dL)"
                    value={row.unit}
                    onChange={(e) => updateRow(idx, 'unit', e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Input
                      aria-label={`Reference Range ${idx + 1}`}
                      placeholder="Range (13-17)"
                      value={row.referenceRange}
                      onChange={(e) => updateRow(idx, 'referenceRange', e.target.value)}
                    />
                    <select
                      aria-label={`Flag ${idx + 1}`}
                      value={row.flag}
                      onChange={(e) => updateRow(idx, 'flag', e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
                    >
                      {FLAGS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="lab-interpretation">Diagnostic Interpretation (Optional)</Label>
          <textarea
            id="lab-interpretation"
            rows={2}
            value={interpretation}
            onChange={(e) => setInterpretation(e.target.value)}
            placeholder="Clinical interpretation..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <Label htmlFor="lab-file-input">Attach PDF / PNG / JPEG Report (Max 5 MB)</Label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              id="lab-file-input"
              type="file"
              accept="application/pdf,image/png,image/jpeg"
              onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              className="text-xs text-slate-600"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!selectedFile || submitting}
              onClick={handleUploadAttachment}
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Attachment
            </Button>
          </div>
          {labOrder?.attachments?.length > 0 && (
            <p className="text-xs text-slate-600">
              Attached ({labOrder.attachments.length}):{' '}
              {labOrder.attachments.map((a) => a.originalName).join(', ')}
            </p>
          )}
        </div>

        {confirmPublish ? (
          <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-medium">
              Publishing permanently locks this lab report and makes results &amp; attachments visible
              to the patient. Confirm publish?
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={submitting}
                onClick={() => setConfirmPublish(false)}
              >
                Back
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={submitting}
                onClick={() => submitResults({ publish: true })}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {submitting ? 'Publishing...' : 'Confirm Publish'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => submitResults({ publish: false })}
            >
              Save Draft Results
            </Button>
            <Button type="button" disabled={submitting} onClick={() => setConfirmPublish(true)}>
              <CheckCircle2 className="h-4 w-4" />
              Publish Report
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
