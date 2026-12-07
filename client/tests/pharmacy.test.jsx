import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { PharmacyCatalogPage } from '@/pages/pharmacy/PharmacyCatalogPage';
import { PharmacyDispensePage } from '@/pages/pharmacy/PharmacyDispensePage';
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
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                  ]}
                />
              }
            >
              <Route path="/app/pharmacy/catalog" element={<PharmacyCatalogPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.DOCTOR, ROLES.NURSE]} />}>
              <Route path="/app/pharmacy/dispense" element={<PharmacyDispensePage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Sprint 9 (Stage 04 Frontend): Pharmacy Management QA', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('A. Super Admin creates medication and Accountant updates unitPrice ONLY', async () => {
    const meds = [
      {
        id: 'm1',
        sku: 'MED-AMLO-5MG',
        name: 'Amlodipine 5mg',
        genericName: 'Amlodipine Besylate',
        form: 'Tablet',
        strength: '5 mg',
        stockQuantity: 100,
        reorderLevel: 20,
        isLowStock: false,
        unitPrice: { amountMinor: 450, currencyCode: 'USD' },
        isActive: true,
      },
    ];
    let currentUser = { id: 'u1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN };

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: currentUser } });
      }
      if (path.includes('/pharmacy/medications') && method === 'GET') {
        return jsonResponse(200, { success: true, data: { medications: meds, meta: { total: meds.length } } });
      }
      if (path.endsWith('/pharmacy/medications') && method === 'POST') {
        const body = JSON.parse(init.body);
        const created = { id: 'm2', ...body, isLowStock: body.stockQuantity <= body.reorderLevel };
        meds.push(created);
        return jsonResponse(201, { success: true, data: { medication: created } });
      }
      if (path.includes('/pharmacy/medications/m1') && method === 'PATCH') {
        const body = JSON.parse(init.body);
        expect(Object.keys(body)).toEqual(['unitPrice']);
        meds[0] = { ...meds[0], unitPrice: body.unitPrice };
        return jsonResponse(200, { success: true, data: { medication: meds[0] } });
      }
      return jsonResponse(404, { success: false, message: 'Not found' });
    });

    const { unmount } = renderRoutes('/app/pharmacy/catalog');
    await waitFor(() => expect(screen.getByText('MED-AMLO-5MG')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /add medication/i }));
    fireEvent.change(screen.getByLabelText(/^sku$/i), { target: { value: 'MED-NEW-1' } });
    fireEvent.change(screen.getByLabelText(/medication name/i), { target: { value: 'Atorvastatin' } });
    fireEvent.change(screen.getByLabelText(/strength/i), { target: { value: '10 mg' } });
    fireEvent.change(screen.getByLabelText(/initial stock/i), { target: { value: '30' } });
    fireEvent.change(screen.getByLabelText(/unit price/i), { target: { value: '950' } });
    fireEvent.click(screen.getByRole('button', { name: /create medication/i }));

    await waitFor(() => expect(screen.getByText('MED-NEW-1')).toBeTruthy());
    unmount();

    // Switch to Accountant: Update Price ONLY
    currentUser = { id: 'u2', fullName: 'Accountant', role: ROLES.ACCOUNTANT };
    renderRoutes('/app/pharmacy/catalog');
    await waitFor(() => expect(screen.getByText('MED-AMLO-5MG')).toBeTruthy());

    expect(screen.queryByRole('button', { name: /add medication/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /adjust stock/i })).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: /update price/i })[0]);
    expect(screen.queryByLabelText(/^sku$/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/unit price \(minor units/i), { target: { value: '525' } });
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^update price$/i }));

    await waitFor(() => expect(screen.getByText('USD 5.25')).toBeTruthy());
  });

  it('B. Nurse adjusts stock with negative guard; Doctor sees read-only catalog', async () => {
    const meds = [
      {
        id: 'm1',
        sku: 'MED-METF-500MG',
        name: 'Metformin 500mg',
        form: 'Tablet',
        strength: '500 mg',
        stockQuantity: 8,
        reorderLevel: 15,
        isLowStock: true,
        unitPrice: { amountMinor: 600, currencyCode: 'USD' },
        isActive: true,
      },
    ];
    let currentUser = { id: 'n1', fullName: 'Nurse Sarah', role: ROLES.NURSE };

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: currentUser } });
      }
      if (path.includes('/pharmacy/medications') && method === 'GET') {
        return jsonResponse(200, { success: true, data: { medications: meds } });
      }
      if (path.includes('/pharmacy/medications/m1/stock') && method === 'PATCH') {
        const body = JSON.parse(init.body);
        meds[0] = {
          ...meds[0],
          stockQuantity: meds[0].stockQuantity + body.delta,
          isLowStock: meds[0].stockQuantity + body.delta <= meds[0].reorderLevel,
        };
        return jsonResponse(200, { success: true, data: { medication: meds[0] } });
      }
      return jsonResponse(404, { success: false, message: 'Not found' });
    });

    const { unmount } = renderRoutes('/app/pharmacy/catalog');
    await waitFor(() => expect(screen.getByText('Low Stock')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /add medication/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /adjust stock/i }));
    fireEvent.change(screen.getByLabelText(/quantity change/i), { target: { value: '-20' } });
    fireEvent.change(screen.getByLabelText(/reason/i), { target: { value: 'Bad deduction' } });
    fireEvent.click(screen.getByRole('button', { name: /apply adjustment/i }));
    await waitFor(() => expect(screen.getByText(/cannot reduce below 0/i)).toBeTruthy());

    fireEvent.change(screen.getByLabelText(/quantity change/i), { target: { value: '22' } });
    fireEvent.change(screen.getByLabelText(/reason/i), { target: { value: 'Ward restock' } });
    fireEvent.click(screen.getByRole('button', { name: /apply adjustment/i }));
    await waitFor(() => expect(screen.getByText('30')).toBeTruthy());
    unmount();

    currentUser = { id: 'd1', fullName: 'Dr. Ayesha', role: ROLES.DOCTOR };
    renderRoutes('/app/pharmacy/catalog');
    await waitFor(() => expect(screen.getByText('MED-METF-500MG')).toBeTruthy());
    expect(screen.queryByRole('button', { name: /adjust stock/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /add medication/i })).toBeNull();
  });

  it('C. Nurse dispenses catalog-linked items in PharmacyDispensePage and keeps free-text items unlinked', async () => {
    const queue = [
      {
        id: 'rx1',
        prescriptionNo: 'RX-2026-0001',
        patient: { id: 'p1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
        doctor: { id: 'd1', fullName: 'Dr. Ayesha Rahman' },
        dispenseStatus: 'Pending',
        medications: [
          {
            medicationId: 'm1',
            name: 'Amlodipine 5mg',
            dosage: '5 mg',
            frequency: 'OD',
            duration: '30 days',
            route: 'Oral',
            quantityPrescribed: 30,
            quantityDispensed: 0,
          },
          {
            medicationId: null,
            name: 'Vitamin D3 Drop',
            dosage: '1000 IU',
            frequency: 'OD',
            duration: '30 days',
            route: 'Oral',
            quantityPrescribed: 1,
            quantityDispensed: 0,
          },
        ],
      },
    ];

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'n1', fullName: 'Nurse Sarah', role: ROLES.NURSE } },
        });
      }
      if (path.includes('/pharmacy/dispense-queue') && method === 'GET') {
        return jsonResponse(200, { success: true, data: { prescriptions: queue } });
      }
      if (path.includes('/pharmacy/prescriptions/rx1/dispense') && method === 'PATCH') {
        const body = JSON.parse(init.body);
        expect(body.items).toEqual([{ medicationId: 'm1', quantityDispensed: 30 }]);
        queue[0] = {
          ...queue[0],
          dispenseStatus: 'Dispensed',
          medications: [
            { ...queue[0].medications[0], quantityDispensed: 30 },
            queue[0].medications[1],
          ],
        };
        return jsonResponse(200, { success: true, data: { prescription: queue[0] } });
      }
      return jsonResponse(404, { success: false, message: 'Not found' });
    });

    renderRoutes('/app/pharmacy/dispense');
    await waitFor(() => expect(screen.getByText('RX-2026-0001')).toBeTruthy());
    expect(screen.getByText(/free-text \(unlinked\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^dispense$/i }));
    await waitFor(() => expect(screen.getByText(/not linked to catalog sku/i)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /confirm dispense/i }));

    await waitFor(() =>
      expect(screen.getByText(/updated RX-2026-0001 dispense status to Dispensed/i)).toBeTruthy()
    );
  });

  it('D. enforces 6-role RBAC on /app/pharmacy/catalog and /app/pharmacy/dispense', async () => {
    let activeRole = ROLES.PATIENT;
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'u1', fullName: 'Test User', role: activeRole } },
        });
      }
      return jsonResponse(200, { success: true, data: {} });
    });

    for (const [role, path] of [
      [ROLES.PATIENT, '/app/pharmacy/catalog'],
      [ROLES.RECEPTIONIST, '/app/pharmacy/catalog'],
      [ROLES.SUPER_ADMIN, '/app/pharmacy/dispense'],
      [ROLES.ACCOUNTANT, '/app/pharmacy/dispense'],
      [ROLES.RECEPTIONIST, '/app/pharmacy/dispense'],
      [ROLES.PATIENT, '/app/pharmacy/dispense'],
    ]) {
      activeRole = role;
      const { unmount } = renderRoutes(path);
      await waitFor(() => expect(screen.getByText(/403 — access denied/i)).toBeTruthy());
      unmount();
    }
  });
});
