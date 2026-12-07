import { useCallback, useEffect, useState } from 'react';
import { Layers, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { serviceCatalogApi } from '@/services/serviceCatalogApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

const CATEGORIES = [
  'laboratory',
  'consultation',
  'bed_charge',
  'procedure',
  'nursing',
  'other',
];

function formatMinorPrice(unitPrice) {
  const minor = unitPrice?.amountMinor ?? 0;
  const currency = unitPrice?.currencyCode || 'USD';
  return `${currency} ${(minor / 100).toFixed(2)}`;
}

export function ServiceCatalogPage() {
  const { user } = useAuth();
  const canManage = [ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT].includes(user?.role);

  const [services, setServices] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [editingSvc, setEditingSvc] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    code: '',
    name: '',
    category: 'laboratory',
    amountMinor: '',
    currencyCode: 'USD',
    taxRatePercent: '0',
    isActive: true,
  });

  const loadServices = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await serviceCatalogApi.getServices({
        ...(categoryFilter ? { category: categoryFilter } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
        limit: 100,
      });
      setServices(res.data?.services || []);
    } catch (err) {
      setError(err.message || 'Unable to load service catalog.');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, search]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  async function handleCreate(event) {
    event.preventDefault();
    if (submitting) return;
    setFormError('');

    const minor = Number(form.amountMinor);
    const tax = Number(form.taxRatePercent || 0);
    if (!form.code.trim() || form.code.trim().length < 2) {
      setFormError('Service code must be at least 2 characters.');
      return;
    }
    if (!form.name.trim() || form.name.trim().length < 2) {
      setFormError('Service name must be at least 2 characters.');
      return;
    }
    if (!Number.isInteger(minor) || minor < 0) {
      setFormError('Amount (minor units) must be a non-negative integer.');
      return;
    }
    if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
      setFormError('Tax rate percent must be between 0 and 100.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingSvc) {
        const res = await serviceCatalogApi.updateService(editingSvc.id, {
          name: form.name.trim(),
          category: form.category,
          unitPrice: {
            amountMinor: minor,
            currencyCode: form.currencyCode.trim().toUpperCase() || 'USD',
          },
          taxRatePercent: tax,
          isActive: Boolean(form.isActive),
        });
        setFeedback(`Updated catalog service ${res.data?.service?.code || ''}.`);
      } else {
        const res = await serviceCatalogApi.createService({
          code: form.code.trim().toUpperCase(),
          name: form.name.trim(),
          category: form.category,
          unitPrice: {
            amountMinor: minor,
            currencyCode: form.currencyCode.trim().toUpperCase() || 'USD',
          },
          taxRatePercent: tax,
          isActive: Boolean(form.isActive),
        });
        setFeedback(`Added catalog service ${res.data?.service?.code || ''}.`);
      }
      setCreateOpen(false);
      setEditingSvc(null);
      setForm({
        code: '',
        name: '',
        category: 'laboratory',
        amountMinor: '',
        currencyCode: 'USD',
        taxRatePercent: '0',
        isActive: true,
      });
      await loadServices();
    } catch (err) {
      setFormError(err.details?.[0]?.message || err.message || 'Failed to save service.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Service Catalog
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Authoritative hospital service &amp; laboratory test definitions.
            </p>
          </div>
          {canManage && (
            <Button
              onClick={() => {
                setFormError('');
                setEditingSvc(null);
                setForm({
                  code: '',
                  name: '',
                  category: 'laboratory',
                  amountMinor: '',
                  currencyCode: 'USD',
                  taxRatePercent: '0',
                  isActive: true,
                });
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Service Item
            </Button>
          )}
        </div>

        {error && <Alert tone="rose">{error}</Alert>}
        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <Card>
          <CardContent className="flex flex-wrap items-end gap-4 pt-5">
            <div className="min-w-[180px] space-y-1">
              <Label htmlFor="svc-cat-filter">Category</Label>
              <select
                id="svc-cat-filter"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-[220px] flex-1 space-y-1">
              <Label htmlFor="svc-search">Search Code or Name</Label>
              <Input
                id="svc-search"
                placeholder="e.g. LAB-CBC or Blood Count"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4 text-blue-600" />
              Catalog Items ({services.length})
            </CardTitle>
            <CardDescription>
              Active laboratory items are selectable by Doctors when ordering lab tests.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading service catalog...</p>
            ) : services.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No service catalog items match your filters.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Code</th>
                      <th className="px-4 py-3 font-semibold">Name</th>
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold">Unit Price</th>
                      <th className="px-4 py-3 font-semibold">Tax</th>
                      <th className="px-4 py-3 font-semibold">Status</th>
                      {canManage && <th className="px-4 py-3 text-right font-semibold">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {services.map((svc) => (
                      <tr key={svc.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                          {svc.code}
                        </td>
                        <td className="px-4 py-3 text-slate-900">{svc.name}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{svc.category}</td>
                        <td className="px-4 py-3 text-xs font-medium text-slate-800">
                          {formatMinorPrice(svc.unitPrice)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {svc.taxRatePercent}%
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={svc.isActive ? 'emerald' : 'slate'}>
                            {svc.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        {canManage && (
                          <td className="px-4 py-3 text-right">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setFormError('');
                                setEditingSvc(svc);
                                setForm({
                                  code: svc.code,
                                  name: svc.name,
                                  category: svc.category,
                                  amountMinor: String(svc.unitPrice?.amountMinor ?? 0),
                                  currencyCode: svc.unitPrice?.currencyCode || 'USD',
                                  taxRatePercent: String(svc.taxRatePercent ?? 0),
                                  isActive: Boolean(svc.isActive),
                                });
                                setCreateOpen(true);
                              }}
                            >
                              Edit
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal
        open={createOpen}
        onClose={() => !submitting && setCreateOpen(false)}
        title={editingSvc ? `Edit Service — ${editingSvc.code}` : 'Add Service Catalog Item'}
      >
        <form onSubmit={handleCreate} noValidate className="space-y-4">
          {formError && <Alert tone="rose">{formError}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="svc-code">Code</Label>
              <Input
                id="svc-code"
                placeholder="LAB-CBC"
                disabled={Boolean(editingSvc)}
                value={form.code}
                onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="svc-category">Category</Label>
              <select
                id="svc-category"
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <Label htmlFor="svc-name">Service Name</Label>
            <Input
              id="svc-name"
              placeholder="Complete Blood Count (CBC)"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor="svc-minor">Amount (Minor Units)</Label>
              <Input
                id="svc-minor"
                type="number"
                placeholder="2500"
                value={form.amountMinor}
                onChange={(e) => setForm((p) => ({ ...p, amountMinor: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="svc-currency">Currency (ISO)</Label>
              <Input
                id="svc-currency"
                value={form.currencyCode}
                onChange={(e) => setForm((p) => ({ ...p, currencyCode: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="svc-tax">Tax %</Label>
              <Input
                id="svc-tax"
                type="number"
                value={form.taxRatePercent}
                onChange={(e) => setForm((p) => ({ ...p, taxRatePercent: e.target.value }))}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : editingSvc ? 'Save Service' : 'Create Service'}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
