import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Receipt } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { admissionApi } from '@/services/admissionApi';
import { billingApi } from '@/services/billingApi';
import { patientApi } from '@/services/patientApi';
import { serviceCatalogApi } from '@/services/serviceCatalogApi';
import { settingsApi } from '@/services/settingsApi';
import { formatMinorMoney } from '@/utils/money';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { InvoiceFormModal } from '@/components/billing/InvoiceFormModal';
import { InvoiceLedgerModal } from '@/components/billing/InvoiceLedgerModal';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const STATUS_OPTIONS = ['', 'Draft', 'Issued_Unpaid', 'Partially_Paid', 'Paid', 'Void', 'Refunded'];

export function BillingPage() {
  const { user } = useAuth();
  const isAccountant = user?.role === ROLES.ACCOUNTANT;
  const isReceptionist = user?.role === ROLES.RECEPTIONIST;
  const isPatient = user?.role === ROLES.PATIENT;
  const canCreate = isAccountant || isReceptionist;

  const [invoices, setInvoices] = useState([]);
  const [patients, setPatients] = useState([]);
  const [services, setServices] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [settings, setSettings] = useState({ currencyCode: 'USD', minorUnitDigits: 2 });
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingDraft, setEditingDraft] = useState(null);
  const [ledgerInvoiceId, setLedgerInvoiceId] = useState('');

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [invRes, setRes] = await Promise.all([
        billingApi.getInvoices({ ...(statusFilter ? { status: statusFilter } : {}), limit: 50 }),
        settingsApi.getSettings(),
      ]);
      setInvoices(invRes.data?.invoices || []);
      if (setRes.data?.settings) {
        setSettings(setRes.data.settings);
      }
      if (canCreate) {
        const [patRes, svcRes, admRes] = await Promise.all([
          patientApi.listPatients({ limit: 100 }),
          serviceCatalogApi.getServices({ isActive: 'true', limit: 100 }),
          admissionApi.getAdmissions({ limit: 100 }).catch(() => ({ data: { admissions: [] } })),
        ]);
        setPatients(patRes.data?.patients || []);
        setServices(svcRes.data?.services || []);
        setAdmissions(admRes.data?.admissions || []);
      }
    } catch (err) {
      setError(err.message || 'Unable to load billing records.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, canCreate]);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  async function handleIssueDraft(id) {
    setError('');
    try {
      const res = await billingApi.issueInvoice(id);
      setFeedback(`Issued invoice ${res.data?.invoice?.invoiceNo || ''}.`);
      loadBilling();
    } catch (err) {
      setError(err.message || 'Failed to issue draft invoice.');
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              {isPatient ? 'My Billing & Invoices' : 'Billing & Invoices'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isAccountant
                ? 'Manage Draft & issued invoices, discounts, payments, voids, and refunds.'
                : isReceptionist
                  ? 'Generate front-desk invoices and record simulated payments.'
                  : 'View your issued hospital invoices and payment history.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isAccountant && (
              <Link to="/app/settings">
                <Button variant="secondary">Billing Settings</Button>
              </Link>
            )}
            {canCreate && (
              <Button
                onClick={() => {
                  setEditingDraft(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                {isAccountant ? 'New Invoice' : 'Quick Invoice'}
              </Button>
            )}
          </div>
        </div>

        {error && <Alert tone="rose">{error}</Alert>}
        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-blue-600" />
                  Invoices ({invoices.length})
                </CardTitle>
                <CardDescription>
                  Currency: {settings.currencyCode} (minor units precision: {settings.minorUnitDigits})
                </CardDescription>
              </div>
              <select
                aria-label="Filter by invoice status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {STATUS_OPTIONS.filter((s) => !(isPatient && s === 'Draft')).map((s) => (
                  <option key={s || 'all'} value={s}>
                    {s ? s.replace('_', ' ') : 'All Statuses'}
                  </option>
                ))}
              </select>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-slate-500">Loading invoices...</p>
            ) : invoices.length === 0 ? (
              <p className="text-sm text-slate-500">No invoices found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-4">Invoice #</th>
                      <th className="py-2 pr-4">Patient</th>
                      <th className="py-2 pr-4">Total</th>
                      <th className="py-2 pr-4">Paid</th>
                      <th className="py-2 pr-4">Balance</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4 font-mono text-xs font-semibold text-slate-900">
                          {inv.invoiceNo}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">{inv.patient?.fullName}</div>
                          <div className="font-mono text-xs text-slate-500">{inv.patient?.mrn}</div>
                        </td>
                        <td className="py-3 pr-4 font-mono text-slate-900">
                          {formatMinorMoney(inv.totalAmountMinor, inv.currencyCode, inv.minorUnitDigits)}
                        </td>
                        <td className="py-3 pr-4 font-mono text-emerald-700">
                          {formatMinorMoney(inv.amountPaidMinor, inv.currencyCode, inv.minorUnitDigits)}
                        </td>
                        <td className="py-3 pr-4 font-mono font-semibold text-blue-700">
                          {formatMinorMoney(inv.balanceDueMinor, inv.currencyCode, inv.minorUnitDigits)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={inv.status === 'Paid' ? 'emerald' : inv.status === 'Void' || inv.status === 'Refunded' ? 'rose' : 'blue'}>
                            {inv.status.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex justify-end gap-2">
                            {isAccountant && inv.status === 'Draft' && (
                              <>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setEditingDraft(inv);
                                    setFormOpen(true);
                                  }}
                                >
                                  Edit Draft
                                </Button>
                                <Button size="sm" onClick={() => handleIssueDraft(inv.id)}>
                                  Issue
                                </Button>
                              </>
                            )}
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setLedgerInvoiceId(inv.id)}
                            >
                              {isPatient ? 'View Receipt' : 'Ledger / Pay'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <InvoiceFormModal
          open={formOpen}
          onClose={() => {
            setFormOpen(false);
            setEditingDraft(null);
          }}
          patients={patients}
          services={services}
          admissions={admissions}
          settings={settings}
          isAccountant={isAccountant}
          existingDraft={editingDraft}
          onSuccess={(saved) => {
            setFeedback(`Saved invoice ${saved?.invoiceNo || ''}.`);
            loadBilling();
          }}
        />

        <InvoiceLedgerModal
          open={Boolean(ledgerInvoiceId)}
          onClose={() => setLedgerInvoiceId('')}
          invoiceId={ledgerInvoiceId}
          canCollectPayment={canCreate}
          isAccountant={isAccountant}
          onUpdated={loadBilling}
        />
      </div>
    </AppShell>
  );
}
