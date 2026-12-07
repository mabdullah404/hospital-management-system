import { useState } from 'react';
import { RefreshCw, ShieldAlert, Sparkles } from 'lucide-react';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

function formatAiError(err) {
  if (err?.status === 429 || err?.code === 'TOO_MANY_REQUESTS') {
    return 'AI rate limit reached (20 requests per 15 minutes). Please wait a moment and try again.';
  }
  if (err?.status === 503 || err?.code === 'SERVICE_UNAVAILABLE') {
    return 'AI Assistant is currently unavailable (offline or unconfigured). All core HMS workflows remain fully usable.';
  }
  return err?.message || 'Unable to generate AI assistance right now.';
}

function renderListItem(item, index) {
  if (typeof item === 'string') {
    return (
      <li key={index} className="text-sm text-slate-700">
        {item}
      </li>
    );
  }
  if (item && typeof item === 'object') {
    const label = item.parameter || item.medication || 'Item';
    const tag = item.flag || item.purpose || '';
    const detail = item.note || item.usageNote || '';
    return (
      <li key={index} className="text-sm text-slate-700">
        <span className="font-medium text-slate-900">{label}</span>
        {tag ? <span className="ml-1.5 text-xs font-semibold text-indigo-700">({tag})</span> : null}
        {detail ? <span className="ml-1.5 text-slate-600">— {detail}</span> : null}
      </li>
    );
  }
  return null;
}

export function AiAssistPanel({
  title,
  description,
  buttonLabel = 'Generate AI Assist',
  onInvoke,
  disabled = false,
  disabledReason = '',
  isClinicalReview = false,
  isNonDiagnostic = false,
  children = null,
  onResultReady = null,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  async function handleRun() {
    if (loading || disabled || !onInvoke) return;
    setLoading(true);
    setError('');
    try {
      const response = await onInvoke();
      const data = response?.data ?? response;
      setResult(data);
      onResultReady?.(data);
    } catch (err) {
      setError(formatAiError(err));
    } finally {
      setLoading(false);
    }
  }

  const primaryText =
    result?.summary ||
    result?.explanation ||
    result?.structuredReason ||
    result?.insights ||
    '';

  const listSections = [
    { label: 'Flagged Parameters', items: result?.flaggedParameters },
    { label: 'Key Highlights', items: result?.keyHighlights },
    { label: 'Medication Breakdown', items: result?.medicationBreakdown },
    { label: 'Questions for Your Doctor', items: result?.questionsForDoctor },
    { label: 'Suggested Departments', items: result?.suggestedDepartments },
    { label: 'Recommended Intake Questions', items: result?.recommendedQuestions },
    { label: 'Key Trends', items: result?.trends },
    { label: 'Recommendations', items: result?.recommendations },
  ].filter((sec) => Array.isArray(sec.items) && sec.items.length > 0);

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-600" />
            <h4 className="text-sm font-semibold text-slate-900">{title}</h4>
            <Badge tone="blue">Assistive AI</Badge>
            {(isClinicalReview || result?.requiresDoctorReview) && (
              <Badge tone="amber">Requires Doctor Review</Badge>
            )}
            {isNonDiagnostic && <Badge tone="slate">Non-Diagnostic</Badge>}
          </div>
          {description && <p className="mt-1 text-xs text-slate-600">{description}</p>}
        </div>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={loading || disabled}
          onClick={handleRun}
        >
          <Sparkles className="mr-1.5 h-3.5 w-3.5 text-indigo-600" />
          {loading ? 'Generating...' : result ? 'Regenerate' : buttonLabel}
        </Button>
      </div>

      {children}

      {disabled && disabledReason && (
        <p className="text-xs text-slate-500">{disabledReason}</p>
      )}

      {loading && (
        <div
          className="space-y-2 rounded-lg border border-indigo-100 bg-white p-3"
          aria-busy="true"
          aria-label="Generating AI assistance"
        >
          <div className="h-3 w-3/4 animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-full animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-5/6 animate-pulse rounded bg-slate-200" />
        </div>
      )}

      {error && (
        <Alert tone="amber">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{error}</span>
            <Button type="button" size="sm" variant="ghost" onClick={handleRun} disabled={loading || disabled}>
              <RefreshCw className="mr-1 h-3.5 w-3.5" />
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {result && !loading && (
        <div className="space-y-3 rounded-lg border border-indigo-200 bg-white p-3.5">
          {(isClinicalReview || result.requiresDoctorReview) && (
            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Doctor Review Required:</strong> Verify all AI-assisted observations against source clinical records before making medical decisions.
              </span>
            </div>
          )}

          {primaryText && <p className="text-sm leading-relaxed text-slate-800">{primaryText}</p>}

          {listSections.map((sec) => (
            <div key={sec.label}>
              <h5 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {sec.label}
              </h5>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {sec.items.map((item, idx) => renderListItem(item, idx))}
              </ul>
            </div>
          ))}

          {result.disclaimer && (
            <p className="border-t border-slate-100 pt-2 text-xs font-medium text-slate-500">
              Disclaimer: {result.disclaimer}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
