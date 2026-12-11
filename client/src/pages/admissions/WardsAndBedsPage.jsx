import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { serviceCatalogApi } from '@/services/serviceCatalogApi';
import { wardApi } from '@/services/wardApi';
import { formatMinorMoney } from '@/utils/money';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';

const WARD_TYPES = ['General', 'Semi_Private', 'Private', 'ICU', 'Emergency'];

function bedTone(status) {
  if (status === 'Available') return 'emerald';
  if (status === 'Occupied') return 'blue';
  if (status === 'Cleaning') return 'amber';
  return 'rose';
}

export function WardsAndBedsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const canManageBedStatus = isSuperAdmin || user?.role === ROLES.NURSE;

  const [wards, setWards] = useState([]);
  const [bedServices, setBedServices] = useState([]);
  const [wardTypeFilter, setWardTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [wardModalOpen, setWardModalOpen] = useState(false);
  const [editingWard, setEditingWard] = useState(null);
  const [wardForm, setWardForm] = useState({
    code: '',
    name: '',
    wardType: 'General',
    floor: '',
    dailyRateServiceId: '',
  });
  const [bedModalWard, setBedModalWard] = useState(null);
  const [bedNumber, setBedNumber] = useState('');
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await wardApi.getWardsAndBeds({
        ...(wardTypeFilter ? { wardType: wardTypeFilter } : {}),
      });
      setWards(res.data?.wards || []);
      if (isSuperAdmin) {
        const svcRes = await serviceCatalogApi.getServices({
          category: 'bed_charge',
          isActive: 'true',
          limit: 100,
        });
        setBedServices(svcRes.data?.services || []);
      }
    } catch (err) {
      setError(err.message || 'Unable to load ward and bed board.');
    } finally {
      setLoading(false);
    }
  }, [wardTypeFilter, isSuperAdmin]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  async function handleSaveWard(event) {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setModalError('');

    const trimmedCode = wardForm.code.trim().toUpperCase();
    const trimmedName = wardForm.name.trim();

    if (!editingWard && trimmedCode.length < 2) {
      setModalError('Ward code must be at least 2 characters.');
      return;
    }
    if (trimmedName.length < 2) {
      setModalError('Ward name must be at least 2 characters.');
      return;
    }
    if (!wardForm.dailyRateServiceId) {
      setModalError('Daily bed-charge service is required.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingWard) {
        await wardApi.updateWard(editingWard.id, {
          name: trimmedName,
          wardType: wardForm.wardType,
          floor: wardForm.floor.trim(),
          dailyRateServiceId: wardForm.dailyRateServiceId,
        });
        setFeedback(`Updated ward ${editingWard.code}.`);
      } else {
        await wardApi.createWard({
          code: trimmedCode,
          name: trimmedName,
          wardType: wardForm.wardType,
          floor: wardForm.floor.trim(),
          dailyRateServiceId: wardForm.dailyRateServiceId,
        });
        setFeedback(`Created ward ${trimmedCode}.`);
      }
      setWardModalOpen(false);
      setEditingWard(null);
      setModalError('');
      loadBoard();
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message || 'Failed to save ward.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateBed(event) {
    event.preventDefault();
    if (submitting || !bedModalWard) return;
    setError('');
    setModalError('');
    if (!bedNumber.trim()) {
      setModalError('Bed number is required.');
      return;
    }
    setSubmitting(true);
    try {
      await wardApi.createBed(bedModalWard.id, { bedNumber: bedNumber.trim() });
      setFeedback(`Added bed ${bedNumber.trim()} to ${bedModalWard.code}.`);
      setBedModalWard(null);
      setBedNumber('');
      setModalError('');
      loadBoard();
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message || 'Failed to add bed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBedStatus(bedId, status) {
    setError('');
    try {
      const res = await wardApi.updateBedStatus(bedId, status);
      setFeedback(`Bed ${res.data?.bed?.bedNumber || ''} marked ${status}.`);
      loadBoard();
    } catch (err) {
      setError(err.message || 'Failed to update bed status.');
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Wards &amp; Live Bed Board
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Real-time ward capacity, bed availability, cleaning turnover, and maintenance status.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by ward type"
              value={wardTypeFilter}
              onChange={(e) => setWardTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="">All Ward Types</option>
              {WARD_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.replace('_', ' ')}
                </option>
              ))}
            </select>
            {isSuperAdmin && (
              <Button
                onClick={() => {
                  setEditingWard(null);
                  setModalError('');
                  setWardForm({
                    code: '',
                    name: '',
                    wardType: 'General',
                    floor: '',
                    dailyRateServiceId: bedServices[0]?.id || '',
                  });
                  setWardModalOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Add Ward
              </Button>
            )}
          </div>
        </div>

        {error && <Alert tone="rose">{error}</Alert>}
        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        {loading ? (
          <p className="text-sm text-slate-500">Loading wards and beds...</p>
        ) : wards.length === 0 ? (
          <p className="text-sm text-slate-500">No wards configured.</p>
        ) : (
          <div className="space-y-4">
            {wards.map((ward) => (
              <Card key={ward.id}>
                <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <BedDouble className="h-5 w-5 text-blue-600" />
                      {ward.name}{' '}
                      <span className="font-mono text-xs text-slate-500">({ward.code})</span>
                    </CardTitle>
                    <CardDescription>
                      Type: {ward.wardType.replace('_', ' ')}
                      {ward.floor ? ` • ${ward.floor}` : ''} • Daily Rate:{' '}
                      {ward.dailyRateService?.unitPrice
                        ? formatMinorMoney(
                            ward.dailyRateService.unitPrice.amountMinor,
                            ward.dailyRateService.unitPrice.currencyCode
                          )
                        : ward.dailyRateService?.code}
                    </CardDescription>
                  </div>
                  {isSuperAdmin && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingWard(ward);
                          setWardForm({
                            code: ward.code,
                            name: ward.name,
                            wardType: ward.wardType,
                            floor: ward.floor || '',
                            dailyRateServiceId: ward.dailyRateService?.id || '',
                          });
                          setWardModalOpen(true);
                        }}
                      >
                        Edit Ward
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setBedModalWard(ward);
                          setBedNumber('');
                        }}
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Add Bed
                      </Button>
                    </div>
                  )}
                </CardHeader>
                <CardContent>
                  {ward.beds?.length === 0 ? (
                    <p className="text-sm text-slate-500">No beds in this ward yet.</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {ward.beds.map((bed) => (
                        <div
                          key={bed.id}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-sm font-semibold text-slate-900">
                              {bed.bedNumber}
                            </span>
                            <Badge tone={bedTone(bed.status)}>{bed.status}</Badge>
                          </div>
                          {canManageBedStatus && bed.status !== 'Occupied' && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {['Cleaning', 'Maintenance'].includes(bed.status) && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleBedStatus(bed.id, 'Available')}
                                >
                                  Mark Available
                                </Button>
                              )}
                              {bed.status === 'Available' && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleBedStatus(bed.id, 'Maintenance')}
                                >
                                  Maintenance
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Modal
          open={wardModalOpen}
          onClose={() => {
            if (submitting) return;
            setModalError('');
            setWardModalOpen(false);
          }}
          title={editingWard ? `Edit Ward — ${editingWard.code}` : 'Add Ward'}
        >
          <form onSubmit={handleSaveWard} noValidate className="space-y-4">
            {modalError && <Alert tone="rose">{modalError}</Alert>}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="ward-code">Ward Code</Label>
                <Input
                  id="ward-code"
                  disabled={Boolean(editingWard)}
                  value={wardForm.code}
                  onChange={(e) => setWardForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="WARD-GEN-2"
                />
              </div>
              <div>
                <Label htmlFor="ward-type">Ward Type</Label>
                <select
                  id="ward-type"
                  value={wardForm.wardType}
                  onChange={(e) => setWardForm((p) => ({ ...p, wardType: e.target.value }))}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {WARD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="ward-name">Ward Name</Label>
                <Input
                  id="ward-name"
                  value={wardForm.name}
                  onChange={(e) => setWardForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="General Ward B"
                />
              </div>
              <div>
                <Label htmlFor="ward-floor">Floor (Optional)</Label>
                <Input
                  id="ward-floor"
                  value={wardForm.floor}
                  onChange={(e) => setWardForm((p) => ({ ...p, floor: e.target.value }))}
                  placeholder="2nd Floor"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="ward-rate">Daily Rate Service (bed_charge)</Label>
              <select
                id="ward-rate"
                value={wardForm.dailyRateServiceId}
                onChange={(e) =>
                  setWardForm((p) => ({ ...p, dailyRateServiceId: e.target.value }))
                }
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">Select bed_charge service...</option>
                {bedServices.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name} (
                    {formatMinorMoney(s.unitPrice?.amountMinor, s.unitPrice?.currencyCode)})
                  </option>
                ))}
              </select>
              {bedServices.length === 0 && (
                <p className="mt-1 text-xs text-amber-700">
                  No active bed_charge services found.{' '}
                  <Link to="/app/services" className="font-semibold underline">
                    Add one in Service Catalog
                  </Link>
                  .
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setWardModalOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Saving...' : editingWard ? 'Save Ward' : 'Create Ward'}
              </Button>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(bedModalWard)}
          onClose={() => {
            if (submitting) return;
            setModalError('');
            setBedModalWard(null);
          }}
          title={`Add Bed — ${bedModalWard?.code || ''}`}
        >
          <form onSubmit={handleCreateBed} noValidate className="space-y-4">
            {modalError && <Alert tone="rose">{modalError}</Alert>}
            <div>
              <Label htmlFor="bed-number">Bed Number</Label>
              <Input
                id="bed-number"
                value={bedNumber}
                onChange={(e) => setBedNumber(e.target.value)}
                placeholder="GEN-104"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setBedModalWard(null)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Adding...' : 'Add Bed'}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AppShell>
  );
}
