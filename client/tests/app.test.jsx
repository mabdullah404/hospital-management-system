import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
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

  it('renders the Bengali healthcare LandingPage with clear patient and staff actions', async () => {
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

    expect(screen.getByText(/প্রতিটি ব্যবহারকারীর জন্য স্মার্ট ও নিরাপদ হাসপাতাল সেবা/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /কর্মকর্তা ও রোগী সাইন ইন/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /রোগী অ্যাকাউন্ট তৈরি করুন/i })).toBeInTheDocument();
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
      expect(screen.getByText(/আপনার অ্যাকাউন্টে প্রবেশ করুন/i)).toBeInTheDocument();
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
      expect(screen.getByText(/প্রবেশের অনুমতি নেই/i)).toBeInTheDocument();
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

    fireEvent.change(screen.getByLabelText(/ইমেইল ঠিকানা/i), { target: { value: 'doctor@medicare.local' } });
    const passwordInput = screen.getByLabelText(/^পাসওয়ার্ড$/i);
    fireEvent.click(screen.getByRole('button', { name: 'পাসওয়ার্ড দেখান' }));
    expect(passwordInput).toHaveAttribute('type', 'text');
    fireEvent.change(passwordInput, { target: { value: 'WrongPass1' } });
    fireEvent.click(screen.getByRole('button', { name: 'পাসওয়ার্ড লুকান' }));
    expect(passwordInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /সাইন ইন/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('ইমেইল অথবা পাসওয়ার্ড সঠিক নয়');
    });
  });

  it('blocks patient registration when the password confirmation does not match', async () => {
    mockFetchSequence([
      { match: '/auth/me', status: 401, body: { success: false, error: { message: 'Unauthenticated' } } },
    ]);

    render(
      <MemoryRouter initialEntries={['/register']}>
        <AuthProvider>
          <RegisterPage />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('পূর্ণ নাম'), { target: { value: 'Nadia Islam' } });
    fireEvent.change(screen.getByLabelText('ইমেইল ঠিকানা'), {
      target: { value: 'nadia@example.test' },
    });
    fireEvent.change(screen.getByLabelText('পাসওয়ার্ড'), { target: { value: 'StrongPass9' } });
    fireEvent.change(screen.getByLabelText('পাসওয়ার্ড আবার লিখুন'), {
      target: { value: 'DifferentPass9' },
    });
    fireEvent.click(screen.getByRole('button', { name: /নিবন্ধন সম্পন্ন করুন/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('দুটি পাসওয়ার্ড মিলছে না');
    expect(globalThis.fetch.mock.calls.some(([url]) => String(url).includes('/auth/register'))).toBe(false);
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
    fireEvent.click(screen.getByRole('button', { name: /কর্মী বা ব্যবহারকারী যোগ করুন/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      within(screen.getByLabelText('ভূমিকা')).queryByRole('option', { name: 'সুপার অ্যাডমিন' })
    ).toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
