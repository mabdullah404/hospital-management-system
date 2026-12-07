import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardList } from 'lucide-react';
import { pharmacyApi } from '@/services/pharmacyApi';
import { AppShell } from '@/components/layout/AppShell';
import { DispenseModal } from '@/components/pharmacy/DispenseModal';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const STATUS_FILTERS = ['Pending', 'Partially_Dispensed', 'Dispensed', 'All'];

function statusTone(status) {
  if (status === 'Dispensed') return 'emerald';
  if (status === 'Partially_Dispensed') return 'amber';
  return 'blue';
}

export function PharmacyDispensePage() {
  const [prescriptions, setPrescriptions] = useState([]);
  const [dispenseStatus, setDispenseStatus] = useState('Pending');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [activeRx, setActiveRx] = useState(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await pharmacyApi.getDispenseQueue({
        dispenseStatus,
        ...(search.trim() ? { search: search.trim() } : {}),
        limit: 50,
      });
      setPrescriptions(res.data?.prescriptions || []);
    } catch (err) {
      setError(err.message || 'Unable to load pharmacy dispense queue.');
    } finally {
      setLoading(false);
    }
  }, [dispenseStatus, search]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Pharmacy Dispense Queue
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Finalized prescriptions awaiting medication fulfillment and atomic stock deduction.
            </p>
          </div>
          <Link to="/app/pharmacy/catalog">
            <Button variant="secondary">View Medication Catalog</Button>
          </Link>
        </div>

        {error && <Alert tone="rose">{error}</Alert>}
        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-blue-600" />
                  Dispense Queue ({prescriptions.length})
                </CardTitle>
                <CardDescription>
                  Only finalized prescriptions appear here. Catalog-linked medications deduct inventory atomically.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Rx number..."
                  className="w-44"
                />
                <select
                  aria-label="Filter by dispense status"
                  value={dispenseStatus}
                  onChange={(e) => setDispenseStatus(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  {STATUS_FILTERS.map((status) => (
                    <option key={status} value={status}>
                      {status.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <p className="text-sm text-slate-500">Loading dispense queue...</p>
            ) : prescriptions.length === 0 ? (
              <p className="text-sm text-slate-500">No finalized prescriptions in this dispense view.</p>
            ) : (
              prescriptions.map((rx) => {
                const hasLinkedItems = (rx.medications || []).some((m) => Boolean(m.medicationId));
                return (
                  <div
                    key={rx.id}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {rx.prescriptionNo}
                          </span>
                          <Badge tone={statusTone(rx.dispenseStatus)}>
                            {rx.dispenseStatus.replace('_', ' ')}
                          </Badge>
                        </div>
                        <div className="mt-1 text-xs text-slate-600">
                          Patient: <strong className="text-slate-900">{rx.patient?.fullName}</strong>{' '}
                          ({rx.patient?.mrn}) • Prescriber: {rx.doctor?.fullName}
                        </div>
                      </div>
                      {rx.dispenseStatus !== 'Dispensed' && (
                        <Button
                          size="sm"
                          disabled={!hasLinkedItems}
                          onClick={() => setActiveRx(rx)}
                        >
                          <CheckCircle2 className="mr-1.5 h-4 w-4" />
                          {hasLinkedItems ? 'Dispense' : 'No Catalog SKU Linked'}
                        </Button>
                      )}
                    </div>

                    <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
                      {(rx.medications || []).map((med, idx) => (
                        <li key={idx} className="flex flex-wrap items-center justify-between gap-2">
                          <span>
                            <strong>{med.name}</strong> — {med.dosage}, {med.frequency}, {med.duration} (
                            {med.route})
                          </span>
                          <span className="text-xs text-slate-500">
                            {med.medicationId
                              ? `Dispensed ${med.quantityDispensed ?? 0}${
                                  med.quantityPrescribed ? ` / ${med.quantityPrescribed}` : ''
                                }`
                              : 'Free-text (unlinked)'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <DispenseModal
          open={Boolean(activeRx)}
          onClose={() => setActiveRx(null)}
          prescription={activeRx}
          onSuccess={(updated) => {
            setFeedback(
              `Updated ${updated?.prescriptionNo} dispense status to ${updated?.dispenseStatus}.`
            );
            loadQueue();
          }}
        />
      </div>
    </AppShell>
  );
}
