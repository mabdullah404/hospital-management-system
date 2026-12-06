import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Eye,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { patientApi } from '@/services/patientApi';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import {
  BLOOD_GROUP_OPTIONS,
  GENDER_OPTIONS,
  PatientForm,
} from '@/components/patients/PatientForm';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getScopeDescription(role) {
  if (role === ROLES.DOCTOR || role === ROLES.NURSE) {
    return { badge: 'Assigned Care Scope', detail: 'Includes allergies & chronic conditions' };
  }
  if (role === ROLES.ACCOUNTANT) {
    return { badge: 'Billing Contact Only', detail: 'Clinical PHI & demographics masked' };
  }
  if (role === ROLES.SUPER_ADMIN) {
    return { badge: 'Directory Summary', detail: 'Metadata & intake summary only' };
  }
  return { badge: 'Intake & Demographics', detail: 'Clinical allergies & diagnoses masked' };
}

export function PatientsDirectoryPage() {
  const { user } = useAuth();
  const canRegister = user?.role === ROLES.RECEPTIONIST || user?.role === ROLES.SUPER_ADMIN;
  const canViewDetail = user?.role !== ROLES.SUPER_ADMIN;
  const isSummaryOnly =
    user?.role === ROLES.ACCOUNTANT || user?.role === ROLES.SUPER_ADMIN;
  const isAccountant = user?.role === ROLES.ACCOUNTANT;
  const isClinical = user?.role === ROLES.DOCTOR || user?.role === ROLES.NURSE;

  const [patients, setPatients] = useState([]);
  const [meta, setMeta] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
    activeCount: 0,
    portalLinkedCount: 0,
    clinicalScopeLimited: false,
  });
  const [filters, setFilters] = useState({
    search: '',
    gender: '',
    bloodGroup: '',
    isActive: '',
    page: 1,
  });
  const [searchInput, setSearchInput] = useState('');

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [registerOpen, setRegisterOpen] = useState(false);
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchPatients = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const res = await patientApi.listPatients({
        search: filters.search,
        gender: filters.gender,
        bloodGroup: filters.bloodGroup,
        isActive: filters.isActive,
        page: filters.page,
        limit: 10,
      });
      setPatients(res.data?.patients || []);
      setMeta(
        res.meta || {
          page: 1,
          limit: 10,
          total: 0,
          totalPages: 1,
          activeCount: 0,
          portalLinkedCount: 0,
          clinicalScopeLimited: isClinical,
        }
      );
    } catch (err) {
      setPageError(err.message || 'Failed to load patient records.');
    } finally {
      setLoading(false);
    }
  }, [filters, isClinical]);

  useEffect(() => {
    fetchPatients();
  }, [fetchPatients]);

  function handleSearchSubmit(event) {
    event.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput.trim(), page: 1 }));
  }

  function handleResetFilters() {
    setSearchInput('');
    setFilters({ search: '', gender: '', bloodGroup: '', isActive: '', page: 1 });
  }

  async function handleRegisterSubmit(payload) {
    setModalError('');
    setSubmitting(true);
    try {
      const res = await patientApi.registerPatient(payload);
      const created = res.data?.patient;
      setRegisterOpen(false);
      setFeedback(
        `Registered ${created?.firstName || ''} ${created?.lastName || ''} (${created?.mrn || ''})${
          res.data?.portalUserId ? ' with linked portal login.' : '.'
        }`
      );
      await fetchPatients();
    } catch (err) {
      setModalError(err.details?.[0]?.message || err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const scopeInfo = getScopeDescription(user?.role);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Patient Management
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {isAccountant
                ? 'Billing-scoped patient contact directory (clinical PHI excluded).'
                : isClinical
                  ? 'Assigned clinical patient directory with protected health summary.'
                  : 'Register patients, generate MRNs, link portal accounts, and manage demographics.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={fetchPatients} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {canRegister && (
              <Button
                onClick={() => {
                  setModalError('');
                  setRegisterOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Register Patient
              </Button>
            )}
          </div>
        </div>

        {/* KPI Dashboard Row */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Matching Patients
                </p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{meta.total ?? 0}</p>
              </div>
              <Users className="h-8 w-8 text-blue-600" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Active Records
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700">{meta.activeCount ?? 0}</p>
              </div>
              <UserCheck className="h-8 w-8 text-emerald-600" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Portal Linked
                </p>
                <p className="mt-1 text-2xl font-bold text-blue-700">
                  {meta.portalLinkedCount ?? 0}
                </p>
              </div>
              <UserPlus className="h-8 w-8 text-blue-600" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Access Mode
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{scopeInfo.badge}</p>
                <p className="text-xs text-slate-500">{scopeInfo.detail}</p>
              </div>
              <ShieldAlert className="h-8 w-8 text-slate-500" />
            </CardContent>
          </Card>
        </div>

        {isClinical && (
          <Alert tone="blue">
            Module 2 clinical access is deny-by-default: only patients explicitly assigned to your
            care scope appear here until Appointment and Admission workflows are enabled.
          </Alert>
        )}

        {feedback && <Alert tone="emerald">{feedback}</Alert>}
        {pageError && (
          <Alert tone="rose" className="flex items-center justify-between gap-4">
            <span>{pageError}</span>
            <Button size="sm" variant="outline" onClick={fetchPatients}>
              Retry
            </Button>
          </Alert>
        )}

        {/* Directory Search & Filters */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>Patient Directory</CardTitle>
            <CardDescription>
              Search by patient name, MRN (e.g. MRN-2026-0001), or phone number.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleSearchSubmit}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12"
            >
              <div className={isSummaryOnly ? 'relative sm:col-span-2 lg:col-span-6' : 'relative sm:col-span-2 lg:col-span-4'}>
                <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
                <Input
                  aria-label="Search patients"
                  className="pl-9"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search name, MRN, or phone..."
                />
              </div>

              {!isSummaryOnly && (
                <>
                  <div className="lg:col-span-2">
                    <Select
                      aria-label="Filter by gender"
                      value={filters.gender}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, gender: e.target.value, page: 1 }))
                      }
                    >
                      <option value="">All Genders</option>
                      {GENDER_OPTIONS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="lg:col-span-2">
                    <Select
                      aria-label="Filter by blood group"
                      value={filters.bloodGroup}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, bloodGroup: e.target.value, page: 1 }))
                      }
                    >
                      <option value="">All Blood Groups</option>
                      {BLOOD_GROUP_OPTIONS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </Select>
                  </div>
                </>
              )}

              <div className={isSummaryOnly ? 'lg:col-span-3' : 'lg:col-span-2'}>
                <Select
                  aria-label="Filter by record status"
                  value={filters.isActive}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, isActive: e.target.value, page: 1 }))
                  }
                >
                  <option value="">All Status</option>
                  <option value="true">Active</option>
                  <option value="false">Archived</option>
                </Select>
              </div>

              <div className={isSummaryOnly ? 'flex gap-2 sm:col-span-2 lg:col-span-3' : 'flex gap-2 sm:col-span-2 lg:col-span-2'}>
                <Button type="submit" variant="outline" className="flex-1">
                  Search
                </Button>
                {(filters.search || filters.gender || filters.bloodGroup || filters.isActive) && (
                  <Button type="button" variant="outline" onClick={handleResetFilters}>
                    Reset
                  </Button>
                )}
              </div>
            </form>

            {loading ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Loading patient directory...
              </div>
            ) : patients.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 py-12 text-center">
                <p className="text-sm font-medium text-slate-700">No patient records found</p>
                <p className="mt-1 text-xs text-slate-500">
                  {canRegister
                    ? 'Try clearing filters or register a new synthetic patient.'
                    : 'No patient records match your active role scope and filters.'}
                </p>
              </div>
            ) : (
              <>
                {/* Desktop Table */}
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th className="py-3 pr-4">MRN</th>
                        <th className="py-3 pr-4">Patient Name</th>
                        <th className="py-3 pr-4">Phone</th>
                        {!isSummaryOnly && <th className="py-3 pr-4">DOB / Gender</th>}
                        {!isSummaryOnly && <th className="py-3 pr-4">Blood</th>}
                        <th className="py-3 pr-4">Portal</th>
                        <th className="py-3 pr-4">Status</th>
                        {canViewDetail && <th className="py-3 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {patients.map((patient) => (
                        <tr key={patient.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-blue-700">
                            {patient.mrn}
                          </td>
                          <td className="py-3.5 pr-4">
                            <p className="font-medium text-slate-900">
                              {patient.firstName} {patient.lastName}
                            </p>
                            {patient.email && (
                              <p className="text-xs text-slate-500">{patient.email}</p>
                            )}
                          </td>
                          <td className="py-3.5 pr-4 text-slate-700">{patient.phone}</td>
                          {!isSummaryOnly && (
                            <td className="py-3.5 pr-4 text-slate-600">
                              <span>{formatDate(patient.dateOfBirth)}</span>
                              <span className="block text-xs capitalize text-slate-500">
                                {String(patient.gender || '').replace(/_/g, ' ')}
                              </span>
                            </td>
                          )}
                          {!isSummaryOnly && (
                            <td className="py-3.5 pr-4">
                              <Badge tone="slate">{patient.bloodGroup || 'Unknown'}</Badge>
                            </td>
                          )}
                          <td className="py-3.5 pr-4">
                            <Badge tone={patient.userId ? 'blue' : 'slate'}>
                              {patient.userId ? 'Linked' : 'Walk-in'}
                            </Badge>
                          </td>
                          <td className="py-3.5 pr-4">
                            <Badge tone={patient.isActive ? 'emerald' : 'rose'}>
                              {patient.isActive ? 'Active' : 'Archived'}
                            </Badge>
                          </td>
                          {canViewDetail && (
                            <td className="py-3.5 text-right">
                              <Link to={`/app/patients/${patient.id}`}>
                                <Button size="sm" variant="outline">
                                  <Eye className="h-3.5 w-3.5" />
                                  View
                                </Button>
                              </Link>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="space-y-3 lg:hidden">
                  {patients.map((patient) => (
                    <div
                      key={patient.id}
                      className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-xs font-semibold text-blue-700">
                            {patient.mrn}
                          </p>
                          <p className="font-semibold text-slate-900">
                            {patient.firstName} {patient.lastName}
                          </p>
                          <p className="text-xs text-slate-500">{patient.phone}</p>
                        </div>
                        <Badge tone={patient.isActive ? 'emerald' : 'rose'}>
                          {patient.isActive ? 'Active' : 'Archived'}
                        </Badge>
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                        <div className="flex gap-1.5">
                          <Badge tone={patient.userId ? 'blue' : 'slate'}>
                            {patient.userId ? 'Portal Linked' : 'Walk-in'}
                          </Badge>
                          {!isSummaryOnly && (
                            <Badge tone="slate">{patient.bloodGroup || 'Unknown'}</Badge>
                          )}
                        </div>
                        {canViewDetail && (
                          <Link to={`/app/patients/${patient.id}`}>
                            <Button size="sm" variant="outline" className="min-h-11">
                              View Profile
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Pagination */}
                <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm sm:flex-row">
                  <p className="text-slate-600">
                    Page <span className="font-medium">{meta.page}</span> of{' '}
                    <span className="font-medium">{meta.totalPages}</span> ({meta.total} total)
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={meta.page <= 1}
                      onClick={() => setFilters((prev) => ({ ...prev, page: prev.page - 1 }))}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={meta.page >= meta.totalPages}
                      onClick={() => setFilters((prev) => ({ ...prev, page: prev.page + 1 }))}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {canRegister && (
          <Modal
            open={registerOpen}
            onClose={() => setRegisterOpen(false)}
            title="Register New Patient"
            description="Creates a new patient profile with an auto-generated MRN and optional Patient Portal account."
          >
            <PatientForm
              key="register-patient"
              mode="create"
              onSubmit={handleRegisterSubmit}
              onCancel={() => setRegisterOpen(false)}
              submitting={submitting}
              serverError={modalError}
            />
          </Modal>
        )}
      </div>
    </AppShell>
  );
}
