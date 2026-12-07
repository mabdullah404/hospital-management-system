import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Edit2,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Search,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { departmentApi } from '@/services/departmentApi';
import { doctorApi } from '@/services/doctorApi';
import { userApi } from '@/services/userApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input, Label } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const DAY_OPTIONS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

const TIME_24_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function validateScheduleInput(slotDurationMinutes, weeklySchedule) {
  const duration = Number(slotDurationMinutes);
  if (!Number.isInteger(duration) || duration < 10 || duration > 120) {
    return 'Slot duration must be a whole number between 10 and 120 minutes.';
  }

  const seenDays = new Set();
  for (const slot of weeklySchedule) {
    const day = Number(slot.dayOfWeek);
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      return 'Each schedule entry must select a valid day of week (Sunday–Saturday).';
    }
    if (seenDays.has(day)) {
      return 'Duplicate days are not allowed in the weekly schedule.';
    }
    seenDays.add(day);

    if (!TIME_24_REGEX.test(slot.startTime) || !TIME_24_REGEX.test(slot.endTime)) {
      return 'Start and end times must follow HH:mm 24-hour format.';
    }
    if (slot.isAvailable && slot.startTime >= slot.endTime) {
      return 'Start time must be earlier than end time for available schedule entries.';
    }
  }
  return '';
}

function ScheduleRowsEditor({ weeklySchedule, onChange, idPrefix }) {
  function handleAddRow() {
    const usedDays = new Set(weeklySchedule.map((s) => Number(s.dayOfWeek)));
    const nextDay = DAY_OPTIONS.find((d) => !usedDays.has(d.value))?.value ?? 1;
    onChange([
      ...weeklySchedule,
      { dayOfWeek: nextDay, startTime: '09:00', endTime: '13:00', isAvailable: true },
    ]);
  }

  function handleRemoveRow(index) {
    onChange(weeklySchedule.filter((_, i) => i !== index));
  }

  function handleUpdateRow(index, field, value) {
    onChange(
      weeklySchedule.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <Label>Weekly Schedule Entries</Label>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={weeklySchedule.length >= 7}
          onClick={handleAddRow}
        >
          <Plus className="h-3.5 w-3.5" />
          Add Day
        </Button>
      </div>

      {weeklySchedule.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-500">
          No schedule days configured yet. Click &ldquo;Add Day&rdquo; to define consultation
          hours.
        </p>
      ) : (
        <div className="space-y-2">
          {weeklySchedule.map((slot, index) => (
            <div
              key={`${idPrefix}-slot-${index}`}
              className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-12 sm:items-center"
            >
              <div className="sm:col-span-4">
                <Select
                  aria-label={`Schedule day ${index + 1}`}
                  value={String(slot.dayOfWeek)}
                  onChange={(e) => handleUpdateRow(index, 'dayOfWeek', Number(e.target.value))}
                >
                  {DAY_OPTIONS.map((day) => (
                    <option key={day.value} value={day.value}>
                      {day.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="sm:col-span-3">
                <Input
                  aria-label={`Start time ${index + 1}`}
                  placeholder="09:00"
                  value={slot.startTime}
                  onChange={(e) => handleUpdateRow(index, 'startTime', e.target.value)}
                />
              </div>
              <div className="sm:col-span-3">
                <Input
                  aria-label={`End time ${index + 1}`}
                  placeholder="13:00"
                  value={slot.endTime}
                  onChange={(e) => handleUpdateRow(index, 'endTime', e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between gap-2 sm:col-span-2">
                <label className="flex items-center gap-1 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    aria-label={`Available ${index + 1}`}
                    checked={Boolean(slot.isAvailable)}
                    onChange={(e) => handleUpdateRow(index, 'isAvailable', e.target.checked)}
                  />
                  Open
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove schedule row ${index + 1}`}
                  onClick={() => handleRemoveRow(index)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function DoctorManagementPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;

  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [doctorUsers, setDoctorUsers] = useState([]);
  const [counts, setCounts] = useState({ total: 0, active: 0, inactive: 0 });
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });

  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({
    search: '',
    departmentId: '',
    status: 'all',
    page: 1,
  });

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Modal states
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [createForm, setCreateForm] = useState({
    userId: '',
    departmentId: '',
    specialization: '',
    licenseNumber: '',
    qualification: '',
    slotDurationMinutes: 20,
    bio: '',
    weeklySchedule: [],
  });

  const [editForm, setEditForm] = useState({
    departmentId: '',
    specialization: '',
    licenseNumber: '',
    qualification: '',
    bio: '',
  });

  const [scheduleForm, setScheduleForm] = useState({
    slotDurationMinutes: 20,
    weeklySchedule: [],
    bio: '',
  });

  const fetchDoctors = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const includeInactive =
        isSuperAdmin && (filters.status === 'all' || filters.status === 'inactive');

      const res = await doctorApi.getDoctors({
        search: filters.search,
        departmentId: filters.departmentId,
        includeInactive: includeInactive ? 'true' : 'false',
        page: filters.page,
        limit: 20,
      });

      const list = res.data?.doctors || [];
      const activeCount = res.meta?.activeCount ?? list.filter((d) => d.isActive).length;
      const inactiveCount = res.meta?.inactiveCount ?? list.filter((d) => !d.isActive).length;

      setDoctors(list);
      setCounts({
        total: activeCount + inactiveCount,
        active: activeCount,
        inactive: inactiveCount,
      });
      setMeta({
        page: res.meta?.page ?? 1,
        limit: res.meta?.limit ?? 20,
        total: res.meta?.total ?? list.length,
        totalPages: res.meta?.totalPages ?? 1,
      });
    } catch (err) {
      setPageError(err.message || 'Failed to load doctor directory.');
    } finally {
      setLoading(false);
    }
  }, [filters, isSuperAdmin]);

  const fetchSupportingCatalogs = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const [deptRes, usersRes] = await Promise.all([
        departmentApi.getDepartments({ includeInactive: 'false', limit: 100 }),
        userApi.listUsers({ role: ROLES.DOCTOR, isActive: 'true', limit: 100 }),
      ]);
      setDepartments(deptRes.data?.departments || []);
      setDoctorUsers(usersRes.data?.users || []);
    } catch {
      // Non-fatal; modals surface missing options clearly if catalogs fail
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  useEffect(() => {
    fetchSupportingCatalogs();
  }, [fetchSupportingCatalogs]);

  const visibleDoctors = useMemo(() => {
    if (filters.status === 'active') {
      return doctors.filter((d) => d.isActive);
    }
    if (filters.status === 'inactive') {
      return doctors.filter((d) => !d.isActive);
    }
    return doctors;
  }, [doctors, filters.status]);

  const departmentCoverageCount = useMemo(() => {
    return new Set(doctors.map((d) => d.departmentId).filter(Boolean)).size;
  }, [doctors]);

  const assignedUserIds = useMemo(() => {
    return new Set(doctors.map((d) => d.userId).filter(Boolean));
  }, [doctors]);

  const eligibleDoctorUsers = useMemo(() => {
    return doctorUsers.filter((u) => !assignedUserIds.has(u.id));
  }, [doctorUsers, assignedUserIds]);

  function handleSearchSubmit(event) {
    event.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput.trim(), page: 1 }));
  }

  function handleResetFilters() {
    setSearchInput('');
    setFilters({ search: '', departmentId: '', status: 'all', page: 1 });
  }

  function openCreateModal() {
    setModalError('');
    setCreateForm({
      userId: eligibleDoctorUsers[0]?.id || '',
      departmentId: departments[0]?.id || '',
      specialization: '',
      licenseNumber: '',
      qualification: '',
      slotDurationMinutes: 20,
      bio: '',
      weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '13:00', isAvailable: true }],
    });
    setCreateOpen(true);
  }

  function openEditModal(doctor) {
    setModalError('');
    setEditTarget(doctor);
    setEditForm({
      departmentId: doctor.departmentId || '',
      specialization: doctor.specialization || '',
      licenseNumber: doctor.licenseNumber || '',
      qualification: doctor.qualification || '',
      bio: doctor.bio || '',
    });
  }

  function openScheduleModal(doctor) {
    setModalError('');
    setScheduleTarget(doctor);
    setScheduleForm({
      slotDurationMinutes: doctor.slotDurationMinutes ?? 20,
      weeklySchedule: (doctor.weeklySchedule || []).map((slot) => ({ ...slot })),
      bio: doctor.bio || '',
    });
  }

  async function handleCreateSubmit(event) {
    event.preventDefault();
    if (submitting) return;
    setModalError('');

    if (!createForm.userId) {
      setModalError('Select an existing active doctor user account.');
      return;
    }
    if (!createForm.departmentId) {
      setModalError('Select an active clinical department.');
      return;
    }
    if (createForm.specialization.trim().length < 2) {
      setModalError('Specialization must be at least 2 characters.');
      return;
    }
    if (createForm.licenseNumber.trim().length < 2) {
      setModalError('License number must be at least 2 characters.');
      return;
    }

    const scheduleValidationError = validateScheduleInput(
      createForm.slotDurationMinutes,
      createForm.weeklySchedule
    );
    if (scheduleValidationError) {
      setModalError(scheduleValidationError);
      return;
    }

    setSubmitting(true);
    try {
      await doctorApi.createDoctor({
        userId: createForm.userId,
        departmentId: createForm.departmentId,
        specialization: createForm.specialization.trim(),
        licenseNumber: createForm.licenseNumber.trim(),
        qualification: createForm.qualification.trim(),
        slotDurationMinutes: Number(createForm.slotDurationMinutes),
        bio: createForm.bio.trim(),
        weeklySchedule: createForm.weeklySchedule.map((s) => ({
          dayOfWeek: Number(s.dayOfWeek),
          startTime: s.startTime.trim(),
          endTime: s.endTime.trim(),
          isAvailable: Boolean(s.isAvailable),
        })),
      });
      setCreateOpen(false);
      setFeedback('Doctor profile created successfully.');
      await fetchDoctors();
    } catch (err) {
      setModalError(err.message || 'Failed to create doctor profile.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSubmit(event) {
    event.preventDefault();
    if (submitting || !editTarget) return;
    setModalError('');

    if (!editForm.departmentId) {
      setModalError('Department is required.');
      return;
    }
    if (editForm.specialization.trim().length < 2) {
      setModalError('Specialization must be at least 2 characters.');
      return;
    }
    if (editForm.licenseNumber.trim().length < 2) {
      setModalError('License number must be at least 2 characters.');
      return;
    }

    setSubmitting(true);
    try {
      await doctorApi.updateDoctor(editTarget.id, {
        departmentId: editForm.departmentId,
        specialization: editForm.specialization.trim(),
        licenseNumber: editForm.licenseNumber.trim(),
        qualification: editForm.qualification.trim(),
        bio: editForm.bio.trim(),
      });
      setEditTarget(null);
      setFeedback(`Updated profile for ${editTarget.fullName}.`);
      await fetchDoctors();
    } catch (err) {
      setModalError(err.message || 'Failed to update doctor profile.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleScheduleSubmit(event) {
    event.preventDefault();
    if (submitting || !scheduleTarget) return;
    setModalError('');

    const validationError = validateScheduleInput(
      scheduleForm.slotDurationMinutes,
      scheduleForm.weeklySchedule
    );
    if (validationError) {
      setModalError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      await doctorApi.updateDoctorSchedule(scheduleTarget.id, {
        slotDurationMinutes: Number(scheduleForm.slotDurationMinutes),
        weeklySchedule: scheduleForm.weeklySchedule.map((s) => ({
          dayOfWeek: Number(s.dayOfWeek),
          startTime: s.startTime.trim(),
          endTime: s.endTime.trim(),
          isAvailable: Boolean(s.isAvailable),
        })),
        bio: scheduleForm.bio.trim(),
      });
      setScheduleTarget(null);
      setFeedback(`Updated weekly schedule for ${scheduleTarget.fullName}.`);
      await fetchDoctors();
    } catch (err) {
      setModalError(err.message || 'Failed to update doctor schedule.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusConfirm() {
    if (submitting || !statusTarget) return;
    setSubmitting(true);
    setModalError('');
    try {
      const nextIsActive = !statusTarget.isActive;
      await doctorApi.updateDoctor(statusTarget.id, { isActive: nextIsActive });
      setFeedback(
        nextIsActive
          ? `${statusTarget.fullName} profile has been activated.`
          : `${statusTarget.fullName} profile has been deactivated.`
      );
      setStatusTarget(null);
      await fetchDoctors();
    } catch (err) {
      setModalError(err.message || 'Failed to update doctor status.');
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
              Doctor Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Link doctor accounts to clinical departments, manage credentials, and configure weekly
              consultation schedules.
            </p>
          </div>
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Add Doctor Profile
          </Button>
        </div>

        {feedback && <Alert tone="emerald">{feedback}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="flex items-center justify-between pt-6">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Total Doctors
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                  {counts.total}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Stethoscope className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between pt-6">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Active Doctors
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-emerald-700">
                  {counts.active}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between pt-6">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Inactive Doctors
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-amber-700">
                  {counts.inactive}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <Power className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between pt-6">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Department Coverage
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-900">
                  {departmentCoverageCount}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <Building2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Doctor Directory</CardTitle>
            <CardDescription>
              Search by doctor name, specialization, or license number, and filter by department or
              status.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-col gap-3 lg:flex-row lg:items-center"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  aria-label="Search doctors"
                  placeholder="Search by doctor name, specialization, or license..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-9"
                />
              </div>

              <Select
                aria-label="Filter by department"
                value={filters.departmentId}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, departmentId: e.target.value, page: 1 }))
                }
                className="lg:w-52"
              >
                <option value="">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name} ({dept.code})
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Filter by status"
                value={filters.status}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, status: e.target.value, page: 1 }))
                }
                className="lg:w-40"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>

              <div className="flex gap-2">
                <Button type="submit" variant="secondary">
                  Search
                </Button>
                {(filters.search || filters.departmentId || filters.status !== 'all') && (
                  <Button type="button" variant="ghost" onClick={handleResetFilters}>
                    <RotateCcw className="h-4 w-4" />
                    Reset
                  </Button>
                )}
              </div>
            </form>

            {pageError && (
              <Alert tone="rose" className="flex flex-wrap items-center justify-between gap-3">
                <span>{pageError}</span>
                <Button size="sm" variant="outline" onClick={fetchDoctors}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  Retry
                </Button>
              </Alert>
            )}

            {loading ? (
              <p className="py-10 text-center text-sm text-slate-500">
                Loading doctor profiles...
              </p>
            ) : visibleDoctors.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No doctor profiles match the current filters.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-3 pr-4 font-semibold">Doctor Name</th>
                      <th className="py-3 pr-4 font-semibold">Specialization</th>
                      <th className="py-3 pr-4 font-semibold">Department</th>
                      <th className="py-3 pr-4 font-semibold">License No.</th>
                      <th className="py-3 pr-4 font-semibold">Qualification</th>
                      <th className="py-3 pr-4 font-semibold">Slot</th>
                      <th className="py-3 pr-4 font-semibold">Status</th>
                      <th className="py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleDoctors.map((doctor) => (
                      <tr key={doctor.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-4 font-medium text-slate-900">
                          {doctor.fullName || doctor.user?.fullName || '—'}
                        </td>
                        <td className="py-3 pr-4 text-slate-700">{doctor.specialization}</td>
                        <td className="py-3 pr-4 text-slate-700">
                          {doctor.department
                            ? `${doctor.department.name} (${doctor.department.code})`
                            : '—'}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-slate-700">
                          {doctor.licenseNumber}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {doctor.qualification || '—'}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {doctor.slotDurationMinutes} min
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={doctor.isActive ? 'emerald' : 'amber'}>
                            {doctor.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditModal(doctor)}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openScheduleModal(doctor)}
                            >
                              <CalendarClock className="h-3.5 w-3.5" />
                              Schedule
                            </Button>
                            <Button
                              size="sm"
                              variant={doctor.isActive ? 'ghost' : 'secondary'}
                              onClick={() => {
                                setModalError('');
                                setStatusTarget(doctor);
                              }}
                            >
                              <Power className="h-3.5 w-3.5" />
                              {doctor.isActive ? 'Deactivate' : 'Activate'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {meta.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span>
                  Page {meta.page} of {meta.totalPages} ({meta.total} total)
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={meta.page <= 1}
                    onClick={() =>
                      setFilters((prev) => ({ ...prev, page: Math.max(1, prev.page - 1) }))
                    }
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={meta.page >= meta.totalPages}
                    onClick={() =>
                      setFilters((prev) => ({ ...prev, page: prev.page + 1 }))
                    }
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Create Doctor Profile Modal */}
      <Modal
        open={createOpen}
        onClose={() => !submitting && setCreateOpen(false)}
        title="Add Doctor Profile"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div>
            <Label htmlFor="create-doctor-user">Linked Doctor User Account</Label>
            <Select
              id="create-doctor-user"
              value={createForm.userId}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, userId: e.target.value }))}
            >
              <option value="">Select active doctor user...</option>
              {eligibleDoctorUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="create-doctor-department">Department</Label>
            <Select
              id="create-doctor-department"
              value={createForm.departmentId}
              onChange={(e) =>
                setCreateForm((prev) => ({ ...prev, departmentId: e.target.value }))
              }
            >
              <option value="">Select active department...</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="create-specialization">Specialization</Label>
              <Input
                id="create-specialization"
                placeholder="Cardiologist"
                value={createForm.specialization}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, specialization: e.target.value }))
                }
              />
            </div>
            <div>
              <Label htmlFor="create-license">License Number</Label>
              <Input
                id="create-license"
                placeholder="BMDC-CARD-1002"
                value={createForm.licenseNumber}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, licenseNumber: e.target.value }))
                }
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="create-qualification">Qualification</Label>
              <Input
                id="create-qualification"
                placeholder="MBBS, MD"
                value={createForm.qualification}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, qualification: e.target.value }))
                }
              />
            </div>
            <div>
              <Label htmlFor="create-slot-duration">Slot Duration (min)</Label>
              <Input
                id="create-slot-duration"
                type="number"
                min={10}
                max={120}
                value={createForm.slotDurationMinutes}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, slotDurationMinutes: e.target.value }))
                }
              />
            </div>
          </div>

          <div>
            <Label htmlFor="create-bio">Public Bio</Label>
            <Input
              id="create-bio"
              placeholder="Brief professional summary..."
              value={createForm.bio}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, bio: e.target.value }))}
            />
          </div>

          <ScheduleRowsEditor
            idPrefix="create"
            weeklySchedule={createForm.weeklySchedule}
            onChange={(next) => setCreateForm((prev) => ({ ...prev, weeklySchedule: next }))}
          />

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
              {submitting ? 'Saving...' : 'Create Doctor Profile'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Doctor Profile Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => !submitting && setEditTarget(null)}
        title={`Edit Doctor — ${editTarget?.fullName || ''}`}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div>
            <Label htmlFor="edit-department">Department</Label>
            <Select
              id="edit-department"
              value={editForm.departmentId}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, departmentId: e.target.value }))
              }
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="edit-specialization">Specialization</Label>
            <Input
              id="edit-specialization"
              value={editForm.specialization}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, specialization: e.target.value }))
              }
            />
          </div>

          <div>
            <Label htmlFor="edit-license">License Number</Label>
            <Input
              id="edit-license"
              value={editForm.licenseNumber}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, licenseNumber: e.target.value }))
              }
            />
          </div>

          <div>
            <Label htmlFor="edit-qualification">Qualification</Label>
            <Input
              id="edit-qualification"
              value={editForm.qualification}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, qualification: e.target.value }))
              }
            />
          </div>

          <div>
            <Label htmlFor="edit-bio">Public Bio</Label>
            <Input
              id="edit-bio"
              value={editForm.bio}
              onChange={(e) => setEditForm((prev) => ({ ...prev, bio: e.target.value }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setEditTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Weekly Schedule Editor Modal */}
      <Modal
        open={Boolean(scheduleTarget)}
        onClose={() => !submitting && setScheduleTarget(null)}
        title={`Weekly Schedule — ${scheduleTarget?.fullName || ''}`}
      >
        <form onSubmit={handleScheduleSubmit} className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}

          <div>
            <Label htmlFor="schedule-slot-duration">Slot Duration (minutes)</Label>
            <Input
              id="schedule-slot-duration"
              type="number"
              min={10}
              max={120}
              value={scheduleForm.slotDurationMinutes}
              onChange={(e) =>
                setScheduleForm((prev) => ({ ...prev, slotDurationMinutes: e.target.value }))
              }
            />
          </div>

          <ScheduleRowsEditor
            idPrefix="schedule"
            weeklySchedule={scheduleForm.weeklySchedule}
            onChange={(next) =>
              setScheduleForm((prev) => ({ ...prev, weeklySchedule: next }))
            }
          />

          <div>
            <Label htmlFor="schedule-bio">Public Bio</Label>
            <Input
              id="schedule-bio"
              value={scheduleForm.bio}
              onChange={(e) => setScheduleForm((prev) => ({ ...prev, bio: e.target.value }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setScheduleTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Schedule'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={() => !submitting && setStatusTarget(null)}
        title={statusTarget?.isActive ? 'Deactivate Doctor Profile' : 'Activate Doctor Profile'}
      >
        <div className="space-y-4">
          {modalError && <Alert tone="rose">{modalError}</Alert>}
          <p className="text-sm text-slate-600">
            {statusTarget?.isActive
              ? `Are you sure you want to deactivate ${statusTarget?.fullName}? They will no longer appear in active or public doctor directories.`
              : `Are you sure you want to activate ${statusTarget?.fullName}? They will become visible in active and public doctor directories.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setStatusTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={statusTarget?.isActive ? 'danger' : 'primary'}
              disabled={submitting}
              onClick={handleStatusConfirm}
            >
              {submitting
                ? 'Updating...'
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
