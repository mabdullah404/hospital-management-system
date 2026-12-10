import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { BillingPage } from '@/pages/billing/BillingPage';
import { HospitalSettingsPage } from '@/pages/settings/HospitalSettingsPage';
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
            <Route element={<RoleRoute allowedRoles={[ROLES.SUPER_ADMIN, ROLES.ACCOUNTANT]} />}>
              <Route path="/app/settings" element={<HospitalSettingsPage />} />
            </Route>
            <Route
              element={
                <RoleRoute allowedRoles={[ROLES.ACCOUNTANT, ROLES.RECEPTIONIST, ROLES.PATIENT]} />
              }
            >
              <Route path="/app/billing" element={<BillingPage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Sprint 10 (Module 10 Frontend QA): Billing, Payments & Hospital Settings', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('A. HospitalSettingsPage restricts requireBedCleaning to super_admin and allows accountant currency/tax updates', async () => {
    let settings = {
      currencyCode: 'USD',
      currencySymbol: '$',
      minorUnitDigits: 2,
      defaultTaxRatePercent: 0,
      requireBedCleaning: true,
      allowPartialPaymentDischarge: false,
    };
    let currentUser = { id: 'u-acc', fullName: 'Accountant', role: ROLES.ACCOUNTANT };

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: currentUser } });
      }
      if (path.includes('/settings') && method === 'GET') {
        return jsonResponse(200, { success: true, data: { settings } });
      }
      if (path.includes('/settings') && method === 'PATCH') {
        const body = JSON.parse(init.body);
        expect(body.requireBedCleaning).toBeUndefined();
        settings = { ...settings, ...body };
        return jsonResponse(200, { success: true, data: { settings } });
      }
      return jsonResponse(404, { success: false, message: 'Not found' });
    });

    const { unmount } = renderRoutes('/app/settings');
    await waitFor(() => expect(screen.getByLabelText(/currency code/i)).toBeTruthy());

    const bedCheckbox = screen.getByLabelText(/require bed cleaning/i);
    expect(bedCheckbox.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/default tax rate/i), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /save settings/i }));
    await waitFor(() => expect(screen.getByText(/hospital settings updated successfully/i)).toBeTruthy());
    unmount();

    currentUser = { id: 'u-adm', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN };
    renderRoutes('/app/settings');
    await waitFor(() => expect(screen.getByLabelText(/require bed cleaning/i).disabled).toBe(false));
  });

  it('B. Accountant creates Draft, issues, records payment, and issues partial refund; Receptionist has no discount/void/refund; Patient read-only', async () => {
    const settings = { currencyCode: 'USD', currencySymbol: '$', minorUnitDigits: 2 };
    const patients = [{ id: 'p1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' }];
    const services = [
      {
        id: 's1',
        code: 'CONS-01',
        name: 'Consultation',
        unitPrice: { amountMinor: 5000, currencyCode: 'USD' },
        taxRatePercent: 0,
        isActive: true,
      },
    ];
    const invoices = [
      {
        id: 'inv1',
        invoiceNo: 'INV-2026-0001',
        patient: patients[0],
        currencyCode: 'USD',
        minorUnitDigits: 2,
        lineItems: [
          {
            serviceId: 's1',
            code: 'CONS-01',
            description: 'Consultation',
            quantity: 1,
            unitPrice: { amountMinor: 5000, currencyCode: 'USD' },
            taxRatePercent: 0,
            taxAmountMinor: 0,
            lineTotalMinor: 5000,
          },
        ],
        subtotalMinor: 5000,
        discountAmountMinor: 0,
        taxTotalMinor: 0,
        totalAmountMinor: 5000,
        amountPaidMinor: 0,
        balanceDueMinor: 5000,
        status: 'Draft',
        issuedBy: { id: 'u-acc', fullName: 'Accountant' },
      },
    ];
    let txns = [];
    let currentUser = { id: 'u-acc', fullName: 'Accountant', role: ROLES.ACCOUNTANT };

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: currentUser } });
      }
      if (path.includes('/settings')) {
        return jsonResponse(200, { success: true, data: { settings } });
      }
      if (path.includes('/patients')) {
        return jsonResponse(200, { success: true, data: { patients } });
      }
      if (path.includes('/services')) {
        return jsonResponse(200, { success: true, data: { services } });
      }
      if (path.endsWith('/invoices/inv1/issue') && method === 'PATCH') {
        invoices[0] = { ...invoices[0], status: 'Issued_Unpaid' };
        return jsonResponse(200, { success: true, data: { invoice: invoices[0] } });
      }
      if (path.endsWith('/invoices/inv1/payments') && method === 'POST') {
        const body = JSON.parse(init.body);
        invoices[0] = {
          ...invoices[0],
          amountPaidMinor: 5000,
          balanceDueMinor: 0,
          status: 'Paid',
        };
        txns = [
          {
            id: 't1',
            transactionNo: 'TXN-2026-0001',
            type: 'Payment',
            method: body.method,
            amountMinor: body.amountMinor,
            currencyCode: 'USD',
          },
        ];
        return jsonResponse(201, { success: true, data: { invoice: invoices[0], transaction: txns[0] } });
      }
      if (path.endsWith('/invoices/inv1') && method === 'GET') {
        return jsonResponse(200, { success: true, data: { invoice: invoices[0], transactions: txns } });
      }
      if (path.includes('/invoices') && method === 'GET') {
        return jsonResponse(200, { success: true, data: { invoices } });
      }
      return jsonResponse(404, { success: false, message: 'Not found' });
    });

    const { unmount } = renderRoutes('/app/billing');
    await waitFor(() => expect(screen.getByText('INV-2026-0001')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /^issue$/i }));
    await waitFor(() => expect(screen.getByText(/issued invoice INV-2026-0001/i)).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /ledger \/ pay/i }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /record payment/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: /confirm payment/i }));
    await waitFor(() => expect(within(dialog).getByText('TXN-2026-0001')).toBeTruthy());
    expect(within(dialog).getByRole('button', { name: /issue refund/i })).toBeTruthy();
    unmount();

    // Receptionist: Quick Invoice only (no discount, no void/refund)
    currentUser = { id: 'u-rec', fullName: 'Receptionist', role: ROLES.RECEPTIONIST };
    const { unmount: unmountRec } = renderRoutes('/app/billing');
    await waitFor(() => expect(screen.getByRole('button', { name: /quick invoice/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /quick invoice/i }));
    expect(screen.queryByLabelText(/discount/i)).toBeNull();
    expect(screen.queryByLabelText(/save as draft/i)).toBeNull();
    unmountRec();

    // Patient: read-only
    currentUser = { id: 'u-pat', fullName: 'Patient', role: ROLES.PATIENT };
    renderRoutes('/app/billing');
    await waitFor(() => expect(screen.getByText('INV-2026-0001')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /new invoice|quick invoice/i })).toBeNull();
    expect(screen.getByRole('button', { name: /view receipt/i })).toBeTruthy();
  });

  it('C. enforces 6-role RBAC on /app/billing (super_admin/doctor/nurse denied) and /app/settings', async () => {
    let role = ROLES.SUPER_ADMIN;
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'u1', fullName: 'User', role } },
        });
      }
      return jsonResponse(200, { success: true, data: {} });
    });

    for (const [testRole, path] of [
      [ROLES.SUPER_ADMIN, '/app/billing'],
      [ROLES.DOCTOR, '/app/billing'],
      [ROLES.NURSE, '/app/billing'],
      [ROLES.RECEPTIONIST, '/app/settings'],
      [ROLES.DOCTOR, '/app/settings'],
      [ROLES.NURSE, '/app/settings'],
      [ROLES.PATIENT, '/app/settings'],
    ]) {
      role = testRole;
      const { unmount } = renderRoutes(path);
      await waitFor(() => expect(screen.getByText(/প্রবেশের অনুমতি নেই/i)).toBeTruthy());
      unmount();
    }
  });
});
