import { useCallback, useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { auditLogsApi } from '@/services/auditLogsApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

const DOMAINS = ['auth', 'rbac', 'admin', 'clinical', 'pharmacy', 'admission', 'billing', 'ai', 'file'];
const OUTCOMES = ['SUCCESS', 'DENIED', 'FAILURE'];

export function AuditLogsPage() {
  const { user } = useAuth();
  const isAccountant = user?.role === ROLES.ACCOUNTANT;

  const [domain, setDomain] = useState(isAccountant ? 'billing' : '');
  const [outcome, setOutcome] = useState('');
  const [action, setAction] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    if (fromDate && toDate && fromDate > toDate) {
      setError('"From" date must be less than or equal to "To" date.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await auditLogsApi.getAuditLogs({
        ...(isAccountant ? { domain: 'billing' } : domain ? { domain } : {}),
        ...(outcome ? { outcome } : {}),
        ...(action.trim() ? { action: action.trim() } : {}),
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
        page,
        limit: 20,
      });
      setLogs(res.data?.logs || []);
      setMeta(res.data?.meta || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [isAccountant, domain, outcome, action, fromDate, toDate, page]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Security &amp; Audit Logs
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Immutable append-only activity log with non-PHI metadata.
            </p>
          </div>
          {isAccountant && <Badge tone="blue">Billing Domain Locked</Badge>}
        </div>

        <Card>
          <CardContent className="pt-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <Label htmlFor="audit-domain">Domain</Label>
                <select
                  id="audit-domain"
                  disabled={isAccountant}
                  value={isAccountant ? 'billing' : domain}
                  onChange={(e) => {
                    setDomain(e.target.value);
                    setPage(1);
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 disabled:bg-slate-100"
                >
                  {!isAccountant && <option value="">All Domains</option>}
                  {DOMAINS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="audit-outcome">Outcome</Label>
                <select
                  id="audit-outcome"
                  value={outcome}
                  onChange={(e) => {
                    setOutcome(e.target.value);
                    setPage(1);
                  }}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">All Outcomes</option>
                  {OUTCOMES.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label htmlFor="audit-action">Action</Label>
                <Input
                  id="audit-action"
                  value={action}
                  onChange={(e) => {
                    setAction(e.target.value);
                    setPage(1);
                  }}
                  placeholder="e.g. INVOICE_CREATED"
                />
              </div>
              <div>
                <Label htmlFor="audit-from">From</Label>
                <Input
                  id="audit-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <div>
                <Label htmlFor="audit-to">To</Label>
                <Input
                  id="audit-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {error && <Alert tone="rose">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-blue-600" />
              Audit Entries ({meta.total ?? logs.length})
            </CardTitle>
            <CardDescription>
              Page {meta.page || 1} of {meta.totalPages || 1}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-slate-500">Loading audit logs...</p>
            ) : logs.length === 0 ? (
              <p className="text-sm text-slate-500">No audit log entries match the filters.</p>
            ) : (
              <div className="space-y-3">
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200 text-sm">
                    <thead>
                      <tr className="text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-2 pr-4">Timestamp</th>
                        <th className="py-2 pr-4">Domain</th>
                        <th className="py-2 pr-4">Action</th>
                        <th className="py-2 pr-4">Actor</th>
                        <th className="py-2 pr-4">Outcome</th>
                        <th className="py-2">Metadata</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-4 font-mono text-xs text-slate-600">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge tone="slate">{log.domain}</Badge>
                          </td>
                          <td className="py-2.5 pr-4 font-mono text-xs font-medium text-slate-900">
                            {log.action}
                          </td>
                          <td className="py-2.5 pr-4 text-xs text-slate-700">
                            {log.actor?.fullName || log.actorRole} ({log.actorRole})
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge
                              tone={
                                log.outcome === 'SUCCESS'
                                  ? 'emerald'
                                  : log.outcome === 'DENIED'
                                    ? 'amber'
                                    : 'rose'
                              }
                            >
                              {log.outcome}
                            </Badge>
                          </td>
                          <td className="py-2.5 font-mono text-xs text-slate-600">
                            {JSON.stringify(log.metadata || {})}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={(meta.page || 1) <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={(meta.page || 1) >= (meta.totalPages || 1)}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
