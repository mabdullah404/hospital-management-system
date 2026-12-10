import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, BedDouble, FlaskConical, Pill, Receipt, ShieldCheck, Sparkles, UserCheck, Users } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { authApi } from '@/services/authApi';
import { ROLE_META, ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguage } from '@/context/LanguageContext';

export function RoleDashboardShellPage() {
  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [probeStatus, setProbeStatus] = useState({ loading: true, message: '', error: '' });
  const roleMeta = ROLE_META[user?.role] || {
    label: user?.role,
    probePath: '/protected/dashboard',
    description: 'Authenticated MediCare HMS workspace.',
  };
  const roleLabelKeys = {
    super_admin: 'roleSuperAdmin',
    doctor: 'roleDoctor',
    receptionist: 'roleReceptionist',
    nurse: 'roleNurse',
    accountant: 'roleAccountant',
    patient: 'rolePatient',
  };
  const roleLabel = t(roleLabelKeys[user?.role]) || roleMeta.label;

  useEffect(() => {
    let active = true;

    async function verifyRoleRoute() {
      setProbeStatus({ loading: true, message: '', error: '' });
      try {
        const res = await authApi.probeProtectedRoute(roleMeta.probePath);
        if (active) {
          setProbeStatus({
            loading: false,
            message: res.message || 'Role authorization verified',
            error: '',
          });
        }
      } catch (err) {
        if (active) {
          setProbeStatus({ loading: false, message: '', error: err.message });
        }
      }
    }

    verifyRoleRoute();
    return () => {
      active = false;
    };
  }, [roleMeta.probePath]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              {roleLabel} {language === 'bn' ? 'ওয়ার্কস্পেস' : 'Workspace'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{roleMeta.description}</p>
          </div>
          <Badge tone="emerald">নিরাপদ সেশন যাচাইকৃত</Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'আজকের অ্যাপয়েন্টমেন্ট', value: '২৪', icon: BarChart3, tone: 'bg-emerald-50 text-emerald-700' },
            { label: 'নিবন্ধিত রোগী', value: '১,২৮৪', icon: Users, tone: 'bg-sky-50 text-sky-700' },
            { label: 'চিকিৎসাধীন', value: '৩২', icon: BedDouble, tone: 'bg-amber-50 text-amber-700' },
            { label: 'আজকের আয়', value: '৳ ৮৮,৫০০', icon: Receipt, tone: 'bg-violet-50 text-violet-700' },
          ].map((item) => (
            <Card key={item.label} className="border-emerald-100">
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">{item.label}</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{item.value}</p>
                </div>
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.tone}`}>
                  <item.icon className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-blue-600" />
                <CardTitle>Authenticated Session</CardTitle>
              </div>
              <CardDescription>Hydrated from GET /api/v1/auth/me via HttpOnly cookie.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between border-b border-slate-100 py-1.5">
                <span className="text-slate-500">Full Name</span>
                <span className="font-medium text-slate-900">{user?.fullName}</span>
              </div>
              <div className="flex justify-between border-b border-slate-100 py-1.5">
                <span className="text-slate-500">Email</span>
                <span className="font-mono text-xs text-slate-900">{user?.email}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">Assigned Role</span>
                <Badge tone="blue">{user?.role}</Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-blue-600" />
                <CardTitle>Server RBAC Route Check</CardTitle>
              </div>
              <CardDescription>
                Live check against <code className="font-mono text-xs">{roleMeta.probePath}</code>
              </CardDescription>
            </CardHeader>
            <CardContent>
              {probeStatus.loading && (
                <p className="text-sm text-slate-500">Verifying server role authorization...</p>
              )}
              {probeStatus.message && <Alert tone="emerald">{probeStatus.message}</Alert>}
              {probeStatus.error && <Alert tone="rose">{probeStatus.error}</Alert>}
            </CardContent>
          </Card>
        </div>

        {user?.role === ROLES.SUPER_ADMIN && (
          <Card className="border-blue-200 bg-blue-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  Module 1: User &amp; Staff Management
                </CardTitle>
                <CardDescription className="mt-1">
                  Create staff accounts, assign canonical roles, and activate or deactivate users.
                </CardDescription>
              </div>
              <Link to="/app/admin/users">
                <Button>Open Staff &amp; Role Directory</Button>
              </Link>
            </CardHeader>
          </Card>
        )}

        {user?.role === ROLES.SUPER_ADMIN && (
          <Card className="border-blue-200 bg-blue-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  Module 4: Doctor Management
                </CardTitle>
                <CardDescription className="mt-1">
                  Link doctor accounts to clinical departments, credentials, and weekly schedules.
                </CardDescription>
              </div>
              <Link to="/app/admin/doctors">
                <Button>Open Doctor Management</Button>
              </Link>
            </CardHeader>
          </Card>
        )}

        {user?.role === ROLES.SUPER_ADMIN && (
          <Card className="border-blue-200 bg-blue-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  Module 3: Department Management
                </CardTitle>
                <CardDescription className="mt-1">
                  Configure clinical departments, unique codes, and active or archived status.
                </CardDescription>
              </div>
              <Link to="/app/admin/departments">
                <Button>Open Department Directory</Button>
              </Link>
            </CardHeader>
          </Card>
        )}

        <Card className="border-blue-200 bg-blue-50/40">
          <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5 text-blue-600" />
                Module 2: Patient Management
              </CardTitle>
              <CardDescription className="mt-1">
                {user?.role === ROLES.PATIENT
                  ? 'View your MRN, medical background, and update emergency contact details.'
                  : 'Access role-scoped patient directory, MRN registration, and patient profiles.'}
              </CardDescription>
            </div>
            <Link to={user?.role === ROLES.PATIENT ? '/app/patient/record' : '/app/patients'}>
              <Button>
                {user?.role === ROLES.PATIENT ? 'Open My Health Record' : 'Open Patient Directory'}
              </Button>
            </Link>
          </CardHeader>
        </Card>

        {user?.role !== ROLES.ACCOUNTANT && (
          <Card className="border-blue-200 bg-blue-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  Module 5: Appointment Management
                </CardTitle>
                <CardDescription className="mt-1">
                  {user?.role === ROLES.PATIENT
                    ? 'Book consultations, view available slots, reschedule, or cancel visits.'
                    : user?.role === ROLES.SUPER_ADMIN
                      ? 'View read-only outpatient appointment volume and scheduling summary.'
                      : 'Manage outpatient booking, triage queues, and consultation status.'}
                </CardDescription>
              </div>
              <Link
                to={
                  user?.role === ROLES.PATIENT ? '/app/patient/appointments' : '/app/appointments'
                }
              >
                <Button>
                  {user?.role === ROLES.PATIENT ? 'Open My Appointments' : 'Open Appointments'}
                </Button>
              </Link>
            </CardHeader>
          </Card>
        )}

        {[ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT].includes(user?.role) && (
          <Card className="border-blue-200 bg-blue-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-blue-600" />
                  Module 6: Medical Records
                </CardTitle>
                <CardDescription className="mt-1">
                  {user?.role === ROLES.DOCTOR
                    ? 'Review consolidated EMRs, vitals, draft encounters, and clinical addendums.'
                    : user?.role === ROLES.NURSE
                      ? 'Capture triage vital signs and monitor active patient readiness.'
                      : 'View your recorded vital signs and finalized consultation summaries.'}
                </CardDescription>
              </div>
              <Link
                to={
                  user?.role === ROLES.DOCTOR
                    ? '/app/emr'
                    : user?.role === ROLES.NURSE
                      ? '/app/appointments'
                      : '/app/patient/record'
                }
              >
                <Button>
                  {user?.role === ROLES.DOCTOR
                    ? 'Open Clinical Workspace'
                    : user?.role === ROLES.NURSE
                      ? 'Open Triage & Vitals'
                      : 'View Clinical Summaries'}
                </Button>
              </Link>
            </CardHeader>
          </Card>
        )}

        {[ROLES.DOCTOR, ROLES.PATIENT].includes(user?.role) && (
          <Card className="border-emerald-200 bg-emerald-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Pill className="h-5 w-5 text-emerald-600" />
                  Module 7: Prescription Management
                </CardTitle>
                <CardDescription className="mt-1">
                  {user?.role === ROLES.DOCTOR
                    ? 'Create digital prescriptions, manage Draft orders, and finalize patient medications.'
                    : 'View your finalized digital prescriptions and medication instructions.'}
                </CardDescription>
              </div>
              <Link
                to={
                  user?.role === ROLES.DOCTOR
                    ? '/app/prescriptions'
                    : '/app/patient/record#prescriptions'
                }
              >
                <Button>
                  {user?.role === ROLES.DOCTOR ? 'Open Prescriptions' : 'View Prescriptions'}
                </Button>
              </Link>
            </CardHeader>
          </Card>
        )}

        {[ROLES.DOCTOR, ROLES.NURSE, ROLES.PATIENT].includes(user?.role) && (
          <Card className="border-indigo-200 bg-indigo-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FlaskConical className="h-5 w-5 text-indigo-600" />
                  Module 8: Laboratory Management
                </CardTitle>
                <CardDescription className="mt-1">
                  {user?.role === ROLES.DOCTOR
                    ? 'Order laboratory diagnostics, review structured results, and publish reports.'
                    : user?.role === ROLES.NURSE
                      ? 'Manage sample collection and laboratory processing status.'
                      : 'View your published laboratory reports and download diagnostic attachments.'}
                </CardDescription>
              </div>
              <Link
                to={
                  user?.role === ROLES.PATIENT ? '/app/patient/record#labs' : '/app/labs'
                }
              >
                <Button>
                  {user?.role === ROLES.DOCTOR
                    ? 'Open Lab Orders'
                    : user?.role === ROLES.NURSE
                      ? 'Open Lab Sample Queue'
                      : 'View Lab Reports'}
                </Button>
              </Link>
            </CardHeader>
          </Card>
        )}

        {[ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT, ROLES.DOCTOR, ROLES.NURSE].includes(user?.role) && (
          <Card className="border-amber-200 bg-amber-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Pill className="h-5 w-5 text-amber-600" />
                  Module 9: Pharmacy Management
                </CardTitle>
                <CardDescription className="mt-1">
                  {user?.role === ROLES.SUPER_ADMIN
                    ? 'Manage medication catalog, reorder thresholds, minor-unit pricing, and stock.'
                    : user?.role === ROLES.ACCOUNTANT
                      ? 'Review medication inventory and update integer minor-unit pricing.'
                      : 'View medication stock and dispense finalized prescriptions atomically.'}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/app/pharmacy/catalog">
                  <Button variant={[ROLES.DOCTOR, ROLES.NURSE].includes(user?.role) ? 'secondary' : 'default'}>
                    {user?.role === ROLES.ACCOUNTANT ? 'Open Pharmacy Pricing' : 'Open Pharmacy Catalog'}
                  </Button>
                </Link>
                {[ROLES.DOCTOR, ROLES.NURSE].includes(user?.role) && (
                  <Link to="/app/pharmacy/dispense">
                    <Button>Open Dispense Queue</Button>
                  </Link>
                )}
              </div>
            </CardHeader>
          </Card>
        )}

        {[ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT, ROLES.RECEPTIONIST, ROLES.PATIENT].includes(user?.role) && (
          <Card className="border-sky-200 bg-sky-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Receipt className="h-5 w-5 text-sky-600" />
                  Module 10: Billing, Payments &amp; Settings
                </CardTitle>
                <CardDescription className="mt-1">
                  {user?.role === ROLES.SUPER_ADMIN
                    ? 'Configure global hospital currency, minor-unit precision, and operational rules.'
                    : user?.role === ROLES.ACCOUNTANT
                      ? 'Manage Draft/issued invoices, discounts, simulated payments, refunds, and billing rules.'
                      : user?.role === ROLES.RECEPTIONIST
                        ? 'Create front-desk invoices and record simulated patient payments.'
                        : 'View your hospital invoices and payment transaction receipts.'}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                {[ROLES.ACCOUNTANT, ROLES.RECEPTIONIST, ROLES.PATIENT].includes(user?.role) && (
                  <Link to="/app/billing">
                    <Button>
                      {user?.role === ROLES.PATIENT ? 'Open My Billing' : 'Open Billing & Invoices'}
                    </Button>
                  </Link>
                )}
                {[ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT].includes(user?.role) && (
                  <Link to="/app/settings">
                    <Button variant={user?.role === ROLES.ACCOUNTANT ? 'secondary' : 'default'}>
                      Hospital Settings
                    </Button>
                  </Link>
                )}
              </div>
            </CardHeader>
          </Card>
        )}

        <Card className="border-teal-200 bg-teal-50/40">
          <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BedDouble className="h-5 w-5 text-teal-600" />
                Module 11: Bed &amp; Admission Management
              </CardTitle>
              <CardDescription className="mt-1">
                {user?.role === ROLES.SUPER_ADMIN
                  ? 'Configure hospital wards, daily bed-charge links, and live bed availability.'
                  : user?.role === ROLES.ACCOUNTANT
                    ? 'Review non-PHI inpatient stays and clear discharge billing.'
                    : user?.role === ROLES.PATIENT
                      ? 'View your inpatient admission history and discharge summaries.'
                      : 'Manage inpatient admissions, atomic bed assignments, transfers, and discharges.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {user?.role !== ROLES.SUPER_ADMIN && (
                <Link to="/app/admissions">
                  <Button>
                    {user?.role === ROLES.PATIENT ? 'View My Admissions' : 'Open Admissions'}
                  </Button>
                </Link>
              )}
              {user?.role !== ROLES.PATIENT && (
                <Link to="/app/wards">
                  <Button variant={user?.role === ROLES.SUPER_ADMIN ? 'default' : 'secondary'}>
                    {user?.role === ROLES.SUPER_ADMIN ? 'Manage Wards & Beds' : 'Live Bed Board'}
                  </Button>
                </Link>
              )}
            </div>
          </CardHeader>
        </Card>

        {[ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT, ROLES.RECEPTIONIST, ROLES.DOCTOR].includes(
          user?.role
        ) && (
          <Card className="border-violet-200 bg-violet-50/40">
            <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-violet-600" />
                  Module 12: Reports &amp; Analytics
                </CardTitle>
                <CardDescription className="mt-1">
                  {user?.role === ROLES.SUPER_ADMIN
                    ? 'View facility operational KPIs, high-level financial totals, and all-domain audit logs.'
                    : user?.role === ROLES.ACCOUNTANT
                      ? 'Analyze minor-unit revenue breakdowns, payment methods, and billing audit logs.'
                      : user?.role === ROLES.RECEPTIONIST
                        ? 'Track appointment utilization, department trends, and turnaround metrics.'
                        : 'Review your own appointment utilization and turnaround statistics.'}
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/app/reports">
                  <Button>Open Reports &amp; Analytics</Button>
                </Link>
                {[ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT].includes(user?.role) && (
                  <Link to="/app/audit-logs">
                    <Button variant="secondary">Open Audit Logs</Button>
                  </Link>
                )}
              </div>
            </CardHeader>
          </Card>
        )}

        <Card className="border-indigo-200 bg-indigo-50/40">
          <CardHeader className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-indigo-600" />
                Module 13: Google Gemini AI Suite
              </CardTitle>
              <CardDescription className="mt-1">
                {user?.role === ROLES.SUPER_ADMIN
                  ? 'Run aggregated, non-identifiable AI Hospital Analytics alongside Recharts dashboards.'
                  : user?.role === ROLES.ACCOUNTANT
                    ? 'Generate finance-only AI Hospital Analytics from anonymized billing aggregates.'
                    : user?.role === ROLES.DOCTOR
                      ? 'Use doctor-reviewed AI summarizers in Labs, EMR, and Prescriptions.'
                      : user?.role === ROLES.RECEPTIONIST
                        ? 'Use the non-diagnostic AI Appointment Assistant during front-desk booking.'
                        : user?.role === ROLES.PATIENT
                          ? 'Get plain-language medication guides and non-diagnostic appointment intake help.'
                          : 'Core clinical AI summarizers are restricted to licensed doctors; all other HMS workflows remain active.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {[ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT].includes(user?.role) && (
                <Link to="/app/reports">
                  <Button>Open AI Analytics</Button>
                </Link>
              )}
              {user?.role === ROLES.DOCTOR && (
                <>
                  <Link to="/app/labs">
                    <Button>Labs AI Summary</Button>
                  </Link>
                  <Link to="/app/emr">
                    <Button variant="secondary">EMR Notes AI</Button>
                  </Link>
                </>
              )}
              {user?.role === ROLES.RECEPTIONIST && (
                <Link to="/app/appointments">
                  <Button>AI Intake Booking</Button>
                </Link>
              )}
              {user?.role === ROLES.PATIENT && (
                <>
                  <Link to="/app/patient/record#prescriptions">
                    <Button>Medication AI Guide</Button>
                  </Link>
                  <Link to="/app/patient/appointments">
                    <Button variant="secondary">AI Booking Help</Button>
                  </Link>
                </>
              )}
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming Modules in Development Order</CardTitle>
            <CardDescription>
              Core HMS modules (Modules 1–12) and the assistive Google Gemini AI Suite are now integrated with role-based access control.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </AppShell>
  );
}
