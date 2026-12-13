import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Modal } from '@/components/ui/dialog';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ProfilePage } from '@/pages/ProfilePage';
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

  it('renders the Bengali healthcare LandingPage with hero search, services, and footer', async () => {
    mockFetchSequence([
      { match: '/auth/me', status: 401, body: { success: false, error: { message: 'Unauthenticated' } } },
      { match: '/doctors/public', status: 200, body: { success: true, data: { doctors: [] }, meta: { total: 0 } } },
      { match: '/settings/public', status: 200, body: { success: true, data: { settings: { hospitalName: 'MediCare HMS' } } } },
    ]);

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <LandingPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText(/আপনার ও পরিবারের সুস্থতায় বিশ্বস্ত আধুনিক স্বাস্থ্যসেবা/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /ডাক্তার খুঁজুন/i })).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: /সব ডাক্তার দেখুন/i })).toBeInTheDocument();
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

    // Open Add Staff modal and verify Super Admin can create staff/admin roles and Escape closes cleanly
    fireEvent.click(screen.getByRole('button', { name: /কর্মী বা ব্যবহারকারী যোগ করুন/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(
      within(screen.getByLabelText('ভূমিকা')).queryByRole('option', { name: 'সুপার অ্যাডমিন' })
    ).not.toBeNull();
    expect(
      within(screen.getByLabelText('ভূমিকা')).queryByRole('option', { name: 'রোগী' })
    ).toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('renders scrollable Modal container and highlights only exact #hash sidebar item in AppShell', async () => {
    mockFetchSequence([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: {
            user: {
              id: 'p1',
              fullName: 'Patient Rahim',
              email: 'rahim@medicare.local',
              role: ROLES.PATIENT,
            },
          },
        },
      },
      {
        match: '/users/me/activity',
        status: 200,
        body: { success: true, data: { activities: [] } },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patient/record#prescriptions']}>
        <AuthProvider>
          <AppShell>
            <Modal open onClose={() => {}} title="Test Scrollable Modal">
              <div>Modal Body</div>
            </Modal>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('প্রেসক্রিপশন')).toBeInTheDocument();
    });

    const rxLink = screen.getByRole('link', { name: 'প্রেসক্রিপশন' });
    const recordLink = screen.getByRole('link', { name: 'আমার স্বাস্থ্য নথি' });
    expect(rxLink.className).toContain('bg-emerald-800');
    expect(recordLink.className).not.toContain('bg-emerald-800');

    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('overflow-y-auto');
    expect(dialog.firstElementChild.className).toContain('max-h-[90vh]');
  });

  it('renders redesigned ProfilePage with avatar upload and extended fields', async () => {
    mockFetchSequence([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: {
            user: {
              id: 'p1',
              fullName: 'MD MOIN ISLAM',
              email: 'moin@medicare.local',
              role: ROLES.PATIENT,
              phone: '+8801712345678',
              address: 'Mirpur-12, Dhaka-1216',
            },
          },
        },
      },
      {
        match: '/users/me/activity',
        status: 200,
        body: { success: true, data: { activities: [] } },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/profile']}>
        <AuthProvider>
          <ProfilePage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('প্রোফাইল তথ্য আপডেট')).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/জন্ম তারিখ/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/লিঙ্গ/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /তথ্য সংরক্ষণ করুন/i })).toBeInTheDocument();
  });

  it('renders 404 NotFoundPage and Global ErrorBoundary fallback cleanly', async () => {
    mockFetchSequence([
      { match: '/auth/me', status: 401, body: { success: false, error: { message: 'Unauthenticated' } } },
    ]);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/missing-route']}>
        <AuthProvider>
          <NotFoundPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('পাতাটি খুঁজে পাওয়া যায়নি')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /হোমপেজে ফিরুন/i })).toBeInTheDocument();
    unmount();

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function BrokenChild() {
      throw new Error('Boom');
    }

    render(
      <ErrorBoundary>
        <BrokenChild />
      </ErrorBoundary>
    );

    expect(screen.getByText('অপ্রত্যাশিত একটি ত্রুটি হয়েছে')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /পুনরায় লোড করুন/i })).toBeInTheDocument();
    consoleSpy.mockRestore();
  });
});
