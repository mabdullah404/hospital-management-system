import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { AdmissionsPage } from '@/pages/admissions/AdmissionsPage';
import { WardsAndBedsPage } from '@/pages/admissions/WardsAndBedsPage';
import { InvoiceFormModal } from '@/components/billing/InvoiceFormModal';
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
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                    ROLES.RECEPTIONIST,
                    ROLES.ACCOUNTANT,
                  ]}
                />
              }
            >
              <Route path="/app/wards" element={<WardsAndBedsPage />} />
            </Route>
            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                    ROLES.RECEPTIONIST,
                    ROLES.ACCOUNTANT,
                    ROLES.PATIENT,
                  ]}
                />
              }
            >
              <Route path="/app/admissions" element={<AdmissionsPage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Sprint 11 (Module 11 Frontend QA): Bed & Admission Management', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('A. WardsAndBedsPage allows super_admin to create Ward/Bed and Nurse to mark Cleaning bed Available', async () => {
    let currentUser = { id: 'u-adm', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN };
    const wards = [
      {
        id: 'w1',
        code: 'WARD-GEN-1',
        name: 'General Ward A',
        wardType: 'General',
        floor: '2nd Floor',
        dailyRateService: {
          id: 'svc-bed-1',
          code: 'BED-GEN-DAY',
          unitPrice: { amountMinor: 10000, currencyCode: 'USD' },
        },
        beds: [
          { id: 'b1', wardId: 'w1', bedNumber: 'GEN-101', status: 'Cleaning', isActive: true },
          { id: 'b2', wardId: 'w1', bedNumber: 'GEN-102', status: 'Occupied', isActive: true },
        ],
      },
    ];

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: currentUser } });
      }
      if (path.includes('/wards/beds/b1/status') && method === 'PATCH') {
        wards[0].beds[0] = { ...wards[0].beds[0], status: 'Available' };
        return jsonResponse(200, { success: true, data: { bed: wards[0].beds[0] } });
      }
      if (path.includes('/wards/beds') && method === 'GET') {
        return jsonResponse(200, { success: true, data: { wards } });
      }
      if (path.includes('/services')) {
        return jsonResponse(200, {
          success: true,
          data: {
            services: [
              {
                id: 'svc-bed-1',
                code: 'BED-GEN-DAY',
                name: 'General Ward Daily Bed Charge',
                unitPrice: { amountMinor: 10000, currencyCode: 'USD' },
              },
            ],
          },
        });
      }
      if (path.endsWith('/wards/w1/beds') && method === 'POST') {
        const body = JSON.parse(init.body);
        const created = { id: 'b3', wardId: 'w1', bedNumber: body.bedNumber, status: 'Available' };
        wards[0].beds.push(created);
        return jsonResponse(201, { success: true, data: { bed: created } });
      }
      return jsonResponse(404, { success: false, message: 'Not found' });
    });

    const { unmount } = renderRoutes('/app/wards');
    await waitFor(() => expect(screen.getByText('General Ward A')).toBeTruthy());
    expect(screen.getByRole('button', { name: /add ward/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /add bed/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/bed number/i), { target: { value: 'GEN-103' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /^add bed$/i }));
    await waitFor(() => expect(screen.getByText('GEN-103')).toBeTruthy());
    unmount();

    // Nurse marks Cleaning bed Available (no Add Ward/Add Bed buttons)
    currentUser = { id: 'u-nur', fullName: 'Nurse Sarah', role: ROLES.NURSE };
    renderRoutes('/app/wards');
    await waitFor(() => expect(screen.getByText('GEN-101')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /add ward/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /mark available/i }));
    await waitFor(() => expect(screen.getByText(/marked available/i)).toBeTruthy());
  });

  it('B. AdmissionsPage hides clinical PHI from Accountant and enforces 6-role RBAC', async () => {
    let currentUser = { id: 'u-acc', fullName: 'Accountant', role: ROLES.ACCOUNTANT };
    const admissions = [
      {
        id: 'adm1',
        admissionNo: 'ADM-2026-0001',
        patient: { id: 'p1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
        admittingDoctor: { id: 'd1', fullName: 'Dr. Ayesha Rahman' },
        requestedWardType: 'General',
        admittingDiagnosis: null,
        dischargeSummary: null,
        status: 'Billing_Clearance_Pending',
        nursingClearedAt: '2026-12-07T10:00:00Z',
        billingClearedAt: null,
      },
    ];

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: currentUser } });
      }
      if (path.includes('/admissions/adm1/billing-clear') && method === 'PATCH') {
        admissions[0] = { ...admissions[0], billingClearedAt: '2026-12-07T10:05:00Z' };
        return jsonResponse(200, { success: true, data: { admission: admissions[0] } });
      }
      if (path.includes('/admissions') && method === 'GET') {
        return jsonResponse(200, { success: true, data: { admissions } });
      }
      return jsonResponse(404, { success: false, message: 'Not found' });
    });

    const { unmount } = renderRoutes('/app/admissions');
    await waitFor(() => expect(screen.getByText('ADM-2026-0001')).toBeTruthy());
    expect(screen.queryByText(/admitting diagnosis:/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /billing clear/i }));
    await waitFor(() => expect(screen.getByText(/billing clearance granted/i)).toBeTruthy());
    unmount();

    // super_admin denied on /app/admissions; patient denied on /app/wards
    currentUser = { id: 'u-adm', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN };
    const { unmount: u2 } = renderRoutes('/app/admissions');
    await waitFor(() => expect(screen.getByText(/প্রবেশের অনুমতি নেই/i)).toBeTruthy());
    u2();

    currentUser = { id: 'u-pat', fullName: 'Patient', role: ROLES.PATIENT };
    renderRoutes('/app/wards');
    await waitFor(() => expect(screen.getByText(/প্রবেশের অনুমতি নেই/i)).toBeTruthy());
  });

  it('C. InvoiceFormModal calculates bed stay days from linked Admission dailyRateServiceId', async () => {
    const patients = [{ id: 'p1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' }];
    const services = [
      {
        id: 'svc-bed',
        code: 'BED-GEN-DAY',
        name: 'General Ward Daily Bed Charge',
        unitPrice: { amountMinor: 10000, currencyCode: 'USD' },
        taxRatePercent: 0,
        isActive: true,
      },
    ];
    const admissions = [
      {
        id: 'adm1',
        admissionNo: 'ADM-2026-0001',
        patient: { id: 'p1' },
        status: 'Under_Care',
        requestedWardType: 'General',
        admittedAt: new Date(Date.now() - 2.5 * 86400000).toISOString(),
        currentWard: { id: 'w1', name: 'General Ward A', dailyRateServiceId: 'svc-bed' },
      },
    ];

    render(
      <InvoiceFormModal
        open
        onClose={() => {}}
        patients={patients}
        services={services}
        admissions={admissions}
        isAccountant
      />
    );

    fireEvent.change(screen.getByLabelText(/linked inpatient admission/i), {
      target: { value: 'adm1' },
    });
    fireEvent.click(screen.getByRole('button', { name: /calculate bed stay/i }));
    expect(screen.getByLabelText(/^qty$/i).value).toBe('3');
  });

  it('D. WardsAndBedsPage shows field-specific validation in modal and creates Ward with active bed_charge service', async () => {
    const wards = [];
    const bedServices = [
      {
        id: 'svc-icu-1',
        code: 'BED-ICU-DAY',
        name: 'ICU Daily Bed Charge',
        unitPrice: { amountMinor: 50000, currencyCode: 'USD' },
      },
    ];

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'u-admin', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
        });
      }
      if (path.includes('/wards/beds') && method === 'GET') {
        return jsonResponse(200, { success: true, data: { wards } });
      }
      if (path.includes('/services')) {
        return jsonResponse(200, { success: true, data: { services: bedServices } });
      }
      if (path.endsWith('/wards') && method === 'POST') {
        const body = JSON.parse(init.body);
        const created = {
          id: 'w-new-1',
          code: body.code,
          name: body.name,
          wardType: body.wardType,
          floor: body.floor,
          dailyRateService: bedServices[0],
          beds: [],
        };
        wards.push(created);
        return jsonResponse(201, { success: true, data: { ward: created } });
      }
      return jsonResponse(404, { success: false, message: 'Not found' });
    });

    renderRoutes('/app/wards');
    await waitFor(() => expect(screen.getByText('No wards configured.')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /add ward/i }));
    const dialog = await screen.findByRole('dialog');

    // Fill code & select service, leave Ward Name whitespace-only -> specific Ward Name error inside modal
    fireEvent.change(within(dialog).getByLabelText(/ward code/i), { target: { value: 'WARD-GEN-2' } });
    fireEvent.change(within(dialog).getByLabelText(/daily rate service/i), { target: { value: 'svc-icu-1' } });
    fireEvent.change(within(dialog).getByLabelText(/ward name/i), { target: { value: '   ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /create ward/i }));
    expect(await within(dialog).findByText('Ward name must be at least 2 characters.')).toBeTruthy();

    // Fill valid Ward Name & submit -> Ward created and shown in list
    fireEvent.change(within(dialog).getByLabelText(/ward name/i), { target: { value: 'General WARD B' } });
    fireEvent.change(within(dialog).getByLabelText(/ward type/i), { target: { value: 'ICU' } });
    fireEvent.change(within(dialog).getByLabelText(/floor/i), { target: { value: '1st Floor' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /create ward/i }));

    await waitFor(() => expect(screen.getByText('General WARD B')).toBeTruthy());
    expect(screen.getByText('(WARD-GEN-2)')).toBeTruthy();
  });
});
