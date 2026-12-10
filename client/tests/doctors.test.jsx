import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { doctorApi } from '@/services/doctorApi';
import { getSidebarItemsForRole, ROLES } from '@/utils/roles';
import { DoctorManagementPage } from '@/pages/admin/DoctorManagementPage';
import { DoctorDirectoryPage } from '@/pages/public/DoctorDirectoryPage';
import { LandingPage } from '@/pages/LandingPage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';

const DEPT_CARD = { id: 'dept-1', code: 'CARD', name: 'Cardiology', isActive: true };
const DEPT_PED = { id: 'dept-2', code: 'PED', name: 'Pediatrics', isActive: true };

const PUBLIC_DOCTORS = [
  {
    id: 'doc-1',
    fullName: 'Dr. Ayesha Rahman',
    department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
    specialization: 'Cardiologist',
    qualification: 'MBBS, MD',
    bio: 'Interventional cardiology specialist.',
    slotDurationMinutes: 20,
    weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '13:00', isAvailable: true }],
  },
  {
    id: 'doc-2',
    fullName: 'Dr. Tariq Hasan',
    department: { id: 'dept-2', code: 'PED', name: 'Pediatrics' },
    specialization: 'Pediatrician',
    qualification: 'MBBS, DCH',
    bio: 'Child and adolescent health care.',
    slotDurationMinutes: 15,
    weeklySchedule: [{ dayOfWeek: 2, startTime: '10:00', endTime: '14:00', isAvailable: true }],
  },
];

const ADMIN_DOCTORS = [
  {
    id: 'doc-1',
    userId: 'user-doc-1',
    user: { id: 'user-doc-1', fullName: 'Dr. Ayesha Rahman', email: 'ayesha@medicare.local', isActive: true },
    fullName: 'Dr. Ayesha Rahman',
    departmentId: 'dept-1',
    department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
    specialization: 'Cardiologist',
    licenseNumber: 'BMDC-1001',
    qualification: 'MBBS, MD',
    slotDurationMinutes: 20,
    weeklySchedule: [{ dayOfWeek: 1, startTime: '09:00', endTime: '13:00', isAvailable: true }],
    bio: 'Senior cardiologist.',
    isActive: true,
  },
  {
    id: 'doc-2',
    userId: 'user-doc-2',
    user: { id: 'user-doc-2', fullName: 'Dr. Former Staff', email: 'former@medicare.local', isActive: true },
    fullName: 'Dr. Former Staff',
    departmentId: 'dept-2',
    department: { id: 'dept-2', code: 'PED', name: 'Pediatrics' },
    specialization: 'Pediatrician',
    licenseNumber: 'BMDC-1002',
    qualification: 'MBBS',
    slotDurationMinutes: 30,
    weeklySchedule: [],
    bio: 'On sabbatical.',
    isActive: false,
  },
];

function jsonResponse(status, body) {
  return {
    ok: status < 400,
    status,
    json: async () => body,
  };
}

function renderPublicDirectory(initialPath = '/doctors') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/doctors" element={<DoctorDirectoryPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

function renderAdminDoctors() {
  return render(
    <MemoryRouter initialEntries={['/app/admin/doctors']}>
      <AuthProvider>
        <Routes>
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}>
              <Route path="/app/admin/doctors" element={<DoctorManagementPage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Sprint 4 (S4-QA-02): Doctor Management Frontend QA', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    vi.restoreAllMocks();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('A. renders Public Doctor Directory, supports search & department filter, handles loading/error/empty, and hides private info', async () => {
    let publicCall = 0;
    let resolveFirst;

    globalThis.fetch = vi.fn((url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return Promise.resolve(jsonResponse(401, { success: false, error: { message: 'Unauthenticated' } }));
      }
      if (path.includes('/doctors/public')) {
        publicCall += 1;
        if (publicCall === 1) {
          return new Promise((resolve) => {
            resolveFirst = resolve;
          });
        }
        if (publicCall === 2) {
          return Promise.resolve(
            jsonResponse(500, { success: false, error: { message: 'Directory unavailable' } })
          );
        }
        if (path.includes('search=nonexistent')) {
          return Promise.resolve(
            jsonResponse(200, { success: true, data: { doctors: [] }, meta: { total: 0 } })
          );
        }
        if (path.includes('departmentId=dept-2')) {
          return Promise.resolve(
            jsonResponse(200, { success: true, data: { doctors: [PUBLIC_DOCTORS[1]] }, meta: { total: 1 } })
          );
        }
        return Promise.resolve(
          jsonResponse(200, { success: true, data: { doctors: PUBLIC_DOCTORS }, meta: { total: 2 } })
        );
      }
      return Promise.resolve(jsonResponse(404, { success: false }));
    });

    renderPublicDirectory();

    expect(await screen.findByText('ডাক্তারদের তথ্য আনা হচ্ছে…')).toBeTruthy();

    // Resolve first call -> error on retry test? Actually resolve first as error!
    resolveFirst(jsonResponse(500, { success: false, error: { message: 'Directory unavailable' } }));
    expect(await screen.findByText('ডাক্তারদের তথ্য আনা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।')).toBeTruthy();

    // Retry -> second call also error or third -> let's click Retry twice cleanly
    fireEvent.click(screen.getByRole('button', { name: /আবার চেষ্টা করুন/i }));
    await waitFor(() => expect(publicCall).toBe(2));
    fireEvent.click(screen.getByRole('button', { name: /আবার চেষ্টা করুন/i }));

    expect(await screen.findByText('Dr. Ayesha Rahman')).toBeTruthy();
    expect(screen.getByText('Dr. Tariq Hasan')).toBeTruthy();
    expect(screen.getByText('সোম 09:00–13:00')).toBeTruthy();
    expect(screen.getByText('পরামর্শের সময় 20 মিনিট')).toBeTruthy();

    // Privacy check: never expose licenseNumber, email, phone, or internal userId
    expect(screen.queryByText(/BMDC-1001/i)).toBeNull();
    expect(screen.queryByText(/ayesha@medicare\.local/i)).toBeNull();
    expect(screen.queryByText(/user-doc-1/i)).toBeNull();

    // Department filter
    fireEvent.change(screen.getByLabelText('বিভাগ অনুযায়ী বাছাই করুন'), { target: { value: 'dept-2' } });
    await waitFor(() => {
      expect(screen.queryByText('Dr. Ayesha Rahman')).toBeNull();
      expect(screen.getByText('Dr. Tariq Hasan')).toBeTruthy();
    });

    // Empty state via search
    fireEvent.change(screen.getByLabelText('ডাক্তারের নাম বা বিশেষজ্ঞতা দিয়ে খুঁজুন'), {
      target: { value: 'nonexistent' },
    });
    fireEvent.submit(screen.getByLabelText('ডাক্তারের নাম বা বিশেষজ্ঞতা দিয়ে খুঁজুন').closest('form'));
    expect(await screen.findByText('এই খোঁজের সঙ্গে মেলে এমন ডাক্তার পাওয়া যায়নি।')).toBeTruthy();
  });

  it('B. includes Browse Doctors link on LandingPage and restricts /app/admin/doctors to super_admin', async () => {
    globalThis.fetch = vi.fn((url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return Promise.resolve(
          jsonResponse(200, {
            success: true,
            data: { user: { id: 'u-doc', fullName: 'Dr. Test', role: ROLES.DOCTOR } },
          })
        );
      }
      return Promise.resolve(jsonResponse(404, { success: false }));
    });

    const { unmount } = renderPublicDirectory('/');
    expect(await screen.findByRole('link', { name: /ডাক্তার দেখুন/i })).toBeTruthy();
    unmount();

    renderAdminDoctors();
    expect(await screen.findByText(/প্রবেশের অনুমতি নেই/i)).toBeTruthy();

    const adminNav = getSidebarItemsForRole(ROLES.SUPER_ADMIN);
    expect(adminNav.some((item) => item.label === 'ডাক্তারগণ' && item.to === '/app/admin/doctors' && item.implemented)).toBe(true);
  });

  it('C. renders Admin Doctor Management KPIs, table, filters, Create, Edit, Schedule, and Activate/Deactivate workflows', async () => {
    let doctorsStore = [...ADMIN_DOCTORS];
    let lastCreateBody = null;
    let lastPatchBody = null;
    let lastScheduleBody = null;

    globalThis.fetch = vi.fn(async (url, options = {}) => {
      const path = String(url);
      const method = options.method || 'GET';

      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'admin-1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
        });
      }
      if (path.includes('/departments')) {
        return jsonResponse(200, {
          success: true,
          data: { departments: [DEPT_CARD, DEPT_PED] },
          meta: { activeCount: 2, total: 2 },
        });
      }
      if (path.includes('/users')) {
        return jsonResponse(200, {
          success: true,
          data: {
            users: [
              { id: 'user-doc-1', fullName: 'Dr. Ayesha Rahman', email: 'ayesha@medicare.local', role: 'doctor', isActive: true },
              { id: 'user-doc-3', fullName: 'Dr. New Candidate', email: 'newdoc@medicare.local', role: 'doctor', isActive: true },
            ],
          },
        });
      }
      if (path.includes('/doctors/doc-1/schedule') && method === 'PUT') {
        lastScheduleBody = JSON.parse(options.body);
        doctorsStore = doctorsStore.map((d) =>
          d.id === 'doc-1' ? { ...d, ...lastScheduleBody } : d
        );
        return jsonResponse(200, { success: true, data: { doctor: doctorsStore[0] } });
      }
      if (path.includes('/doctors/doc-1') && method === 'PATCH') {
        lastPatchBody = JSON.parse(options.body);
        doctorsStore = doctorsStore.map((d) =>
          d.id === 'doc-1' ? { ...d, ...lastPatchBody } : d
        );
        return jsonResponse(200, { success: true, data: { doctor: doctorsStore[0] } });
      }
      if (path.includes('/doctors') && method === 'POST') {
        lastCreateBody = JSON.parse(options.body);
        if (lastCreateBody.licenseNumber === 'DUP-ERR') {
          return jsonResponse(409, {
            success: false,
            error: { message: 'License number already exists.' },
          });
        }
        const created = {
          id: 'doc-3',
          userId: lastCreateBody.userId,
          fullName: 'Dr. New Candidate',
          departmentId: lastCreateBody.departmentId,
          department: DEPT_CARD,
          specialization: lastCreateBody.specialization,
          licenseNumber: lastCreateBody.licenseNumber,
          qualification: lastCreateBody.qualification,
          slotDurationMinutes: lastCreateBody.slotDurationMinutes,
          weeklySchedule: lastCreateBody.weeklySchedule,
          bio: lastCreateBody.bio,
          isActive: true,
        };
        doctorsStore = [created, ...doctorsStore];
        return jsonResponse(201, { success: true, data: { doctor: created } });
      }
      if (path.includes('/doctors')) {
        const activeCount = doctorsStore.filter((d) => d.isActive).length;
        const inactiveCount = doctorsStore.filter((d) => !d.isActive).length;
        return jsonResponse(200, {
          success: true,
          data: { doctors: doctorsStore },
          meta: { page: 1, limit: 20, total: doctorsStore.length, totalPages: 1, activeCount, inactiveCount },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderAdminDoctors();

    expect(await screen.findByText('Dr. Ayesha Rahman')).toBeTruthy();
    expect(screen.getByText('BMDC-1001')).toBeTruthy();
    expect(screen.getByText('Total Doctors')).toBeTruthy();
    expect(screen.getByText('Department Coverage')).toBeTruthy();

    // Open Create modal & test client validation + API 409 error + valid submit
    fireEvent.click(screen.getByRole('button', { name: /add doctor profile/i }));
    expect(screen.getByLabelText('Linked Doctor User Account')).toBeTruthy();
    // Already-assigned user-doc-1 is excluded; user-doc-3 is selectable
    expect(screen.queryByRole('option', { name: /ayesha@medicare\.local/i })).toBeNull();
    expect(screen.getByRole('option', { name: /newdoc@medicare\.local/i })).toBeTruthy();

    // Empty specialization validation
    fireEvent.click(screen.getByRole('button', { name: /create doctor profile/i }));
    expect(await screen.findByText('Specialization must be at least 2 characters.')).toBeTruthy();

    // Trigger 409 conflict
    fireEvent.change(screen.getByLabelText('Specialization'), { target: { value: 'Neurologist' } });
    fireEvent.change(screen.getByLabelText('License Number'), { target: { value: 'DUP-ERR' } });
    fireEvent.click(screen.getByRole('button', { name: /create doctor profile/i }));
    expect(await screen.findByText('License number already exists.')).toBeTruthy();

    // Valid submit
    fireEvent.change(screen.getByLabelText('License Number'), { target: { value: 'BMDC-3003' } });
    fireEvent.click(screen.getByRole('button', { name: /create doctor profile/i }));
    expect(await screen.findByText('Doctor profile created successfully.')).toBeTruthy();
    expect(lastCreateBody.userId).toBe('user-doc-3');

    // Edit Doctor (must not send userId)
    const ayeshaRow = screen.getByText('Dr. Ayesha Rahman').closest('tr');
    fireEvent.click(within(ayeshaRow).getByRole('button', { name: /^edit$/i }));
    fireEvent.change(screen.getByLabelText('Specialization'), {
      target: { value: 'Senior Cardiologist' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText('Updated profile for Dr. Ayesha Rahman.')).toBeTruthy();
    expect(lastPatchBody.userId).toBeUndefined();
    expect(lastPatchBody.specialization).toBe('Senior Cardiologist');

    // Weekly Schedule Editor
    const updatedRow = screen.getByText('Dr. Ayesha Rahman').closest('tr');
    fireEvent.click(within(updatedRow).getByRole('button', { name: /schedule/i }));
    fireEvent.click(screen.getByRole('button', { name: /add day/i }));
    fireEvent.click(screen.getByRole('button', { name: /save schedule/i }));
    expect(await screen.findByText('Updated weekly schedule for Dr. Ayesha Rahman.')).toBeTruthy();
    expect(lastScheduleBody.weeklySchedule.length).toBe(2);

    // Deactivate confirmation
    const rowAfterSchedule = screen.getByText('Dr. Ayesha Rahman').closest('tr');
    fireEvent.click(within(rowAfterSchedule).getByRole('button', { name: /deactivate/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm deactivate/i }));
    expect(await screen.findByText('Dr. Ayesha Rahman profile has been deactivated.')).toBeTruthy();
  });

  it('D. exposes expected doctorApi service methods cleanly', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(200, { success: true, data: {} }));
    await doctorApi.getPublicDoctors({ search: 'card' });
    await doctorApi.getDoctors({ includeInactive: 'true' });
    await doctorApi.getDoctorById('doc-1');
    await doctorApi.createDoctor({ specialization: 'Cardiologist' });
    await doctorApi.updateDoctor('doc-1', { isActive: false });
    await doctorApi.updateDoctorSchedule('doc-1', { slotDurationMinutes: 20, weeklySchedule: [] });
    expect(globalThis.fetch).toHaveBeenCalledTimes(6);
  });
});
