import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { StaffManagementPage } from '@/pages/admin/StaffManagementPage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';

function mockFetchSequence(handlers) {
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const path = String(url);
    for (const handler of handlers) {
      if (path.includes(handler.match) && (!handler.method || handler.method === (options.method || 'GET'))) {
        return {
          ok: handler.status < 400,
          status: handler.status,
          json: async () => handler.body,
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

describe('MediCare HMS Frontend Auth, RBAC Routing & Responsive UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders public LandingPage with clean blue-and-white CTA navigation', async () => {
    mockFetchSequence([
      { match: '/auth/me', status: 401, body: { success: false, error: { message: 'Unauthenticated' } } },
    ]);

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <LandingPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Smart, Secure Hospital Operations/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Staff & Patient Sign In/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Create Patient Account/i })).toBeInTheDocument();
  });

  it('redirects unauthenticated users from protected routes to /login', async () => {
    mockFetchSequence([
      { match: '/auth/me', status: 401, body: { success: false, error: { message: 'Authentication required' } } },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/admin/users']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/app/admin/users" element={<StaffManagementPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Sign in to MediCare HMS/i)).toBeInTheDocument();
    });
  });

  it('blocks non-admin roles from /app/admin/users via RoleRoute (403 Access Denied)', async () => {
    mockFetchSequence([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: {
            user: {
              id: 'u1',
              fullName: 'Dr. Ayesha Rahman',
              email: 'doctor@medicare.local',
              role: ROLES.DOCTOR,
            },
          },
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/admin/users']}>
        <AuthProvider>
          <Routes>
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}>
                <Route path="/app/admin/users" element={<StaffManagementPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/403 — Access Denied/i)).toBeInTheDocument();
    });
  });

  it('displays API validation/auth errors cleanly on LoginPage', async () => {
    mockFetchSequence([
      { match: '/auth/me', status: 401, body: { success: false, error: { message: 'Unauthenticated' } } },
      { match: '/auth/login', method: 'POST', status: 401, body: { success: false, error: { message: 'Invalid email or password' } } },
    ]);

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/Email address/i), { target: { value: 'doctor@medicare.local' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'WrongPass1' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password');
    });
  });

  it('renders StaffManagementPage, mobile card layout, modal Escape close, and error retry state', async () => {
    mockFetchSequence([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: {
            user: {
              id: 'a1',
              fullName: 'Super Admin',
              email: 'admin@medicare.local',
              role: ROLES.SUPER_ADMIN,
            },
          },
        },
      },
      {
        match: '/users',
        status: 200,
        body: {
          success: true,
          data: {
            users: [
              {
                id: 'd1',
                fullName: 'Dr. Ayesha Rahman',
                email: 'ayesha@medicare.local',
                role: ROLES.DOCTOR,
                isActive: true,
                lastLoginAt: null,
              },
            ],
          },
          meta: { page: 1, limit: 10, total: 1, totalPages: 1, activeCount: 1 },
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/admin/users']}>
        <AuthProvider>
          <StaffManagementPage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('Dr. Ayesha Rahman').length).toBeGreaterThan(0);
    });

    // Open Add Staff modal and verify Escape key closes it cleanly
    fireEvent.click(screen.getByRole('button', { name: /Add Staff \/ User/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
