import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FlaskConical,
  Lock,
  Plus,
  TestTube2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { aiApi } from '@/services/aiApi';
import { labApi } from '@/services/labApi';
import { patientApi } from '@/services/patientApi';
import { serviceCatalogApi } from '@/services/serviceCatalogApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { AiAssistPanel } from '@/components/ai/AiAssistPanel';
import { LabOrderModal } from '@/components/labs/LabOrderModal';
import { LabResultModal } from '@/components/labs/LabResultModal';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

function statusTone(status) {
  if (status === 'Published') return 'emerald';
  if (status === 'Cancelled') return 'rose';
  if (status === 'In_Progress' || status === 'Sample_Collected') return 'blue';
  return 'amber';
}

export function LabsPage() {
  const { user } = useAuth();
  const isDoctor = user?.role === ROLES.DOCTOR;
  const isNurse = user?.role === ROLES.NURSE;
  const canPublishOrAttach =
    isDoctor || (isNurse && user?.permissions?.canPublishLabResults === true);

  const [labOrders, setLabOrders] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [page, setPage] = useState(1);

  const [patients, setPatients] = useState([]);
  const [labServices, setLabServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [mutatingId, setMutatingId] = useState('');

  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [resultTarget, setResultTarget] = useState(null);

  const loadLabs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await labApi.getLabs({
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(priorityFilter ? { priority: priorityFilter } : {}),
        page,
        limit: 20,
      });
      setLabOrders(res.data?.labOrders || []);
      setMeta(res.data?.meta || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.message || 'Unable to load laboratory orders.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, page]);

  useEffect(() => {
    loadLabs();
  }, [loadLabs]);

  useEffect(() => {
    if (!isDoctor) return;
    Promise.all([
      patientApi.listPatients({ page: 1, limit: 100 }),
      serviceCatalogApi.getServices({ category: 'laboratory', isActive: 'true', limit: 100 }),
    ])
      .then(([patRes, svcRes]) => {
        setPatients(patRes.data?.patients || []);
        setLabServices(svcRes.data?.services || []);
      })
      .catch(() => {});
  }, [isDoctor]);

  async function handleStatusTransition(labId, nextStatus) {
    if (mutatingId) return;
    setMutatingId(labId);
    setError('');
    setFeedback('');
    try {
      const res = await labApi.updateLabStatus(labId, nextStatus);
      setFeedback(
        `Updated ${res.data?.labOrder?.orderNo || ''} to ${res.data?.labOrder?.status || nextStatus}.`
      );
      await loadLabs();
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Failed to update status.');
    } finally {
      setMutatingId('');
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              {isNurse ? 'Laboratory Sample Queue' : 'Laboratory Orders & Results'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isDoctor
                ? 'Order laboratory diagnostics, track processing, and publish verified reports.'
                : canPublishOrAttach
                  ? 'Manage sample collection, processing, and authorized result publication.'
                  : 'Track sample collection and laboratory processing status for care-scope patients.'}
            </p>
          </div>
          {isDoctor && (
            <Button onClick={() => setOrderModalOpen(true)}>
              <Plus className="h-4 w-4" />
              New Lab Order
            </Button>
          )}
        </div>

        {error && <Alert tone="rose">{error}</Alert>}
        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <Card>
          <CardContent className="flex flex-wrap items-end gap-4 pt-5">
            <div className="min-w-[180px] space-y-1">
              <label htmlFor="lab-status-filter" className="text-xs font-medium text-slate-600">
                Status
              </label>
              <select
                id="lab-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">All Statuses</option>
                <option value="Ordered">Ordered</option>
                <option value="Sample_Collected">Sample Collected</option>
                <option value="In_Progress">In Progress</option>
                <option value="Published">Published</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <div className="min-w-[160px] space-y-1">
              <label htmlFor="lab-priority-filter" className="text-xs font-medium text-slate-600">
                Priority
              </label>
              <select
                id="lab-priority-filter"
                value={priorityFilter}
                onChange={(e) => {
                  setPriorityFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">All Priorities</option>
                <option value="Routine">Routine</option>
                <option value="Urgent">Urgent</option>
                <option value="STAT">STAT</option>
              </select>
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setStatusFilter('');
                setPriorityFilter('');
                setPage(1);
              }}
            >
              Reset
            </Button>
          </CardContent>
        </Card>

        {loading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              Loading laboratory orders...
            </CardContent>
          </Card>
        ) : labOrders.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-500">
              No laboratory orders found within your care scope.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {labOrders.map((lab) => {
              const isTerminal = lab.status === 'Published' || lab.status === 'Cancelled';
              return (
                <Card key={lab.id}>
                  <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="flex items-center gap-2 text-base">
                          <FlaskConical className="h-4 w-4 text-blue-600" />
                          <span className="font-mono">{lab.orderNo}</span>
                          <span>— {lab.testName}</span>
                        </CardTitle>
                        <Badge tone={statusTone(lab.status)}>{lab.status}</Badge>
                        <Badge tone={lab.priority === 'STAT' ? 'rose' : 'slate'}>
                          {lab.priority}
                        </Badge>
                        {lab.status === 'Published' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <Lock className="h-3.5 w-3.5" />
                            Published (Read-Only)
                          </span>
                        )}
                      </div>
                      <CardDescription className="mt-1">
                        {lab.patient
                          ? `${lab.patient.fullName} (${lab.patient.mrn})`
                          : 'Assigned Patient'}{' '}
                        • Ordered by {lab.orderedByDoctor?.fullName || 'Clinician'}
                        {lab.publisher?.fullName
                          ? ` • Published by ${lab.publisher.fullName}`
                          : ''}
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isNurse && lab.status === 'Ordered' && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={mutatingId === lab.id}
                          onClick={() => handleStatusTransition(lab.id, 'Sample_Collected')}
                        >
                          <TestTube2 className="h-3.5 w-3.5" />
                          Collect Sample
                        </Button>
                      )}
                      {lab.status === 'Sample_Collected' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={mutatingId === lab.id}
                          onClick={() => handleStatusTransition(lab.id, 'In_Progress')}
                        >
                          Start Processing
                        </Button>
                      )}
                      {canPublishOrAttach && !isTerminal && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setResultTarget(lab)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Enter / Publish Results
                        </Button>
                      )}
                      {isDoctor && !isTerminal && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={mutatingId === lab.id}
                          onClick={() => handleStatusTransition(lab.id, 'Cancelled')}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </Button>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 text-xs">
                    {lab.clinicalIndication && (
                      <p className="text-slate-600">
                        <span className="font-semibold text-slate-700">Indication:</span>{' '}
                        {lab.clinicalIndication}
                      </p>
                    )}

                    {lab.results?.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-slate-200">
                        <table className="w-full text-left">
                          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Parameter</th>
                              <th className="px-3 py-2 font-semibold">Value</th>
                              <th className="px-3 py-2 font-semibold">Reference</th>
                              <th className="px-3 py-2 font-semibold">Flag</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 bg-white">
                            {lab.results.map((r, idx) => (
                              <tr key={idx}>
                                <td className="px-3 py-2 font-medium text-slate-900">
                                  {r.parameter}
                                </td>
                                <td className="px-3 py-2 text-slate-800">
                                  {r.value} {r.unit}
                                </td>
                                <td className="px-3 py-2 text-slate-500">
                                  {r.referenceRange || '—'}
                                </td>
                                <td className="px-3 py-2">
                                  <Badge
                                    tone={
                                      r.flag === 'Critical' || r.flag === 'High'
                                        ? 'rose'
                                        : r.flag === 'Low'
                                          ? 'amber'
                                          : 'emerald'
                                    }
                                  >
                                    {r.flag}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {lab.interpretation && (
                      <p className="text-slate-700">
                        <span className="font-semibold">Interpretation:</span> {lab.interpretation}
                      </p>
                    )}

                    {lab.attachments?.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {lab.attachments.map((att) => (
                          <a
                            key={att.id}
                            href={labApi.getFileDownloadUrl(att.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-medium text-blue-700 hover:bg-blue-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {att.originalName}
                          </a>
                        ))}
                      </div>
                    )}

                    {isDoctor && lab.status === 'Published' && (
                      <AiAssistPanel
                        title="AI Lab Report Summarizer"
                        description="Generate a de-identified assistive summary of structured lab findings."
                        buttonLabel="Summarize Report"
                        isClinicalReview
                        onInvoke={() => aiApi.summarizeReport(lab.id)}
                      />
                    )}
                  </CardContent>
                </Card>
              );
            })}

            {meta.totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-slate-600">
                <span>
                  Page {meta.page} of {meta.totalPages} ({meta.total} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <LabOrderModal
        open={orderModalOpen}
        onClose={() => setOrderModalOpen(false)}
        patients={patients}
        labServices={labServices}
        onSuccess={(created) => {
          setFeedback(`Created laboratory order ${created?.orderNo || ''}.`);
          loadLabs();
        }}
      />

      <LabResultModal
        open={Boolean(resultTarget)}
        onClose={() => setResultTarget(null)}
        labOrder={resultTarget}
        onSuccess={(updated, msg) => {
          setFeedback(msg || 'Updated laboratory order.');
          if (updated && resultTarget && updated.status !== 'Published') {
            setResultTarget(updated);
          } else {
            setResultTarget(null);
          }
          loadLabs();
        }}
      />
    </AppShell>
  );
}
