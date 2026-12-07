import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, PackagePlus, Pill, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { pharmacyApi } from '@/services/pharmacyApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { MedicationFormModal } from '@/components/pharmacy/MedicationFormModal';
import { StockAdjustModal } from '@/components/pharmacy/StockAdjustModal';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

function formatMinorPrice(unitPrice) {
  const minor = unitPrice?.amountMinor ?? 0;
  const currency = unitPrice?.currencyCode || 'USD';
  return `${currency} ${(minor / 100).toFixed(2)}`;
}

export function PharmacyCatalogPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const isAccountant = user?.role === ROLES.ACCOUNTANT;
  const isNurse = user?.role === ROLES.NURSE;
  const isDoctor = user?.role === ROLES.DOCTOR;

  const canCreate = isSuperAdmin;
  const canEditCatalog = isSuperAdmin;
  const canUpdatePrice = isAccountant;
  const canAdjustStock = isSuperAdmin || isNurse;
  const canOpenDispense = isNurse || isDoctor;

  const [medications, setMedications] = useState([]);
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingMed, setEditingMed] = useState(null);
  const [stockModalMed, setStockModalMed] = useState(null);

  const loadMedications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await pharmacyApi.getMedications({
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(lowStockOnly ? { lowStockOnly: 'true' } : {}),
        limit: 100,
      });
      setMedications(res.data?.medications || []);
    } catch (err) {
      setError(err.message || 'Unable to load pharmacy catalog.');
    } finally {
      setLoading(false);
    }
  }, [search, lowStockOnly]);

  useEffect(() => {
    loadMedications();
  }, [loadMedications]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Pharmacy Medication Catalog
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Medication inventory, minor-unit pricing, reorder alerts, and stock adjustments.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canOpenDispense && (
              <Link to="/app/pharmacy/dispense">
                <Button variant="secondary">Open Dispense Queue</Button>
              </Link>
            )}
            {canCreate && (
              <Button
                onClick={() => {
                  setEditingMed(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Add Medication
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
                  <Pill className="h-5 w-5 text-blue-600" />
                  Medications ({medications.length})
                </CardTitle>
                <CardDescription>
                  {isAccountant
                    ? 'Accountant access: update unit pricing in integer minor units.'
                    : isNurse
                      ? 'Nurse access: view catalog and record stock adjustments.'
                      : isDoctor
                        ? 'Doctor access: read-only inventory & pricing visibility.'
                        : 'Super Admin access: full catalog management and stock control.'}
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SKU or name..."
                  className="w-56"
                />
                <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={lowStockOnly}
                    onChange={(e) => setLowStockOnly(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  Low Stock Only
                </label>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-slate-500">Loading medication catalog...</p>
            ) : medications.length === 0 ? (
              <p className="text-sm text-slate-500">No medications match the current filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead>
                    <tr className="text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-4">SKU</th>
                      <th className="py-2 pr-4">Medication</th>
                      <th className="py-2 pr-4">Form / Strength</th>
                      <th className="py-2 pr-4">Stock</th>
                      <th className="py-2 pr-4">Unit Price</th>
                      <th className="py-2 pr-4">Status</th>
                      {(canEditCatalog || canUpdatePrice || canAdjustStock) && (
                        <th className="py-2 text-right">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {medications.map((med) => (
                      <tr key={med.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4 font-mono text-xs font-medium text-slate-800">
                          {med.sku}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900">{med.name}</div>
                          {med.genericName && (
                            <div className="text-xs text-slate-500">{med.genericName}</div>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">
                          {med.form} • {med.strength}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900">{med.stockQuantity}</span>
                            <span className="text-xs text-slate-500">(min {med.reorderLevel})</span>
                            {med.isLowStock && (
                              <Badge tone="amber" className="ml-1 inline-flex items-center gap-1">
                                <AlertTriangle className="h-3 w-3" />
                                Low Stock
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {formatMinorPrice(med.unitPrice)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={med.isActive ? 'emerald' : 'slate'}>
                            {med.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        {(canEditCatalog || canUpdatePrice || canAdjustStock) && (
                          <td className="py-3 text-right">
                            <div className="flex justify-end gap-2">
                              {canAdjustStock && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => setStockModalMed(med)}
                                >
                                  <PackagePlus className="mr-1 h-3.5 w-3.5" />
                                  Adjust Stock
                                </Button>
                              )}
                              {canEditCatalog && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setEditingMed(med);
                                    setFormOpen(true);
                                  }}
                                >
                                  Edit
                                </Button>
                              )}
                              {canUpdatePrice && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setEditingMed(med);
                                    setFormOpen(true);
                                  }}
                                >
                                  Update Price
                                </Button>
                              )}
                            </div>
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

        <MedicationFormModal
          open={formOpen}
          onClose={() => {
            setFormOpen(false);
            setEditingMed(null);
          }}
          existingMedication={editingMed}
          priceOnly={isAccountant}
          onSuccess={(saved) => {
            setFeedback(
              isAccountant
                ? `Updated unit price for ${saved?.sku}.`
                : editingMed
                  ? `Updated medication ${saved?.sku}.`
                  : `Added medication ${saved?.sku} to catalog.`
            );
            loadMedications();
          }}
        />

        <StockAdjustModal
          open={Boolean(stockModalMed)}
          onClose={() => setStockModalMed(null)}
          medication={stockModalMed}
          onSuccess={(updated) => {
            setFeedback(
              `Adjusted stock for ${updated?.sku} to ${updated?.stockQuantity} units.`
            );
            loadMedications();
          }}
        />
      </div>
    </AppShell>
  );
}
