import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '@/context/AuthContext';
import { aiApi } from '@/services/aiApi';
import { departmentApi } from '@/services/departmentApi';
import { reportsApi } from '@/services/reportsApi';
import { settingsApi } from '@/services/settingsApi';
import { formatMinorMoney } from '@/utils/money';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { AiAssistPanel } from '@/components/ai/AiAssistPanel';
import { AnalyticsChartCard } from '@/components/reports/AnalyticsChartCard';
import { Alert, Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';

const CHART_COLORS = ['#2563eb', '#059669', '#d97706', '#e11d48', '#4f46e5', '#0d9488'];

export function ReportsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const isAccountant = user?.role === ROLES.ACCOUNTANT;
  const isReceptionist = user?.role === ROLES.RECEPTIONIST;
  const isDoctor = user?.role === ROLES.DOCTOR;

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [aiFocus, setAiFocus] = useState('combined');
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState([]);

  const [settings, setSettings] = useState({ currencyCode: 'USD', minorUnitDigits: 2 });
  const [overview, setOverview] = useState(null);
  const [financial, setFinancial] = useState(null);
  const [appointments, setAppointments] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = useCallback(async () => {
    if (fromDate && toDate && fromDate > toDate) {
      setError('"From" date must be less than or equal to "To" date.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const dateParams = {
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
      };

      const setRes = await settingsApi.getSettings();
      if (setRes.data?.settings) {
        setSettings(setRes.data.settings);
      }

      if (isSuperAdmin) {
        const [ovRes, finRes, apptRes, deptRes] = await Promise.all([
          reportsApi.getAdminOverview(),
          reportsApi.getFinancialReport(dateParams),
          reportsApi.getAppointmentReport({
            ...dateParams,
            ...(departmentId ? { departmentId } : {}),
          }),
          departmentApi.getDepartments({ limit: 100 }).catch(() => ({ data: { departments: [] } })),
        ]);
        setOverview(ovRes.data?.report || null);
        setFinancial(finRes.data?.report || null);
        setAppointments(apptRes.data?.report || null);
        setDepartments(deptRes.data?.departments || []);
      } else if (isAccountant) {
        const finRes = await reportsApi.getFinancialReport(dateParams);
        setFinancial(finRes.data?.report || null);
      } else if (isReceptionist || isDoctor) {
        const [apptRes, deptRes] = await Promise.all([
          reportsApi.getAppointmentReport({
            ...dateParams,
            ...(departmentId ? { departmentId } : {}),
          }),
          departmentApi.getDepartments({ limit: 100 }).catch(() => ({ data: { departments: [] } })),
        ]);
        setAppointments(apptRes.data?.report || null);
        setDepartments(deptRes.data?.departments || []);
      }
    } catch (err) {
      setError(err.details?.[0]?.message || err.message || 'Unable to load reports.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, departmentId, isSuperAdmin, isAccountant, isReceptionist, isDoctor]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const currencyCode = financial?.currencyCode || overview?.currencyCode || settings.currencyCode;
  const minorDigits =
    financial?.minorUnitDigits ?? overview?.minorUnitDigits ?? settings.minorUnitDigits ?? 2;

  const staffChartData = overview
    ? Object.entries(overview.staff?.byRole || {}).map(([role, count]) => ({
        name: role.replace('_', ' '),
        count,
      }))
    : [];

  const apptStatusData = appointments
    ? Object.entries(appointments.byStatus || {})
        .filter(([, count]) => count > 0)
        .map(([status, count]) => ({
          name: status.replaceAll('_', ' '),
          count,
        }))
    : [];

  const categoryChartData = (financial?.byCategory || []).map((c) => ({
    name: c.category.replace('_', ' '),
    total: c.totalMinor / 10 ** minorDigits,
    totalMinor: c.totalMinor,
  }));

  const paymentMethodData = (financial?.byPaymentMethod || []).map((m) => ({
    name: m.method.replace('_', ' '),
    value: m.amountMinor / 10 ** minorDigits,
    amountMinor: m.amountMinor,
  }));

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">
              Reports &amp; Analytics
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Non-PHI operational, financial, and appointment analytics powered by Recharts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isDoctor && <Badge tone="blue">Scoped to Your Appointments Only</Badge>}
            {(isSuperAdmin || isAccountant) && (
              <Link to="/app/audit-logs">
                <Button variant="secondary">Open Audit Logs</Button>
              </Link>
            )}
          </div>
        </div>

        <Card>
          <CardContent className="pt-5">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Label htmlFor="rep-from">From Date</Label>
                <Input
                  id="rep-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="rep-to">To Date</Label>
                <Input
                  id="rep-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
              {(isSuperAdmin || isReceptionist || isDoctor) && (
                <div>
                  <Label htmlFor="rep-dept">Department</Label>
                  <select
                    id="rep-dept"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="mt-1 block w-48 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                  setDepartmentId('');
                }}
              >
                Reset Filters
              </Button>
            </div>
          </CardContent>
        </Card>

        {error && <Alert tone="rose">{error}</Alert>}

        {loading ? (
          <p className="text-sm text-slate-500">Loading analytics...</p>
        ) : (
          <div className="space-y-6">
            {isSuperAdmin && overview && (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm text-slate-500">Active Staff</CardTitle>
                  </CardHeader>
                  <CardContent className="text-2xl font-bold text-slate-900">
                    {overview.staff?.totalActive ?? 0}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm text-slate-500">Active Patients</CardTitle>
                  </CardHeader>
                  <CardContent className="text-2xl font-bold text-slate-900">
                    {overview.patients?.totalActive ?? 0}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm text-slate-500">
                      Today&apos;s Appointments ({overview.date})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-2xl font-bold text-slate-900">
                    {overview.appointmentsToday?.total ?? 0}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm text-slate-500">Bed Occupancy</CardTitle>
                  </CardHeader>
                  <CardContent className="text-2xl font-bold text-slate-900">
                    {overview.beds?.occupancyPercent ?? 0}%{' '}
                    <span className="text-xs font-normal text-slate-500">
                      ({overview.beds?.occupied ?? 0}/{overview.beds?.totalActive ?? 0})
                    </span>
                  </CardContent>
                </Card>
              </div>
            )}

            {(isSuperAdmin || isAccountant) && financial && (
              <>
                <AiAssistPanel
                  title="AI Hospital Analytics"
                  description="Generate executive insights strictly from aggregated, non-identifiable facility totals."
                  buttonLabel="Analyze Facility Metrics"
                  onInvoke={() => {
                    const today = new Date().toISOString().slice(0, 10);
                    return aiApi.analyzeHospitalMetrics({
                      from: fromDate || '2026-01-01',
                      to: toDate || today,
                      focus: isAccountant ? 'finance' : aiFocus,
                    });
                  }}
                >
                  {isSuperAdmin && (
                    <div className="max-w-xs">
                      <Label htmlFor="ai-analytics-focus">Analytics Focus</Label>
                      <select
                        id="ai-analytics-focus"
                        value={aiFocus}
                        onChange={(e) => setAiFocus(e.target.value)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                      >
                        <option value="combined">Combined (Operations + Finance)</option>
                        <option value="operations">Operations Only</option>
                        <option value="finance">Finance Only</option>
                      </select>
                    </div>
                  )}
                </AiAssistPanel>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-1.5 text-sm text-slate-500">
                        <BarChart3 className="h-4 w-4 text-blue-600" />
                        Billed Total
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="font-mono text-xl font-bold text-slate-900">
                      {formatMinorMoney(financial.summary.billedMinor, currencyCode, minorDigits)}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-slate-500">Collected</CardTitle>
                    </CardHeader>
                    <CardContent className="font-mono text-xl font-bold text-emerald-700">
                      {formatMinorMoney(financial.summary.collectedMinor, currencyCode, minorDigits)}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-slate-500">Net Collected</CardTitle>
                    </CardHeader>
                    <CardContent className="font-mono text-xl font-bold text-slate-900">
                      {formatMinorMoney(financial.summary.netCollectedMinor, currencyCode, minorDigits)}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-slate-500">Outstanding</CardTitle>
                    </CardHeader>
                    <CardContent className="font-mono text-xl font-bold text-amber-700">
                      {formatMinorMoney(financial.summary.outstandingMinor, currencyCode, minorDigits)}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-slate-500">Voids &amp; Refunds</CardTitle>
                    </CardHeader>
                    <CardContent className="font-mono text-sm font-semibold text-rose-700">
                      <div>
                        Void: {formatMinorMoney(financial.summary.voidedMinor, currencyCode, minorDigits)} (
                        {financial.summary.voidCount})
                      </div>
                      <div>
                        Refund: {formatMinorMoney(financial.summary.refundedMinor, currencyCode, minorDigits)} (
                        {financial.summary.refundCount})
                      </div>
                    </CardContent>
                  </Card>
                </div>

                {isAccountant && (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <AnalyticsChartCard
                      title="Billed Revenue by Service Category"
                      description="Excludes Draft and Void invoices"
                      isEmpty={categoryChartData.length === 0}
                    >
                      <BarChart data={categoryChartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="total" fill="#2563eb" name={`Total (${currencyCode})`} />
                      </BarChart>
                    </AnalyticsChartCard>

                    <AnalyticsChartCard
                      title="Collected Payments by Method"
                      description="Actual PaymentTransaction collections"
                      isEmpty={paymentMethodData.length === 0}
                    >
                      <PieChart>
                        <Pie
                          data={paymentMethodData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          label
                        >
                          {paymentMethodData.map((_, idx) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </AnalyticsChartCard>
                  </div>
                )}
              </>
            )}

            {isSuperAdmin && overview && (
              <div className="grid gap-6 lg:grid-cols-2">
                <AnalyticsChartCard
                  title="Active Staff by Role"
                  isEmpty={staffChartData.every((d) => d.count === 0)}
                >
                  <BarChart data={staffChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#059669" name="Active Staff" />
                  </BarChart>
                </AnalyticsChartCard>

                <AnalyticsChartCard
                  title="Appointment Status Distribution"
                  isEmpty={apptStatusData.length === 0}
                >
                  <PieChart>
                    <Pie
                      data={apptStatusData}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      label
                    >
                      {apptStatusData.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </AnalyticsChartCard>
              </div>
            )}

            {(isSuperAdmin || isReceptionist || isDoctor) && appointments && (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-slate-500">Total Appointments</CardTitle>
                    </CardHeader>
                    <CardContent className="text-2xl font-bold text-slate-900">
                      {appointments.total}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-slate-500">Completed</CardTitle>
                    </CardHeader>
                    <CardContent className="text-2xl font-bold text-emerald-700">
                      {appointments.byStatus?.Completed ?? 0}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-slate-500">Cancelled / No Show</CardTitle>
                    </CardHeader>
                    <CardContent className="text-2xl font-bold text-rose-700">
                      {(appointments.byStatus?.Cancelled ?? 0) +
                        (appointments.byStatus?.No_Show ?? 0)}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm text-slate-500">
                        Average Appointment Turnaround
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="text-2xl font-bold text-blue-700">
                      {appointments.avgTurnaroundMinutes !== null &&
                      appointments.avgTurnaroundMinutes !== undefined
                        ? `${appointments.avgTurnaroundMinutes} min`
                        : 'N/A'}
                    </CardContent>
                  </Card>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <AnalyticsChartCard
                    title="Daily Appointment Trend (Asia/Dhaka)"
                    isEmpty={(appointments.dailyTrend || []).length === 0}
                  >
                    <LineChart data={appointments.dailyTrend || []}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="total" stroke="#2563eb" name="Total" />
                      <Line type="monotone" dataKey="completed" stroke="#059669" name="Completed" />
                    </LineChart>
                  </AnalyticsChartCard>

                  <AnalyticsChartCard
                    title="Appointments by Department"
                    isEmpty={(appointments.byDepartment || []).length === 0}
                  >
                    <BarChart data={appointments.byDepartment || []}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#4f46e5" name="Appointments" />
                    </BarChart>
                  </AnalyticsChartCard>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
