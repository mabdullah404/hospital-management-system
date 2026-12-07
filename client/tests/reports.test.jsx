import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { AuditLogsPage } from '@/pages/reports/AuditLogsPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';

function jsonResponse(status, body) {
  return {
    ok: status < 400,
    status,
    json: async () => body,
  };
}

function renderRoutes(initialPath) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route element={<ProtectedRoute />}>
            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.SUPER_ADMIN,
                    ROLES.ACCOUNTANT,
                    ROLES.RECEPTIONIST,
                    ROLES.DOCTOR,
                  ]}
                />
              }
            >
              <Route path="/app/reports" element={<ReportsPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT]} />}>
              <Route path="/app/audit-logs" element={<AuditLogsPage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Sprint 12 (Stage 07 Frontend QA): Reports, Recharts & Audit Logs', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('A. renders Super Admin operational overview + high-level financial totals and Recharts containers', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'u1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
        });
      }
      if (path.includes('/settings')) {
        return jsonResponse(200, {
          success: true,
          data: { settings: { currencyCode: 'USD', minorUnitDigits: 2 } },
        });
      }
      if (path.includes('/reports/admin-overview')) {
        return jsonResponse(200, {
          success: true,
          data: {
            report: {
              date: '2026-12-07',
              currencyCode: 'USD',
              minorUnitDigits: 2,
              staff: { totalActive: 6, byRole: { doctor: 2, nurse: 2 } },
              patients: { totalActive: 10 },
              appointmentsToday: { total: 4 },
              beds: { totalActive: 7, occupied: 3, occupancyPercent: 43 },
            },
          },
        });
      }
      if (path.includes('/reports/financial')) {
        return jsonResponse(200, {
          success: true,
          data: {
            report: {
              currencyCode: 'USD',
              minorUnitDigits: 2,
              summary: {
                billedMinor: 25000,
                collectedMinor: 20000,
                netCollectedMinor: 20000,
                outstandingMinor: 5000,
                voidedMinor: 0,
                voidCount: 0,
                refundedMinor: 0,
                refundCount: 0,
              },
            },
          },
        });
      }
      if (path.includes('/reports/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: {
            report: {
              total: 4,
              byStatus: { Completed: 3, Cancelled: 1, No_Show: 0 },
              avgTurnaroundMinutes: 22.5,
              dailyTrend: [{ date: '2026-12-07', total: 4, completed: 3 }],
              byDepartment: [{ departmentId: 'd1', name: 'Cardiology', count: 4 }],
            },
          },
        });
      }
      if (path.includes('/departments')) {
        return jsonResponse(200, { success: true, data: { departments: [] } });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/reports');
    await waitFor(() => expect(screen.getByText(/43%/)).toBeTruthy());
    expect(screen.getByText('USD 250.00')).toBeTruthy();
    expect(screen.getByText('22.5 min')).toBeTruthy();
    expect(screen.getByText(/average appointment turnaround/i)).toBeTruthy();
    expect(screen.queryByText(/billed revenue by service category/i)).toBeNull();
  });

  it('B. renders Accountant financial breakdown, date validation, and Doctor scoped turnaround N/A', async () => {
    let currentUser = { id: 'u2', fullName: 'Accountant', role: ROLES.ACCOUNTANT };

    globalThis.fetch = vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: currentUser } });
      }
      if (path.includes('/settings')) {
        return jsonResponse(200, {
          success: true,
          data: { settings: { currencyCode: 'USD', minorUnitDigits: 2 } },
        });
      }
      if (path.includes('/reports/financial')) {
        return jsonResponse(200, {
          success: true,
          data: {
            report: {
              currencyCode: 'USD',
              minorUnitDigits: 2,
              summary: {
                billedMinor: 10000,
                collectedMinor: 10000,
                netCollectedMinor: 7000,
                outstandingMinor: 3000,
                voidedMinor: 2500,
                voidCount: 1,
                refundedMinor: 3000,
                refundCount: 1,
              },
              byCategory: [{ category: 'bed_charge', totalMinor: 10000 }],
              byPaymentMethod: [{ method: 'Cash', amountMinor: 10000 }],
            },
          },
        });
      }
      if (path.includes('/reports/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: {
            report: {
              scopedToDoctor: true,
              total: 0,
              byStatus: { Completed: 0, Cancelled: 0, No_Show: 0 },
              avgTurnaroundMinutes: null,
              dailyTrend: [],
              byDepartment: [],
            },
          },
        });
      }
      if (path.includes('/departments')) {
        return jsonResponse(200, { success: true, data: { departments: [] } });
      }
      return jsonResponse(404, { success: false });
    });

    const { unmount } = renderRoutes('/app/reports');
    await waitFor(() => expect(screen.getByText(/billed revenue by service category/i)).toBeTruthy());
    expect(screen.getByText('USD 70.00')).toBeTruthy();

    // Reversed date validation
    fireEvent.change(screen.getByLabelText(/from date/i), { target: { value: '2026-12-10' } });
    fireEvent.change(screen.getByLabelText(/to date/i), { target: { value: '2026-12-01' } });
    await waitFor(() =>
      expect(screen.getByText(/"from" date must be less than or equal to "to" date/i)).toBeTruthy()
    );
    unmount();

    // Doctor: scoped badge + N/A turnaround + empty chart message
    currentUser = { id: 'd1', fullName: 'Dr. Ayesha', role: ROLES.DOCTOR };
    renderRoutes('/app/reports');
    await waitFor(() => expect(screen.getByText(/scoped to your appointments only/i)).toBeTruthy());
    await waitFor(() => expect(screen.getByText('N/A')).toBeTruthy());
  });

  it('C. AuditLogsPage locks Accountant to billing domain, supports pagination, and enforces 6-role RBAC', async () => {
    let currentUser = { id: 'u2', fullName: 'Accountant', role: ROLES.ACCOUNTANT };

    globalThis.fetch = vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: currentUser } });
      }
      if (path.includes('/reports/audit-logs')) {
        return jsonResponse(200, {
          success: true,
          data: {
            logs: [
              {
                id: 'a1',
                actorRole: 'accountant',
                actor: { fullName: 'Accountant', role: 'accountant' },
                action: 'INVOICE_CREATED',
                domain: 'billing',
                outcome: 'SUCCESS',
                metadata: { invoiceNo: 'INV-2026-0001' },
                createdAt: '2026-12-07T10:00:00.000Z',
              },
            ],
            meta: { page: 1, totalPages: 2, total: 25 },
            enforcedDomain: 'billing',
          },
        });
      }
      return jsonResponse(404, { success: false });
    });

    const { unmount } = renderRoutes('/app/audit-logs');
    await waitFor(() => expect(screen.getByText('INVOICE_CREATED')).toBeTruthy());
    expect(screen.getByLabelText(/domain/i).disabled).toBe(true);
    expect(screen.getByRole('button', { name: /next/i }).disabled).toBe(false);
    unmount();

    // Nurse & Patient denied on /app/reports and /app/audit-logs; Doctor/Receptionist denied on /app/audit-logs
    for (const [role, path] of [
      [ROLES.NURSE, '/app/reports'],
      [ROLES.PATIENT, '/app/reports'],
      [ROLES.DOCTOR, '/app/audit-logs'],
      [ROLES.RECEPTIONIST, '/app/audit-logs'],
      [ROLES.NURSE, '/app/audit-logs'],
      [ROLES.PATIENT, '/app/audit-logs'],
    ]) {
      currentUser = { id: 'x', fullName: 'Test', role };
      const { unmount: u } = renderRoutes(path);
      await waitFor(() => expect(screen.getByText(/403 — access denied/i)).toBeTruthy());
      u();
    }
  });
});
