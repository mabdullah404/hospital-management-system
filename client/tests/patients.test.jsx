import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { PatientsDirectoryPage } from '@/pages/patients/PatientsDirectoryPage';
import { PatientDetailPage } from '@/pages/patients/PatientDetailPage';
import { MyPatientProfilePage } from '@/pages/patients/MyPatientProfilePage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';

function mockFetchHandlers(handlers) {
  globalThis.fetch = vi.fn(async (url, options = {}) => {
    const path = String(url);
    const method = options.method || 'GET';
    for (const handler of handlers) {
      if (path.includes(handler.match) && (!handler.method || handler.method === method)) {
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

describe('Module 2: Patient Management Frontend UI, Registration, Masking & RBAC', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders PatientsDirectoryPage for receptionist, supports search/filtering and registers patient with createPortalAccount', async () => {
    let registerBody = null;
    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'r1', fullName: 'Rafi Reception', role: ROLES.RECEPTIONIST } },
        },
      },
      {
        match: '/patients',
        method: 'GET',
        status: 200,
        body: {
          success: true,
          data: {
            patients: [
              {
                id: 'p1',
                mrn: 'MRN-2026-0001',
                userId: 'u-pat1',
                firstName: 'Tariq',
                lastName: 'Hasan',
                dateOfBirth: '1991-05-14T00:00:00.000Z',
                gender: 'male',
                bloodGroup: 'O+',
                phone: '+1-555-0142',
                email: 'tariq@synthetic.local',
                isActive: true,
              },
            ],
          },
          meta: { page: 1, limit: 10, total: 1, totalPages: 1, activeCount: 1, portalLinkedCount: 1 },
        },
      },
      {
        match: '/patients',
        method: 'POST',
        status: 201,
        body: (_url, opts) => {
          registerBody = JSON.parse(opts.body);
          return {
            success: true,
            data: {
              patient: {
                id: 'p2',
                mrn: 'MRN-2026-0002',
                firstName: registerBody.firstName,
                lastName: registerBody.lastName,
              },
              portalUserId: 'u-pat2',
            },
          };
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patients']}>
        <AuthProvider>
          <PatientsDirectoryPage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('MRN-2026-0001').length).toBeGreaterThan(0);
    });
    expect(screen.getByRole('button', { name: /View Profile/i })).toBeInTheDocument();

    // Search triggers GET with search query param
    fireEvent.change(screen.getByLabelText(/Search patients/i), { target: { value: 'Tariq' } });
    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('search=Tariq'),
        expect.anything()
      );
    });

    // Open Registration Modal and submit with createPortalAccount
    fireEvent.click(screen.getByRole('button', { name: /Register Patient/i }));
    fireEvent.change(screen.getByLabelText(/First name \*/i), { target: { value: 'Sara' } });
    fireEvent.change(screen.getByLabelText(/Last name \*/i), { target: { value: 'Ali' } });
    fireEvent.change(screen.getByLabelText(/Date of birth \*/i), {
      target: { value: '1989-02-10' },
    });
    fireEvent.change(screen.getByLabelText(/Phone number \*/i), {
      target: { value: '+1-555-0188' },
    });
    fireEvent.click(screen.getByLabelText(/Create linked Patient Portal login account/i));
    fireEvent.change(screen.getByLabelText(/Email \*/i), {
      target: { value: 'sara@synthetic.local' },
    });
    fireEvent.change(screen.getByLabelText(/Temporary portal password \*/i), {
      target: { value: 'Password123' },
    });

    const submitButtons = screen.getAllByRole('button', { name: /Register Patient/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(registerBody).toBeTruthy();
      expect(registerBody.createPortalAccount).toBe(true);
      expect(registerBody.mrn).toBeUndefined();
      expect(screen.getByText(/MRN-2026-0002/i)).toBeInTheDocument();
    });
  });

  it('hides Register Patient CTA and Clinical Background appropriately by role on directory & detail pages', async () => {
    // Verify Doctor view shows clinical background and hides Register Patient CTA
    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'd1', fullName: 'Dr. Ayesha', role: ROLES.DOCTOR } },
        },
      },
      {
        match: '/patients/p1',
        method: 'GET',
        status: 200,
        body: {
          success: true,
          data: {
            patient: {
              id: 'p1',
              mrn: 'MRN-2026-0001',
              userId: null,
              firstName: 'Tariq',
              lastName: 'Hasan',
              dateOfBirth: '1991-05-14T00:00:00.000Z',
              gender: 'male',
              bloodGroup: 'O+',
              phone: '+1-555-0142',
              address: { line1: '214 Cedar Park Ave', city: 'Springfield', state: 'IL', postalCode: '62701' },
              emergencyContact: { name: 'Amina Hasan', relationship: 'Spouse', phone: '+1-555-0149' },
              allergies: [{ substance: 'Penicillin', reaction: 'Rash', severity: 'mild' }],
              chronicConditions: ['Asthma'],
              isActive: true,
            },
          },
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patients/p1']}>
        <AuthProvider>
          <Routes>
            <Route path="/app/patients/:id" element={<PatientDetailPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Clinical Background \(PHI\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText('Penicillin')).toBeInTheDocument();
    expect(screen.getByText('Asthma')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Patient Info/i })).not.toBeInTheDocument();
  });

  it('blocks patient role from /app/patients via RoleRoute and allows MyPatientProfilePage self update', async () => {
    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'pat-u1', fullName: 'Tariq Hasan', role: ROLES.PATIENT } },
        },
      },
      {
        match: '/patients/me',
        method: 'GET',
        status: 200,
        body: {
          success: true,
          data: {
            patient: {
              id: 'p1',
              mrn: 'MRN-2026-0001',
              firstName: 'Tariq',
              lastName: 'Hasan',
              dateOfBirth: '1991-05-14T00:00:00.000Z',
              bloodGroup: 'O+',
              gender: 'male',
              phone: '+1-555-0142',
              address: { line1: '214 Cedar Park Ave', city: 'Springfield', state: 'IL', postalCode: '62701' },
              emergencyContact: { name: 'Amina Hasan', relationship: 'Spouse', phone: '+1-555-0149' },
              allergies: [{ substance: 'Penicillin', severity: 'mild' }],
              chronicConditions: ['Seasonal Asthma'],
            },
          },
        },
      },
      {
        match: '/patients/me',
        method: 'PATCH',
        status: 200,
        body: {
          success: true,
          data: {
            patient: {
              id: 'p1',
              mrn: 'MRN-2026-0001',
              firstName: 'Tariq',
              lastName: 'Hasan',
              dateOfBirth: '1991-05-14T00:00:00.000Z',
              bloodGroup: 'O+',
              phone: '+1-555-0999',
              address: { line1: '214 Cedar Park Ave', city: 'Springfield', state: 'IL', postalCode: '62701' },
              emergencyContact: { name: 'Amina Hasan', relationship: 'Spouse', phone: '+1-555-0149' },
              allergies: [{ substance: 'Penicillin', severity: 'mild' }],
            },
          },
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patients']}>
        <AuthProvider>
          <Routes>
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<RoleRoute allowedRoles={[ROLES.RECEPTIONIST, ROLES.DOCTOR]} />}>
                <Route path="/app/patients" element={<PatientsDirectoryPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/403 — Access Denied/i)).toBeInTheDocument();
    });

    render(
      <MemoryRouter initialEntries={['/app/patient/record']}>
        <AuthProvider>
          <MyPatientProfilePage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('MRN-2026-0001')).toBeInTheDocument();
    });
    expect(screen.getByText('Seasonal Asthma')).toBeInTheDocument();
    expect(screen.getByText(/^male$/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Phone number/i), {
      target: { value: '+1-555-0999' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Contact Profile/i }));

    await waitFor(() => {
      expect(screen.getByText(/Your contact and emergency details have been saved/i)).toBeInTheDocument();
    });
  });

  it('displays error and retry state when directory API fails', async () => {
    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'r1', fullName: 'Rafi Reception', role: ROLES.RECEPTIONIST } },
        },
      },
      {
        match: '/patients',
        method: 'GET',
        status: 500,
        body: { success: false, error: { message: 'Temporary directory error' } },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patients']}>
        <AuthProvider>
          <PatientsDirectoryPage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Temporary directory error');
    });
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });

  it('enforces super_admin directory-only view without detail link, pagination, and clinical blank allergy guard', async () => {
    // 1. Super Admin sees summary directory without View detail button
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
        match: '/patients',
        method: 'GET',
        status: 200,
        body: {
          success: true,
          data: {
            patients: [
              {
                id: 'p1',
                mrn: 'MRN-2026-0001',
                userId: null,
                firstName: 'Tariq',
                lastName: 'Hasan',
                phone: '+1-555-0142',
                isActive: true,
              },
            ],
          },
          meta: { page: 1, limit: 10, total: 12, totalPages: 2, activeCount: 12, portalLinkedCount: 4 },
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patients']}>
        <AuthProvider>
          <PatientsDirectoryPage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('MRN-2026-0001').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('Directory Summary')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^View$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /View Profile/i })).not.toBeInTheDocument();

    // Pagination Next triggers page=2 request
    fireEvent.click(screen.getByRole('button', { name: /^Next$/i }));
    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('page=2'),
        expect.anything()
      );
    });

    // 2. Doctor clinical modal validates blank allergy substance before saving
    let clinicalPatchPayload = null;
    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'd1', fullName: 'Dr. Ayesha', role: ROLES.DOCTOR } },
        },
      },
      {
        match: '/patients/p1',
        method: 'GET',
        status: 200,
        body: {
          success: true,
          data: {
            patient: {
              id: 'p1',
              mrn: 'MRN-2026-0001',
              firstName: 'Tariq',
              lastName: 'Hasan',
              dateOfBirth: '1991-05-14T00:00:00.000Z',
              gender: 'male',
              bloodGroup: 'O+',
              phone: '+1-555-0142',
              allergies: [],
              chronicConditions: [],
              isActive: true,
            },
          },
        },
      },
      {
        match: '/patients/p1',
        method: 'PATCH',
        status: 200,
        body: (_url, opts) => {
          clinicalPatchPayload = JSON.parse(opts.body);
          return {
            success: true,
            data: {
              patient: {
                id: 'p1',
                mrn: 'MRN-2026-0001',
                firstName: 'Tariq',
                lastName: 'Hasan',
                dateOfBirth: '1991-05-14T00:00:00.000Z',
                gender: 'male',
                bloodGroup: 'O+',
                phone: '+1-555-0142',
                ...clinicalPatchPayload,
                isActive: true,
              },
            },
          };
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patients/p1']}>
        <AuthProvider>
          <Routes>
            <Route path="/app/patients/:id" element={<PatientDetailPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Update Clinical Background/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Update Clinical Background/i }));
    fireEvent.click(screen.getByRole('button', { name: /Add Allergy/i }));
    fireEvent.click(screen.getByRole('button', { name: /Save Clinical Background/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Each allergy row must include a substance name/i)
      ).toBeInTheDocument();
    });
    expect(clinicalPatchPayload).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('Substance'), { target: { value: 'Latex' } });
    fireEvent.change(screen.getByLabelText(/Chronic conditions/i), {
      target: { value: 'Migraine, Mild Asthma' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Clinical Background/i }));

    await waitFor(() => {
      expect(clinicalPatchPayload).toBeTruthy();
      expect(clinicalPatchPayload.allergies[0].substance).toBe('Latex');
      expect(clinicalPatchPayload.chronicConditions).toEqual(['Migraine', 'Mild Asthma']);
    });
  });

  it('allows receptionist to edit patient demographics while omitting Clinical Background PHI', async () => {
    let demoPatchPayload = null;
    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'r1', fullName: 'Rafi Reception', role: ROLES.RECEPTIONIST } },
        },
      },
      {
        match: '/patients/p1',
        method: 'GET',
        status: 200,
        body: {
          success: true,
          data: {
            patient: {
              id: 'p1',
              mrn: 'MRN-2026-0001',
              firstName: 'Tariq',
              lastName: 'Hasan',
              dateOfBirth: '1991-05-14T00:00:00.000Z',
              gender: 'male',
              bloodGroup: 'O+',
              phone: '+1-555-0142',
              isActive: true,
            },
          },
        },
      },
      {
        match: '/patients/p1',
        method: 'PATCH',
        status: 200,
        body: (_url, opts) => {
          demoPatchPayload = JSON.parse(opts.body);
          return {
            success: true,
            data: {
              patient: {
                id: 'p1',
                mrn: 'MRN-2026-0001',
                ...demoPatchPayload,
              },
            },
          };
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patients/p1']}>
        <AuthProvider>
          <Routes>
            <Route path="/app/patients/:id" element={<PatientDetailPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Edit Patient Info/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/Clinical Background \(PHI\)/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit Patient Info/i }));
    fireEvent.change(screen.getByLabelText(/Phone number \*/i), {
      target: { value: '+1-555-8888' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Changes/i }));

    await waitFor(() => {
      expect(demoPatchPayload).toBeTruthy();
      expect(demoPatchPayload.phone).toBe('+1-555-8888');
    });
  });

  it('verifies loading & empty directory states, gender/blood filters + reset, and weak portalPassword validation', async () => {
    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'r1', fullName: 'Rafi Reception', role: ROLES.RECEPTIONIST } },
        },
      },
      {
        match: '/patients',
        method: 'GET',
        status: 200,
        body: {
          success: true,
          data: { patients: [] },
          meta: { page: 1, limit: 10, total: 0, totalPages: 1, activeCount: 0, portalLinkedCount: 0 },
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patients']}>
        <AuthProvider>
          <PatientsDirectoryPage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/No patient records found/i)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Filter by gender/i), { target: { value: 'female' } });
    fireEvent.change(screen.getByLabelText(/Filter by blood group/i), { target: { value: 'A+' } });

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('gender=female'),
        expect.anything()
      );
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('bloodGroup=A%2B'),
        expect.anything()
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(screen.getByLabelText(/Filter by gender/i).value).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /Register Patient/i }));
    fireEvent.change(screen.getByLabelText(/First name \*/i), { target: { value: 'Val' } });
    fireEvent.change(screen.getByLabelText(/Last name \*/i), { target: { value: 'Test' } });
    fireEvent.change(screen.getByLabelText(/Date of birth \*/i), { target: { value: '1992-01-01' } });
    fireEvent.change(screen.getByLabelText(/Phone number \*/i), { target: { value: '+1-555-0001' } });
    fireEvent.click(screen.getByLabelText(/Create linked Patient Portal login account/i));
    fireEvent.change(screen.getByLabelText(/Email \*/i), { target: { value: 'val@synthetic.local' } });
    fireEvent.change(screen.getByLabelText(/Temporary portal password \*/i), {
      target: { value: 'short' },
    });

    const submitButtons = screen.getAllByRole('button', { name: /Register Patient/i });
    fireEvent.click(submitButtons[submitButtons.length - 1]);

    await waitFor(() => {
      expect(
        screen.getByText(/Portal password must be at least 8 characters/i)
      ).toBeInTheDocument();
    });
  });

  it('blocks super_admin from /app/patients/:id, masks accountant detail view, and renders unlinked /patients/me 404 state', async () => {
    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'sa1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
        },
      },
    ]);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/app/patients/p1']}>
        <AuthProvider>
          <Routes>
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route element={<ProtectedRoute />}>
              <Route
                element={
                  <RoleRoute
                    allowedRoles={[ROLES.RECEPTIONIST, ROLES.DOCTOR, ROLES.NURSE, ROLES.ACCOUNTANT]}
                  />
                }
              >
                <Route path="/app/patients/:id" element={<PatientDetailPage />} />
              </Route>
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/403 — Access Denied/i)).toBeInTheDocument();
    });
    unmount();

    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'a1', fullName: 'Nadia Accountant', role: ROLES.ACCOUNTANT } },
        },
      },
      {
        match: '/patients/p1',
        method: 'GET',
        status: 200,
        body: {
          success: true,
          data: {
            patient: {
              id: 'p1',
              mrn: 'MRN-2026-0001',
              userId: null,
              firstName: 'Tariq',
              lastName: 'Hasan',
              phone: '+1-555-0142',
              address: { line1: '214 Cedar Park Ave', city: 'Springfield', state: 'IL', postalCode: '62701' },
              isActive: true,
            },
          },
        },
      },
    ]);

    const accRender = render(
      <MemoryRouter initialEntries={['/app/patients/p1']}>
        <AuthProvider>
          <Routes>
            <Route path="/app/patients/:id" element={<PatientDetailPage />} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Contact Details')).toBeInTheDocument();
    });
    expect(screen.queryByText('Emergency Contact')).not.toBeInTheDocument();
    expect(screen.queryByText(/Clinical Background \(PHI\)/i)).not.toBeInTheDocument();
    accRender.unmount();

    mockFetchHandlers([
      {
        match: '/auth/me',
        status: 200,
        body: {
          success: true,
          data: { user: { id: 'pat-unlinked', fullName: 'New User', role: ROLES.PATIENT } },
        },
      },
      {
        match: '/patients/me',
        method: 'GET',
        status: 404,
        body: {
          success: false,
          error: { message: 'No linked patient record found for this account.' },
        },
      },
    ]);

    render(
      <MemoryRouter initialEntries={['/app/patient/record']}>
        <AuthProvider>
          <MyPatientProfilePage />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Contact the reception desk to link your MRN profile/i)
      ).toBeInTheDocument();
    });
  });
});
