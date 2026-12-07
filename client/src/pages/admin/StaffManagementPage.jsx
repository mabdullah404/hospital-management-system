import { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, RefreshCw, Search, Shield, UserCheck, UserX, Users } from 'lucide-react';
import { userApi } from '@/services/userApi';
import { ROLE_META, ROLE_OPTIONS, ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const ROLE_BADGE_TONE = {
  super_admin: 'blue',
  doctor: 'emerald',
  nurse: 'blue',
  receptionist: 'amber',
  accountant: 'slate',
  patient: 'slate',
};

function formatDate(iso) {
  if (!iso) return 'Never';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function StaffManagementPage() {
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 1, activeCount: 0 });
  const [filters, setFilters] = useState({ search: '', role: '', isActive: '', page: 1 });
  const [searchInput, setSearchInput] = useState('');

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [roleTarget, setRoleTarget] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);

  const [formState, setFormState] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'doctor',
    password: '',
  });
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await userApi.listUsers({
        search: filters.search,
        role: filters.role,
        isActive: filters.isActive,
        page: filters.page,
        limit: 10,
      });
      setUsers(res.data?.users || []);
      setMeta(res.meta || { page: 1, limit: 10, total: 0, totalPages: 1, activeCount: 0 });
    } catch (err) {
      setPageError(err.message || 'Failed to load staff accounts.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput.trim(), page: 1 }));
  }

  function openCreateModal() {
    setFormState({ fullName: '', email: '', phone: '', role: 'doctor', password: '' });
    setModalError('');
    setCreateOpen(true);
  }

  function openEditModal(target) {
    setFormState({
      fullName: target.fullName || '',
      email: target.email || '',
      phone: target.phone || '',
      role: target.role,
      password: '',
    });
    setModalError('');
    setEditTarget(target);
  }

  function openRoleModal(target) {
    setFormState((prev) => ({ ...prev, role: target.role }));
    setModalError('');
    setRoleTarget(target);
  }

  function openStatusModal(target) {
    setModalError('');
    setStatusTarget(target);
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    setModalError('');
    setSubmitting(true);
    try {
      await userApi.createUser({
        fullName: formState.fullName,
        email: formState.email,
        password: formState.password,
        role: formState.role,
        ...(formState.phone.trim() ? { phone: formState.phone.trim() } : {}),
      });
      setCreateOpen(false);
      setFeedback(`Created account for ${formState.fullName}.`);
      await fetchUsers();
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSubmit(e) {
    e.preventDefault();
    setModalError('');
    setSubmitting(true);
    try {
      await userApi.updateUser(editTarget.id, {
        fullName: formState.fullName,
        email: formState.email,
        phone: formState.phone.trim() || null,
      });
      setEditTarget(null);
      setFeedback(`Updated details for ${formState.fullName}.`);
      await fetchUsers();
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRoleSubmit(e) {
    e.preventDefault();
    setModalError('');
    setSubmitting(true);
    try {
      await userApi.changeUserRole(roleTarget.id, formState.role);
      setRoleTarget(null);
      setFeedback(`Updated role for ${roleTarget.fullName} to ${ROLE_META[formState.role]?.label}.`);
      await fetchUsers();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusConfirm() {
    setModalError('');
    setSubmitting(true);
    const nextIsActive = !statusTarget.isActive;
    try {
      await userApi.changeUserStatus(statusTarget.id, nextIsActive);
      setStatusTarget(null);
      setFeedback(
        `${statusTarget.fullName} has been ${nextIsActive ? 'activated' : 'deactivated'}.`
      );
      await fetchUsers();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleLabPublish(targetUser) {
    if (submitting || targetUser.role !== ROLES.NURSE) return;
    setSubmitting(true);
    setPageError('');
    setFeedback('');
    const nextAllowed = !Boolean(targetUser.permissions?.canPublishLabResults);
    try {
      await userApi.updateUserPermissions(targetUser.id, nextAllowed);
      setFeedback(
        `${targetUser.fullName}: Lab Result Publishing ${nextAllowed ? 'granted' : 'revoked'}.`
      );
      await fetchUsers();
    } catch (err) {
      setPageError(err.details?.[0]?.message || err.message || 'Failed to update permissions.');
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
              Staff &amp; Role Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Provision staff accounts, assign canonical roles, and manage active status.
            </p>
          </div>
          <Button onClick={openCreateModal} className="shrink-0">
            <Plus className="h-4 w-4" />
            Add Staff / User
          </Button>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Matching Accounts
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-900">{meta.total}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Users className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Active Accounts
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-emerald-700">
                  {meta.activeCount}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <UserCheck className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Inactive Accounts
                </p>
                <p className="mt-1 font-mono text-2xl font-bold text-slate-700">
                  {Math.max(0, meta.total - meta.activeCount)}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <UserX className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {feedback && (
          <Alert tone="emerald" className="flex items-center justify-between">
            <span>{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback('')}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </Alert>
        )}

        {pageError && (
          <Alert tone="rose" className="flex flex-wrap items-center justify-between gap-2">
            <span>{pageError}</span>
            <Button variant="outline" size="sm" onClick={fetchUsers}>
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </Alert>
        )}

        {/* Filter Toolbar */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>User Directory</CardTitle>
            <CardDescription>
              Role changes and deactivations invalidate active session cookies immediately.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <form
              onSubmit={handleSearchSubmit}
              className="grid gap-3 md:grid-cols-12 md:items-center"
            >
              <div className="relative md:col-span-5">
                <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <Input
                  className="pl-9"
                  placeholder="Search by name or email..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>

              <div className="md:col-span-3">
                <Select
                  aria-label="Filter by role"
                  value={filters.role}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, role: e.target.value, page: 1 }))
                  }
                >
                  <option value="">All Roles</option>
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  aria-label="Filter by status"
                  value={filters.isActive}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, isActive: e.target.value, page: 1 }))
                  }
                >
                  <option value="">All Status</option>
                  <option value="true">Active</option>
                  <option value="false">Inactive</option>
                </Select>
              </div>

              <div className="flex gap-2 md:col-span-2">
                <Button type="submit" variant="outline" className="w-full">
                  Search
                </Button>
              </div>
            </form>

            {loading ? (
              <div className="space-y-3 py-6">
                {[1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="h-14 animate-pulse rounded-lg border border-slate-100 bg-slate-100/70"
                  />
                ))}
              </div>
            ) : users.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                No user accounts match the current filters.
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Name</th>
                        <th className="px-4 py-3 font-semibold">Email</th>
                        <th className="px-4 py-3 font-semibold">Role</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold">Last Login</th>
                        <th className="px-4 py-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {users.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-medium text-slate-900">
                            <div>{u.fullName}</div>
                            {u.phone && <div className="text-xs text-slate-500">{u.phone}</div>}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-700">{u.email}</td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={ROLE_BADGE_TONE[u.role] || 'slate'}>
                                {ROLE_META[u.role]?.label || u.role}
                              </Badge>
                              {u.role === ROLES.NURSE && (
                                <Badge
                                  tone={u.permissions?.canPublishLabResults ? 'emerald' : 'slate'}
                                >
                                  {u.permissions?.canPublishLabResults
                                    ? 'Lab Publish: On'
                                    : 'Lab Publish: Off'}
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={u.isActive ? 'emerald' : 'rose'}>
                              {u.isActive ? 'Active' : 'Inactive'}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {formatDate(u.lastLoginAt)}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditModal(u)}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openRoleModal(u)}
                              >
                                <Shield className="h-3.5 w-3.5" />
                                Role
                              </Button>
                              {u.role === ROLES.NURSE && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={submitting}
                                  onClick={() => handleToggleLabPublish(u)}
                                >
                                  {u.permissions?.canPublishLabResults
                                    ? 'Revoke Lab Publish'
                                    : 'Grant Lab Publish'}
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant={u.isActive ? 'outline' : 'default'}
                                onClick={() => openStatusModal(u)}
                              >
                                {u.isActive ? 'Deactivate' : 'Activate'}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card Fallback */}
                <div className="space-y-3 md:hidden">
                  {users.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-lg border border-slate-200 bg-white p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-medium text-slate-900">{u.fullName}</p>
                          <p className="font-mono text-xs text-slate-600">{u.email}</p>
                        </div>
                        <Badge tone={u.isActive ? 'emerald' : 'rose'}>
                          {u.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <Badge tone={ROLE_BADGE_TONE[u.role] || 'slate'}>
                          {ROLE_META[u.role]?.label || u.role}
                        </Badge>
                        <span>Last login: {formatDate(u.lastLoginAt)}</span>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button size="sm" variant="outline" onClick={() => openEditModal(u)}>
                          Edit
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openRoleModal(u)}>
                          Change Role
                        </Button>
                        <Button
                          size="sm"
                          variant={u.isActive ? 'outline' : 'default'}
                          onClick={() => openStatusModal(u)}
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm text-slate-600">
              <span>
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={meta.page <= 1 || loading}
                  onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={meta.page >= meta.totalPages || loading}
                  onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
                >
                  Next
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Create Staff Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Staff or User Account"
        description="Assign a single canonical least-privilege role."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="create-name">Full Name</Label>
            <Input
              id="create-name"
              value={formState.fullName}
              onChange={(e) => setFormState((p) => ({ ...p, fullName: e.target.value }))}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-email">Email</Label>
            <Input
              id="create-email"
              type="email"
              value={formState.email}
              onChange={(e) => setFormState((p) => ({ ...p, email: e.target.value }))}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="create-role">Role</Label>
              <Select
                id="create-role"
                value={formState.role}
                onChange={(e) => setFormState((p) => ({ ...p, role: e.target.value }))}
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-phone">Phone (Optional)</Label>
              <Input
                id="create-phone"
                value={formState.phone}
                onChange={(e) => setFormState((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-password">Temporary Password</Label>
            <Input
              id="create-password"
              type="password"
              placeholder="Min 8 chars, letters & numbers"
              value={formState.password}
              onChange={(e) => setFormState((p) => ({ ...p, password: e.target.value }))}
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Staff Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Account Details"
        description={editTarget ? `Updating ${editTarget.email}` : ''}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="edit-name">Full Name</Label>
            <Input
              id="edit-name"
              value={formState.fullName}
              onChange={(e) => setFormState((p) => ({ ...p, fullName: e.target.value }))}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-email">Email</Label>
            <Input
              id="edit-email"
              type="email"
              value={formState.email}
              onChange={(e) => setFormState((p) => ({ ...p, email: e.target.value }))}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-phone">Phone</Label>
            <Input
              id="edit-phone"
              value={formState.phone}
              onChange={(e) => setFormState((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Change Role Modal */}
      <Modal
        open={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title="Change User Role"
        description={
          roleTarget
            ? `Changing role for ${roleTarget.fullName} immediately invalidates their active session.`
            : ''
        }
      >
        <form onSubmit={handleRoleSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="change-role-select">New Role</Label>
            <Select
              id="change-role-select"
              value={formState.role}
              onChange={(e) => setFormState((p) => ({ ...p, role: e.target.value }))}
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRoleTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Updating...' : 'Update Role'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={statusTarget?.isActive ? 'Deactivate Account?' : 'Activate Account?'}
        description={
          statusTarget?.isActive
            ? `Deactivating ${statusTarget?.fullName} will revoke all active session cookies immediately.`
            : `Restore active login access for ${statusTarget?.fullName}.`
        }
      >
        <div className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setStatusTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={statusTarget?.isActive ? 'destructive' : 'default'}
              onClick={handleStatusConfirm}
              disabled={submitting}
            >
              {submitting
                ? 'Processing...'
                : statusTarget?.isActive
                  ? 'Confirm Deactivate'
                  : 'Confirm Activate'}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
