import { useCallback, useEffect, useState } from 'react';
import { Edit2, Plus, RefreshCw, Search, Shield, UserCheck, UserX, Users } from 'lucide-react';
import { userApi } from '@/services/userApi';
import { ROLE_ASSIGNMENT_OPTIONS, ROLE_META, ROLE_OPTIONS, ROLES } from '@/utils/roles';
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
  if (!iso) return 'এখনো সাইন ইন করেননি';
  return new Date(iso).toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getStaffError(error, fallback) {
  if (error.status === 401) return 'আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।';
  if (error.status === 403) return 'এই কাজটি করার অনুমতি নেই।';
  if (error.status === 409) return 'এই তথ্যের সঙ্গে একটি অ্যাকাউন্ট আগে থেকেই রয়েছে।';
  if (error.status === 429) return 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
  if (error.status === 400) return 'তথ্যগুলো যাচাই করে আবার চেষ্টা করুন।';
  return fallback;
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
      setPageError(getStaffError(err, 'কর্মী অ্যাকাউন্টের তালিকা আনা যায়নি। আবার চেষ্টা করুন।'));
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
      setFeedback(`${formState.fullName}-এর অ্যাকাউন্ট তৈরি হয়েছে।`);
      await fetchUsers();
    } catch (err) {
      setModalError(getStaffError(err, 'অ্যাকাউন্ট তৈরি করা যায়নি। আবার চেষ্টা করুন।'));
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
      setFeedback(`${formState.fullName}-এর তথ্য হালনাগাদ হয়েছে।`);
      await fetchUsers();
    } catch (err) {
      setModalError(getStaffError(err, 'তথ্য হালনাগাদ করা যায়নি। আবার চেষ্টা করুন।'));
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
      setFeedback(`${roleTarget.fullName}-এর ভূমিকা ${ROLE_META[formState.role]?.label}-এ পরিবর্তন হয়েছে।`);
      await fetchUsers();
    } catch (err) {
      setModalError(getStaffError(err, 'ভূমিকা পরিবর্তন করা যায়নি। আবার চেষ্টা করুন।'));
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
        `${statusTarget.fullName}-এর অ্যাকাউন্ট ${nextIsActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'} করা হয়েছে।`
      );
      await fetchUsers();
    } catch (err) {
      setModalError(getStaffError(err, 'অ্যাকাউন্টের অবস্থা হালনাগাদ করা যায়নি। আবার চেষ্টা করুন।'));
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
        `${targetUser.fullName}-এর পরীক্ষার ফল প্রকাশের অনুমতি ${nextAllowed ? 'দেওয়া' : 'প্রত্যাহার'} হয়েছে।`
      );
      await fetchUsers();
    } catch (err) {
      setPageError(getStaffError(err, 'অনুমতি হালনাগাদ করা যায়নি। আবার চেষ্টা করুন।'));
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
              কর্মী ও ভূমিকা ব্যবস্থাপনা
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              কর্মী অ্যাকাউন্ট তৈরি করুন, নির্ধারিত ভূমিকা দিন এবং অ্যাকাউন্টের অবস্থা পরিচালনা করুন।
            </p>
          </div>
          <Button onClick={openCreateModal} className="shrink-0">
            <Plus className="h-4 w-4" />
            কর্মী বা ব্যবহারকারী যোগ করুন
          </Button>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  মিলে যাওয়া অ্যাকাউন্ট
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
                  সক্রিয় অ্যাকাউন্ট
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
                  নিষ্ক্রিয় অ্যাকাউন্ট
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
              বন্ধ করুন
            </button>
          </Alert>
        )}

        {pageError && (
          <Alert tone="rose" className="flex flex-wrap items-center justify-between gap-2">
            <span>{pageError}</span>
            <Button variant="outline" size="sm" onClick={fetchUsers}>
              <RefreshCw className="h-3.5 w-3.5" />
              আবার চেষ্টা করুন
            </Button>
          </Alert>
        )}

        {/* Filter Toolbar */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>ব্যবহারকারীর তালিকা</CardTitle>
            <CardDescription>
              ভূমিকা পরিবর্তন বা অ্যাকাউন্ট নিষ্ক্রিয় করলে সংশ্লিষ্ট সক্রিয় সেশন সঙ্গে সঙ্গে বন্ধ হবে।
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
                  aria-label="নাম বা ইমেইল দিয়ে খুঁজুন"
                  placeholder="নাম বা ইমেইল লিখুন…"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>

              <div className="md:col-span-3">
                <Select
                  aria-label="ভূমিকা অনুযায়ী বাছাই করুন"
                  value={filters.role}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, role: e.target.value, page: 1 }))
                  }
                >
                  <option value="">সব ভূমিকা</option>
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="md:col-span-2">
                <Select
                  aria-label="অবস্থা অনুযায়ী বাছাই করুন"
                  value={filters.isActive}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, isActive: e.target.value, page: 1 }))
                  }
                >
                  <option value="">সব অবস্থা</option>
                  <option value="true">সক্রিয়</option>
                  <option value="false">নিষ্ক্রিয়</option>
                </Select>
              </div>

              <div className="flex gap-2 md:col-span-2">
                <Button type="submit" variant="outline" className="w-full">
                  খুঁজুন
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
                এই বাছাইয়ের সঙ্গে মেলে এমন কোনো অ্যাকাউন্ট নেই।
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3 font-semibold">নাম</th>
                        <th className="px-4 py-3 font-semibold">ইমেইল</th>
                        <th className="px-4 py-3 font-semibold">ভূমিকা</th>
                        <th className="px-4 py-3 font-semibold">অবস্থা</th>
                        <th className="px-4 py-3 font-semibold">শেষ সাইন ইন</th>
                        <th className="px-4 py-3 text-right font-semibold">কাজ</th>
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
                                    ? 'পরীক্ষার ফল প্রকাশ: চালু'
                                    : 'পরীক্ষার ফল প্রকাশ: বন্ধ'}
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={u.isActive ? 'emerald' : 'rose'}>
                              {u.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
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
                                সম্পাদনা
                              </Button>
                              {u.role !== ROLES.SUPER_ADMIN && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openRoleModal(u)}
                                >
                                  <Shield className="h-3.5 w-3.5" />
                                  ভূমিকা
                                </Button>
                              )}
                              {u.role === ROLES.NURSE && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={submitting}
                                  onClick={() => handleToggleLabPublish(u)}
                                >
                                  {u.permissions?.canPublishLabResults
                                    ? 'ফল প্রকাশের অনুমতি প্রত্যাহার'
                                    : 'ফল প্রকাশের অনুমতি দিন'}
                                </Button>
                              )}
                              {u.role !== ROLES.SUPER_ADMIN && (
                                <Button
                                  size="sm"
                                  variant={u.isActive ? 'outline' : 'default'}
                                  onClick={() => openStatusModal(u)}
                                >
                                  {u.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                                </Button>
                              )}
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
                          {u.isActive ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <Badge tone={ROLE_BADGE_TONE[u.role] || 'slate'}>
                          {ROLE_META[u.role]?.label || u.role}
                        </Badge>
                        <span>শেষ সাইন ইন: {formatDate(u.lastLoginAt)}</span>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button size="sm" variant="outline" onClick={() => openEditModal(u)}>
                          সম্পাদনা
                        </Button>
                        {u.role !== ROLES.SUPER_ADMIN && (
                          <>
                            <Button size="sm" variant="outline" onClick={() => openRoleModal(u)}>
                              ভূমিকা পরিবর্তন
                            </Button>
                            <Button
                              size="sm"
                              variant={u.isActive ? 'outline' : 'default'}
                              onClick={() => openStatusModal(u)}
                            >
                              {u.isActive ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Pagination */}
            <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm text-slate-600">
              <span>
                পৃষ্ঠা {meta.page} / {meta.totalPages} (মোট {meta.total})
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={meta.page <= 1 || loading}
                  onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
                >
                  আগের পৃষ্ঠা
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={meta.page >= meta.totalPages || loading}
                  onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
                >
                  পরের পৃষ্ঠা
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
        title="কর্মী বা ব্যবহারকারীর অ্যাকাউন্ট যোগ করুন"
        description="প্রয়োজন অনুযায়ী নির্ধারিত একটি ভূমিকা বেছে নিন।"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="create-name">পূর্ণ নাম</Label>
            <Input
              id="create-name"
              value={formState.fullName}
              onChange={(e) => setFormState((p) => ({ ...p, fullName: e.target.value }))}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-email">ইমেইল ঠিকানা</Label>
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
              <Label htmlFor="create-role">ভূমিকা</Label>
              <Select
                id="create-role"
                value={formState.role}
                onChange={(e) => setFormState((p) => ({ ...p, role: e.target.value }))}
              >
                {ROLE_OPTIONS.filter((opt) => opt.value !== ROLES.PATIENT).map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-phone">ফোন নম্বর (ঐচ্ছিক)</Label>
              <Input
                id="create-phone"
                value={formState.phone}
                onChange={(e) => setFormState((p) => ({ ...p, phone: e.target.value }))}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-password">প্রাথমিক পাসওয়ার্ড</Label>
            <Input
              id="create-password"
              type="password"
              placeholder="কমপক্ষে ৮ অক্ষর, ইংরেজি অক্ষর ও সংখ্যা"
              value={formState.password}
              onChange={(e) => setFormState((p) => ({ ...p, password: e.target.value }))}
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              বাতিল
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'তৈরি হচ্ছে…' : 'অ্যাকাউন্ট তৈরি করুন'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Staff Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="অ্যাকাউন্টের তথ্য সম্পাদনা"
        description={editTarget ? `${editTarget.email}-এর তথ্য হালনাগাদ করুন` : ''}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="edit-name">পূর্ণ নাম</Label>
            <Input
              id="edit-name"
              value={formState.fullName}
              onChange={(e) => setFormState((p) => ({ ...p, fullName: e.target.value }))}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-email">ইমেইল ঠিকানা</Label>
            <Input
              id="edit-email"
              type="email"
              value={formState.email}
              onChange={(e) => setFormState((p) => ({ ...p, email: e.target.value }))}
              required
              disabled={editTarget?.role === ROLES.SUPER_ADMIN}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-phone">ফোন নম্বর</Label>
            <Input
              id="edit-phone"
              value={formState.phone}
              onChange={(e) => setFormState((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              বাতিল
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'সংরক্ষণ হচ্ছে…' : 'পরিবর্তন সংরক্ষণ করুন'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Change Role Modal */}
      <Modal
        open={Boolean(roleTarget)}
        onClose={() => setRoleTarget(null)}
        title="ব্যবহারকারীর ভূমিকা পরিবর্তন"
        description={
          roleTarget
            ? `${roleTarget.fullName}-এর ভূমিকা পরিবর্তন করলে তাঁর সক্রিয় সেশন বন্ধ হবে।`
            : ''
        }
      >
        <form onSubmit={handleRoleSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="change-role-select">নতুন ভূমিকা</Label>
            <Select
              id="change-role-select"
              value={formState.role}
              onChange={(e) => setFormState((p) => ({ ...p, role: e.target.value }))}
            >
              {ROLE_ASSIGNMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRoleTarget(null)}>
              বাতিল
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'হালনাগাদ হচ্ছে…' : 'ভূমিকা হালনাগাদ করুন'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={statusTarget?.isActive ? 'অ্যাকাউন্ট নিষ্ক্রিয় করবেন?' : 'অ্যাকাউন্ট সক্রিয় করবেন?'}
        description={
          statusTarget?.isActive
            ? `${statusTarget?.fullName}-এর অ্যাকাউন্ট নিষ্ক্রিয় করলে সব সক্রিয় সেশন বন্ধ হবে।`
            : `${statusTarget?.fullName}-এর সাইন ইন সুবিধা আবার চালু হবে।`
        }
      >
        <div className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setStatusTarget(null)}>
              বাতিল
            </Button>
            <Button
              variant={statusTarget?.isActive ? 'destructive' : 'default'}
              onClick={handleStatusConfirm}
              disabled={submitting}
            >
              {submitting
                ? 'প্রক্রিয়াধীন…'
                : statusTarget?.isActive
                  ? 'নিষ্ক্রিয় করা নিশ্চিত করুন'
                  : 'সক্রিয় করা নিশ্চিত করুন'}
            </Button>
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
