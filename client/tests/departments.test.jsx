import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { departmentApi } from '@/services/departmentApi';
import { getSidebarItemsForRole, ROLES } from '@/utils/roles';
import { DepartmentManagementPage } from '@/pages/admin/DepartmentManagementPage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';

function mockFetchHandlers(handlers) {
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const path = String(url);
    const method = options.method || 'GET';
    for (const handler of handlers) {
      if (path.includes(handler.match) && (!handler.method || handler.method === method)) {
        if (handler.promise) {
          return handler.promise(url, options);
        }
        const body =
          typeof handler.body === 'function' ? handler.body(url, options) : handler.body;
        return {
          ok: handler.status < 400,
          status: handler.status,
          json: async () => body,
        };
      }
    }
    return {
      ok: false,
      status: 404,
      json: async () => ({ success: false, error: { code: 'NOT_FOUND', message: 'Not mocked' } }),
    };
  });
}

function renderDepartmentsPage(userRole = ROLES.SUPER_ADMIN) {
  return render(
    <MemoryRouter initialEntries={['/app/admin/departments']}>
      <AuthProvider>
        <Routes>
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}>
              <Route path="/app/admin/departments" element={<DepartmentManagementPage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Sprint 3 (S3-QA-02): Department Management Frontend QA', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    vi.restoreAllMocks();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('A & C. renders loading state, handles API error + Retry, empty state, and missing-meta KPI fallback', async () => {
    let resolveDepartments;
    let callCount = 0;

    globalThis.fetch = vi.fn((url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { user: { id: 'sa1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
          }),
        });
      }
      if (path.includes('/departments')) {
        callCount += 1;
        if (callCount === 1) {
          return new Promise((resolve) => {
            resolveDepartments = resolve;
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          // Missing meta intentionally to verify fallback KPI calculation
          json: async () => ({
            success: true,
            data: { departments: [] },
          }),
        });
      }
      return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
    });

    renderDepartmentsPage();

    // Loading state visible while first /departments request is pending
    await waitFor(() => {
      expect(screen.getByText(/Loading departments\.\.\./i)).toBeInTheDocument();
    });

    // Resolve first request with 500 error
    resolveDepartments({
      ok: false,
      status: 500,
      json: async () => ({ success: false, error: { message: 'Departments service offline' } }),
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Departments service offline');
    });

    // Retry reloads data and renders empty state + 0 KPIs
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));

    await waitFor(() => {
      expect(screen.getByText(/No departments found/i)).toBeInTheDocument();
    });
    expect(screen.getAllByText('0').length).toBe(3);
  });

  it('B & C. lists active and archived departments with KPIs, search by name/code, status filters, and Reset', async () => {
    const sampleDepts = [
      {
        id: 'd1',
        code: 'CARD',
        name: 'Cardiology',
        description: 'Heart & vascular unit',
        isActive: true,
        createdAt: '2026-12-01T08:00:00.000Z',
      },
      {
        id: 'd2',
        code: 'OLD',
        name: 'Legacy Unit',
        description: '',
        isActive: false,
        createdAt: '2026-11-15T08:00:00.000Z',
      },
    ];

    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'sa1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
        },
      },
      {
        match: '/departments',
        method: 'GET',
        status: 200,
        body: (url) => {
          const parsed = new URL(String(url), 'http://localhost');
          const includeInactive = parsed.searchParams.get('includeInactive') === 'true';
          const search = (parsed.searchParams.get('search') || '').toLowerCase();
          const filtered = sampleDepts.filter((d) => {
            if (!includeInactive && !d.isActive) return false;
            if (search) {
              return d.name.toLowerCase().includes(search) || d.code.toLowerCase().includes(search);
            }
            return true;
          });
          return {
            success: true,
            data: { departments: filtered },
            meta: { activeCount: 1, inactiveCount: 1, total: filtered.length },
          };
        },
      },
    ]);

    renderDepartmentsPage();

    await waitFor(() => {
      expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);
    });
    expect(screen.getAllByText('Legacy Unit').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Heart & vascular unit').length).toBeGreaterThan(0);
    // KPI totals: Total=2, Active=1, Archived=1
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getAllByText('1').length).toBeGreaterThanOrEqual(2);

    // Filter Active only -> sends includeInactive=false
    fireEvent.change(screen.getByLabelText(/Filter by status/i), { target: { value: 'active' } });
    await waitFor(() => {
      expect(screen.queryByText('Legacy Unit')).not.toBeInTheDocument();
    });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('includeInactive=false'),
      expect.anything()
    );

    // Filter Archived only -> sends includeInactive=true and shows only archived
    fireEvent.change(screen.getByLabelText(/Filter by status/i), { target: { value: 'archived' } });
    await waitFor(() => {
      expect(screen.getAllByText('Legacy Unit').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('Cardiology')).not.toBeInTheDocument();

    // Search combined with status filter (by code + Reset)
    fireEvent.change(screen.getByLabelText(/Filter by status/i), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText(/Search departments/i), { target: { value: 'card' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('search=card'),
        expect.anything()
      );
      expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);
      expect(screen.queryByText('Legacy Unit')).not.toBeInTheDocument();
    });

    // Reset clears search and restores All Statuses
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    await waitFor(() => {
      expect(screen.getAllByText('Legacy Unit').length).toBeGreaterThan(0);
    });
    expect(screen.getByLabelText(/Search departments/i).value).toBe('');
    expect(screen.getByLabelText(/Filter by status/i).value).toBe('all');
  });

  it('D. validates Create Department modal, normalizes code, handles 409 conflicts, prevents duplicate submits, and updates KPIs', async () => {
    const db = [
      {
        id: 'd1',
        code: 'GEN',
        name: 'General Medicine',
        description: 'Primary care',
        isActive: true,
        createdAt: '2026-12-01T08:00:00.000Z',
      },
    ];
    let resolvePendingPost = null;

    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'sa1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
        },
      },
      {
        match: '/departments',
        method: 'GET',
        status: 200,
        body: () => ({
          success: true,
          data: { departments: [...db] },
          meta: {
            activeCount: db.filter((d) => d.isActive).length,
            inactiveCount: db.filter((d) => !d.isActive).length,
          },
        }),
      },
      {
        match: '/departments',
        method: 'POST',
        promise: (_url, opts) => {
          const body = JSON.parse(opts.body);
          if (body.code === 'GEN') {
            return Promise.resolve({
              ok: false,
              status: 409,
              json: async () => ({
                success: false,
                error: { code: 'CONFLICT', message: 'Department code "GEN" already exists.' },
              }),
            });
          }
          return new Promise((resolve) => {
            resolvePendingPost = () => {
              const created = {
                id: 'd2',
                code: body.code,
                name: body.name,
                description: body.description,
                isActive: true,
                createdAt: '2026-12-06T10:00:00.000Z',
              };
              db.push(created);
              resolve({
                ok: true,
                status: 201,
                json: async () => ({ success: true, data: { department: created } }),
              });
            };
          });
        },
      },
    ]);

    renderDepartmentsPage();

    await waitFor(() => {
      expect(screen.getAllByText('General Medicine').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByRole('button', { name: /Add Department/i }));

    // Invalid code (< 2 chars)
    fireEvent.change(screen.getByLabelText(/Department Code \*/i), { target: { value: 'a' } });
    fireEvent.change(screen.getByLabelText(/Department Name \*/i), { target: { value: 'Cardiology' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Department/i }));
    await waitFor(() => {
      expect(screen.getByText(/Department code must be 2–15 characters/i)).toBeInTheDocument();
    });

    // Invalid name (< 2 chars)
    fireEvent.change(screen.getByLabelText(/Department Code \*/i), { target: { value: 'card' } });
    expect(screen.getByLabelText(/Department Code \*/i).value).toBe('CARD');
    fireEvent.change(screen.getByLabelText(/Department Name \*/i), { target: { value: 'X' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Department/i }));
    await waitFor(() => {
      expect(screen.getByText(/Department name must be between 2 and 80 characters/i)).toBeInTheDocument();
    });

    // Duplicate 409 from backend
    fireEvent.change(screen.getByLabelText(/Department Code \*/i), { target: { value: 'gen' } });
    fireEvent.change(screen.getByLabelText(/Department Name \*/i), { target: { value: 'Gen Dup' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Department/i }));
    await waitFor(() => {
      expect(screen.getByText(/Department code "GEN" already exists\./i)).toBeInTheDocument();
    });

    // Valid submit disables button to prevent duplicate submissions, then updates list & KPI
    fireEvent.change(screen.getByLabelText(/Department Code \*/i), { target: { value: 'card' } });
    fireEvent.change(screen.getByLabelText(/Department Name \*/i), { target: { value: 'Cardiology' } });
    fireEvent.change(screen.getByLabelText(/Description/i), { target: { value: 'Heart care' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Department/i }));

    const creatingBtn = screen.getByRole('button', { name: /Creating\.\.\./i });
    expect(creatingBtn).toBeDisabled();

    resolvePendingPost();

    await waitFor(() => {
      expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/Created department CARD — Cardiology\./i)).toBeInTheDocument();
    // Active count updated from 1 -> 2
    expect(screen.getAllByText('2').length).toBeGreaterThanOrEqual(2);
  });

  it('E. edits department with disabled code input, omits code from PATCH payload, validates fields, and surfaces 409', async () => {
    let lastPatchBody = null;
    const db = [
      {
        id: 'd1',
        code: 'CARD',
        name: 'Cardiology',
        description: 'Old desc',
        isActive: true,
        createdAt: '2026-12-01T08:00:00.000Z',
      },
    ];

    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'sa1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
        },
      },
      {
        match: '/departments',
        method: 'GET',
        status: 200,
        body: () => ({
          success: true,
          data: { departments: [...db] },
          meta: { activeCount: 1, inactiveCount: 0 },
        }),
      },
      {
        match: '/departments/d1',
        method: 'PATCH',
        status: 200,
        body: (_url, opts) => {
          lastPatchBody = JSON.parse(opts.body);
          if (lastPatchBody.name === 'Pediatrics') {
            return {
              success: false,
              error: { code: 'CONFLICT', message: 'Department name "Pediatrics" already exists.' },
            };
          }
          db[0] = { ...db[0], ...lastPatchBody };
          return { success: true, data: { department: db[0] } };
        },
      },
    ]);

    // Override PATCH handler status 409 for Pediatrics specifically
    const baseFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async (url, opts = {}) => {
      if (String(url).includes('/departments/d1') && opts.method === 'PATCH') {
        const parsed = JSON.parse(opts.body);
        if (parsed.name === 'Pediatrics') {
          return {
            ok: false,
            status: 409,
            json: async () => ({
              success: false,
              error: { code: 'CONFLICT', message: 'Department name "Pediatrics" already exists.' },
            }),
          };
        }
      }
      return baseFetch(url, opts);
    });

    renderDepartmentsPage();

    await waitFor(() => {
      expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Edit/i })[0]);

    const codeInput = screen.getByLabelText(/Department Code/i);
    expect(codeInput).toBeDisabled();
    expect(codeInput.value).toBe('CARD');

    // Validation error on short name
    fireEvent.change(screen.getByLabelText(/Department Name \*/i), { target: { value: 'A' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    await waitFor(() => {
      expect(screen.getByText(/Department name must be between 2 and 80 characters/i)).toBeInTheDocument();
    });

    // 409 duplicate name error
    fireEvent.change(screen.getByLabelText(/Department Name \*/i), { target: { value: 'Pediatrics' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));
    await waitFor(() => {
      expect(screen.getByText(/Department name "Pediatrics" already exists\./i)).toBeInTheDocument();
    });

    // Valid edit omits code from PATCH payload and refreshes list
    fireEvent.change(screen.getByLabelText(/Department Name \*/i), {
      target: { value: 'Cardiac Sciences' },
    });
    fireEvent.change(screen.getByLabelText(/Description/i), {
      target: { value: 'Updated cardiac unit' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(lastPatchBody).toBeTruthy();
      expect(lastPatchBody.code).toBeUndefined();
      expect(lastPatchBody.name).toBe('Cardiac Sciences');
      expect(screen.getAllByText('Cardiac Sciences').length).toBeGreaterThan(0);
    });
  });

  it('F. archives & reactivates departments, displays 409 active-doctor conflict, and prevents duplicate action submits', async () => {
    const db = [
      {
        id: 'd1',
        code: 'CARD',
        name: 'Cardiology',
        description: 'Has active doctor first',
        isActive: true,
        createdAt: '2026-12-01T08:00:00.000Z',
      },
    ];
    let blockArchive = true;
    let resolvePatch = null;

    globalThis.fetch = vi.fn(async (url, opts = {}) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { user: { id: 'sa1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
          }),
        };
      }
      if (path.includes('/departments/d1') && opts.method === 'PATCH') {
        const parsed = JSON.parse(opts.body);
        if (parsed.isActive === false && blockArchive) {
          return {
            ok: false,
            status: 409,
            json: async () => ({
              success: false,
              error: {
                code: 'CONFLICT',
                message: 'Cannot archive department while active doctors remain assigned.',
              },
            }),
          };
        }
        return new Promise((resolve) => {
          resolvePatch = () => {
            db[0] = { ...db[0], isActive: parsed.isActive };
            resolve({
              ok: true,
              status: 200,
              json: async () => ({ success: true, data: { department: db[0] } }),
            });
          };
        });
      }
      if (path.includes('/departments')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            data: { departments: [...db] },
            meta: {
              activeCount: db.filter((d) => d.isActive).length,
              inactiveCount: db.filter((d) => !d.isActive).length,
            },
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });

    renderDepartmentsPage();

    await waitFor(() => {
      expect(screen.getAllByText('Cardiology').length).toBeGreaterThan(0);
    });

    // Archive blocked by 409 active doctor guard
    fireEvent.click(screen.getAllByRole('button', { name: /Archive/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Confirm Archive/i }));
    await waitFor(() => {
      expect(
        screen.getByText(/Cannot archive department while active doctors remain assigned\./i)
      ).toBeInTheDocument();
    });

    // Unblock and verify button disables during pending submit, then KPI updates
    blockArchive = false;
    fireEvent.click(screen.getByRole('button', { name: /Confirm Archive/i }));
    expect(screen.getByRole('button', { name: /Updating\.\.\./i })).toBeDisabled();
    resolvePatch();

    await waitFor(() => {
      expect(screen.getByText(/Archived department CARD — Cardiology\./i)).toBeInTheDocument();
    });

    // Reactivate
    fireEvent.click(screen.getAllByRole('button', { name: /Reactivate/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Confirm Reactivate/i }));
    resolvePatch();

    await waitFor(() => {
      expect(screen.getByText(/Reactivated department CARD — Cardiology\./i)).toBeInTheDocument();
    });
  });

  it('G. enforces super_admin-only route access and sidebar visibility', async () => {
    expect(
      getSidebarItemsForRole(ROLES.SUPER_ADMIN).some(
        (item) => item.label === 'Departments' && item.to === '/app/admin/departments' && item.implemented
      )
    ).toBe(true);

    for (const role of [ROLES.DOCTOR, ROLES.RECEPTIONIST, ROLES.NURSE, ROLES.ACCOUNTANT, ROLES.PATIENT]) {
      expect(
        getSidebarItemsForRole(role).some((item) => item.to === '/app/admin/departments')
      ).toBe(false);
    }

    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'doc1', fullName: 'Dr. Ayesha', role: ROLES.DOCTOR } },
        },
      },
    ]);

    renderDepartmentsPage(ROLES.DOCTOR);

    await waitFor(() => {
      expect(screen.getByText(/403 — Access Denied/i)).toBeInTheDocument();
    });
  });

  it('H. verifies departmentApi service methods, query params, payloads, and error propagation', async () => {
    globalThis.fetch = vi.fn(async (url, opts = {}) => {
      const path = String(url);
      if (path.includes('/departments?includeInactive=true&search=card')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { departments: [] } }),
        };
      }
      if (path.endsWith('/departments') && opts.method === 'POST') {
        return {
          ok: false,
          status: 409,
          json: async () => ({
            success: false,
            error: { code: 'CONFLICT', message: 'Duplicate code' },
          }),
        };
      }
      if (path.endsWith('/departments/d1') && opts.method === 'PATCH') {
        return {
          ok: true,
          status: 200,
          json: async () => ({ success: true, data: { department: { id: 'd1', name: 'Updated' } } }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });

    const listRes = await departmentApi.getDepartments({
      includeInactive: 'true',
      search: 'card',
      emptyIgnored: '',
    });
    expect(listRes.success).toBe(true);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/v1/departments?includeInactive=true&search=card',
      expect.objectContaining({ credentials: 'include' })
    );

    await expect(departmentApi.createDepartment({ code: 'CARD', name: 'Cardiology' })).rejects.toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'Duplicate code',
    });

    const patchRes = await departmentApi.updateDepartment('d1', { name: 'Updated' });
    expect(patchRes.data.department.name).toBe('Updated');
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/v1/departments/d1',
      expect.objectContaining({
        method: 'PATCH',
        credentials: 'include',
        body: JSON.stringify({ name: 'Updated' }),
      })
    );
  });
});
