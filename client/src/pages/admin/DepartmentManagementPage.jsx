import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Building2,
  CheckCircle2,
  Edit2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { departmentApi } from '@/services/departmentApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const CODE_REGEX = /^[A-Za-z0-9_-]{2,15}$/;

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function DepartmentManagementPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [departments, setDepartments] = useState([]);
  const [counts, setCounts] = useState({ total: 0, active: 0, inactive: 0 });
  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({ search: '', status: 'all' });

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Modal states
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);

  const [formState, setFormState] = useState({
    code: '',
    name: '',
    description: '',
  });
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchDepartments = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const includeInactive =
        isSuperAdmin && (filters.status === 'all' || filters.status === 'archived');

      const res = await departmentApi.getDepartments({
        search: filters.search,
        ...(includeInactive ? { includeInactive: 'true' } : { includeInactive: 'false' }),
        limit: 100,
      });

      const list = res.data?.departments || [];
      const activeCount = res.meta?.activeCount ?? list.filter((d) => d.isActive).length;
      const inactiveCount = res.meta?.inactiveCount ?? list.filter((d) => !d.isActive).length;

      setDepartments(list);
      setCounts({
        total: activeCount + inactiveCount,
        active: activeCount,
        inactive: inactiveCount,
      });
    } catch (err) {
      setPageError(err.message || 'Failed to load departments.');
    } finally {
      setLoading(false);
    }
  }, [filters, isSuperAdmin]);

  useEffect(() => {
    fetchDepartments();
  }, [fetchDepartments]);

  const visibleDepartments = departments.filter((dept) => {
    if (filters.status === 'active') return dept.isActive;
    if (filters.status === 'archived') return !dept.isActive;
    return true;
  });

  function handleSearchSubmit(event) {
    event.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput.trim() }));
  }

  function handleResetFilters() {
    setSearchInput('');
    setFilters({ search: '', status: 'all' });
  }

  function openCreateModal() {
    setFormState({ code: '', name: '', description: '' });
    setModalError('');
    setCreateOpen(true);
  }

  function openEditModal(target) {
    setFormState({
      code: target.code || '',
      name: target.name || '',
      description: target.description || '',
    });
    setModalError('');
    setEditTarget(target);
  }

  function openStatusModal(target) {
    setModalError('');
    setStatusTarget(target);
  }

  function validateForm(mode) {
    if (mode === 'create') {
      const code = formState.code.trim();
      if (!CODE_REGEX.test(code)) {
        return 'Department code must be 2–15 characters (letters, numbers, hyphens, or underscores).';
      }
    }
    const name = formState.name.trim();
    if (name.length < 2 || name.length > 80) {
      return 'Department name must be between 2 and 80 characters.';
    }
    if (formState.description.trim().length > 500) {
      return 'Description cannot exceed 500 characters.';
    }
    return '';
  }

  async function handleCreateSubmit(event) {
    event.preventDefault();
    const validationMsg = validateForm('create');
    if (validationMsg) {
      setModalError(validationMsg);
      return;
    }

    setModalError('');
    setSubmitting(true);
    try {
      const res = await departmentApi.createDepartment({
        code: formState.code.trim().toUpperCase(),
        name: formState.name.trim(),
        description: formState.description.trim(),
      });
      const created = res.data?.department;
      setCreateOpen(false);
      setFeedback(`Created department ${created?.code || ''} — ${created?.name || ''}.`);
      await fetchDepartments();
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSubmit(event) {
    event.preventDefault();
    const validationMsg = validateForm('edit');
    if (validationMsg) {
      setModalError(validationMsg);
      return;
    }

    setModalError('');
    setSubmitting(true);
    try {
      const res = await departmentApi.updateDepartment(editTarget.id, {
        name: formState.name.trim(),
        description: formState.description.trim(),
      });
      const updated = res.data?.department;
      setEditTarget(null);
      setFeedback(`Updated department ${updated?.code || editTarget.code}.`);
      await fetchDepartments();
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusConfirm() {
    if (!statusTarget) return;
    setModalError('');
    setSubmitting(true);
    const nextActive = !statusTarget.isActive;
    try {
      await departmentApi.updateDepartment(statusTarget.id, { isActive: nextActive });
      setStatusTarget(null);
      setFeedback(
        `${nextActive ? 'Reactivated' : 'Archived'} department ${statusTarget.code} — ${statusTarget.name}.`
      );
      await fetchDepartments();
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Department Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage hospital clinical departments, codes, and archive lifecycle.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={fetchDepartments} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {isSuperAdmin && (
              <Button onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Add Department
              </Button>
            )}
          </div>
        </div>

        {/* Dashboard Summary KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Total Departments
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{counts.total}</p>
              </div>
              <Building2 className="h-8 w-8 text-blue-600" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Active Departments
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">{counts.active}</p>
              </div>
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Archived Departments
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-700">{counts.inactive}</p>
              </div>
              <Archive className="h-8 w-8 text-slate-500" />
            </CardContent>
          </Card>
        </div>

        {feedback && <Alert tone="emerald">{feedback}</Alert>}
        {pageError && (
          <Alert tone="rose" className="flex items-center justify-between gap-4">
            <span>{pageError}</span>
            <Button size="sm" variant="outline" onClick={fetchDepartments}>
              Retry
            </Button>
          </Alert>
        )}

        {/* Directory & Search Toolbar */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>Hospital Departments</CardTitle>
            <CardDescription>
              Search by department name or code and filter by active or archived status.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleSearchSubmit}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12"
            >
              <div className="relative sm:col-span-2 lg:col-span-6">
                <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <Input
                  aria-label="Search departments"
                  className="pl-9"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search by department name or code..."
                />
              </div>

              <div className="lg:col-span-3">
                <Select
                  aria-label="Filter by status"
                  value={filters.status}
                  onChange={(e) => setFilters((prev) => ({ ...prev, status: e.target.value }))}
                >
                  <option value="all">All Statuses</option>
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </Select>
              </div>

              <div className="flex gap-2 lg:col-span-3">
                <Button type="submit" variant="outline" className="flex-1">
                  Search
                </Button>
                {(filters.search || filters.status !== 'all') && (
                  <Button type="button" variant="outline" onClick={handleResetFilters}>
                    Reset
                  </Button>
                )}
              </div>
            </form>

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Loading departments...
              </div>
            ) : visibleDepartments.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">No departments found</p>
                <p className="mt-1 text-xs text-slate-500">
                  {filters.search || filters.status !== 'all'
                    ? 'Try adjusting your search or status filter.'
                    : 'Click "Add Department" to create the first clinical department.'}
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th className="py-3 pr-4">Code</th>
                        <th className="py-3 pr-4">Department Name</th>
                        <th className="py-3 pr-4">Description</th>
                        <th className="py-3 pr-4">Status</th>
                        <th className="py-3 pr-4">Created Date</th>
                        <th className="py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleDepartments.map((dept) => (
                        <tr key={dept.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-blue-700">
                            {dept.code}
                          </td>
                          <td className="py-3.5 pr-4 font-medium text-slate-900">{dept.name}</td>
                          <td className="max-w-xs py-3.5 pr-4 text-slate-600">
                            {dept.description || '—'}
                          </td>
                          <td className="py-3.5 pr-4">
                            <Badge tone={dept.isActive ? 'emerald' : 'slate'}>
                              {dept.isActive ? 'Active' : 'Archived'}
                            </Badge>
                          </td>
                          <td className="py-3.5 pr-4 text-slate-600">
                            {formatDate(dept.createdAt)}
                          </td>
                          <td className="py-3.5 text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditModal(dept)}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openStatusModal(dept)}
                              >
                                {dept.isActive ? (
                                  <>
                                    <Archive className="h-3.5 w-3.5" />
                                    Archive
                                  </>
                                ) : (
                                  <>
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Reactivate
                                  </>
                                )}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile & Tablet Cards */}
                <div className="space-y-3 lg:hidden">
                  {visibleDepartments.map((dept) => (
                    <div
                      key={dept.id}
                      className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-semibold text-blue-700">
                            {dept.code}
                          </p>
                          <p className="font-semibold text-slate-900">{dept.name}</p>
                        </div>
                        <Badge tone={dept.isActive ? 'emerald' : 'slate'}>
                          {dept.isActive ? 'Active' : 'Archived'}
                        </Badge>
                      </div>
                      {dept.description && (
                        <p className="mt-2 text-xs text-slate-600">{dept.description}</p>
                      )}
                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-xs text-slate-500">
                          Created {formatDate(dept.createdAt)}
                        </span>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-11"
                            onClick={() => openEditModal(dept)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-11"
                            onClick={() => openStatusModal(dept)}
                          >
                            {dept.isActive ? 'Archive' : 'Reactivate'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Create Department Modal */}
        <Modal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          title="Add New Department"
          description="Department codes are permanently normalized to uppercase."
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            {modalError && <Alert tone="rose">{modalError}</Alert>}

            <div className="space-y-1.5">
              <Label htmlFor="dept-create-code">Department Code *</Label>
              <Input
                id="dept-create-code"
                required
                maxLength={15}
                value={formState.code}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))
                }
                placeholder="e.g. CARD"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dept-create-name">Department Name *</Label>
              <Input
                id="dept-create-name"
                required
                maxLength={80}
                value={formState.name}
                onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. Cardiology"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dept-create-desc">Description</Label>
              <textarea
                id="dept-create-desc"
                rows={3}
                maxLength={500}
                value={formState.description}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder="Optional clinical unit overview..."
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Creating...' : 'Create Department'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Edit Department Modal */}
        <Modal
          open={Boolean(editTarget)}
          onClose={() => setEditTarget(null)}
          title="Edit Department"
          description={editTarget ? `Update details for ${editTarget.code}` : ''}
        >
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {modalError && <Alert tone="rose">{modalError}</Alert>}

            <div className="space-y-1.5">
              <Label htmlFor="dept-edit-code">Department Code</Label>
              <Input id="dept-edit-code" value={formState.code} disabled />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dept-edit-name">Department Name *</Label>
              <Input
                id="dept-edit-name"
                required
                maxLength={80}
                value={formState.name}
                onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dept-edit-desc">Description</Label>
              <textarea
                id="dept-edit-desc"
                rows={3}
                maxLength={500}
                value={formState.description}
                onChange={(e) =>
                  setFormState((prev) => ({ ...prev, description: e.target.value }))
                }
                className="flex w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
              <Button type="button" variant="outline" onClick={() => setEditTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Archive / Reactivate Confirmation Modal */}
        <Modal
          open={Boolean(statusTarget)}
          onClose={() => setStatusTarget(null)}
          title={statusTarget?.isActive ? 'Archive Department' : 'Reactivate Department'}
          description={
            statusTarget?.isActive
              ? `Archive ${statusTarget.code} — ${statusTarget.name}? Active doctors must be reassigned before archiving.`
              : `Restore ${statusTarget?.code} — ${statusTarget?.name} to active hospital listings?`
          }
        >
          <div className="space-y-4">
            {modalError && <Alert tone="rose">{modalError}</Alert>}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStatusTarget(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant={statusTarget?.isActive ? 'destructive' : 'default'}
                disabled={submitting}
                onClick={handleStatusConfirm}
              >
                {submitting
                  ? 'Updating...'
                  : statusTarget?.isActive
                    ? 'Confirm Archive'
                    : 'Confirm Reactivate'}
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </AppShell>
  );
}
