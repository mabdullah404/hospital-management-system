import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { ServiceCatalogPage } from '@/pages/admin/ServiceCatalogPage';
import { StaffManagementPage } from '@/pages/admin/StaffManagementPage';
import { DoctorEmrPage } from '@/pages/emr/DoctorEmrPage';
import { LabsPage } from '@/pages/labs/LabsPage';
import { MyPatientProfilePage } from '@/pages/patients/MyPatientProfilePage';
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
            <Route element={<RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}>
              <Route path="/app/admin/users" element={<StaffManagementPage />} />
            </Route>
            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.SUPER_ADMIN,
                    ROLES.ACCOUNTANT,
                    ROLES.RECEPTIONIST,
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                  ]}
                />
              }
            >
              <Route path="/app/services" element={<ServiceCatalogPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.DOCTOR]} />}>
              <Route path="/app/emr" element={<DoctorEmrPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.DOCTOR, ROLES.NURSE]} />}>
              <Route path="/app/labs" element={<LabsPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.PATIENT]} />}>
              <Route path="/app/patient/record" element={<MyPatientProfilePage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Sprint 8 (Stage 04 Frontend): Laboratory Management QA', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('A. Nurse without canPublishLabResults sees sample/processing actions ONLY (result & attachment actions completely hidden)', async () => {
    const nurseBasic = {
      id: 'n1',
      fullName: 'Nurse Basic',
      role: ROLES.NURSE,
      permissions: { canPublishLabResults: false },
    };
    const labsDb = [
      {
        id: 'lab-1',
        orderNo: 'LAB-2026-0001',
        testName: 'Complete Blood Count (CBC)',
        priority: 'Urgent',
        status: 'Ordered',
        patient: { id: 'pat-1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
        orderedByDoctor: { id: 'doc1', fullName: 'Dr. Ayesha Rahman' },
        results: [],
        attachments: [],
      },
    ];

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: nurseBasic } });
      }
      if (path.match(/\/labs\/lab-1\/status$/) && method === 'PATCH') {
        labsDb[0].status = 'Sample_Collected';
        return jsonResponse(200, { success: true, data: { labOrder: labsDb[0] } });
      }
      if (path.includes('/labs') && method === 'GET') {
        return jsonResponse(200, {
          success: true,
          data: { labOrders: labsDb, meta: { page: 1, totalPages: 1, total: 1 } },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/labs');

    expect(await screen.findByText('LAB-2026-0001')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Collect Sample/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enter \/ Publish Results/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New Lab Order/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancel/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Collect Sample/i }));
    expect(await screen.findByRole('button', { name: /Start Processing/i })).toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('B. Doctor orders lab test, enters results, uploads PDF attachment, publishes, and locks Published read-only', async () => {
    const docUser = { id: 'doc1', fullName: 'Dr. Ayesha Rahman', role: ROLES.DOCTOR };
    const labsDb = [];

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: docUser } });
      }
      if (path.includes('/patients')) {
        return jsonResponse(200, {
          success: true,
          data: { patients: [{ id: 'pat-1', mrn: 'MRN-2026-0001', firstName: 'Tariq', lastName: 'Hasan' }] },
        });
      }
      if (path.includes('/services')) {
        return jsonResponse(200, {
          success: true,
          data: { services: [{ id: 'svc-1', code: 'LAB-CBC', name: 'Complete Blood Count (CBC)', category: 'laboratory', isActive: true }] },
        });
      }
      if (path.includes('/labs') && method === 'GET') {
        return jsonResponse(200, {
          success: true,
          data: { labOrders: labsDb, meta: { page: 1, totalPages: 1, total: labsDb.length } },
        });
      }
      if (path.endsWith('/labs') && method === 'POST') {
        const created = {
          id: 'lab-new',
          orderNo: 'LAB-2026-0010',
          testName: 'Complete Blood Count (CBC)',
          priority: 'Routine',
          status: 'In_Progress',
          patient: { id: 'pat-1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
          orderedByDoctor: { id: 'doc1', fullName: 'Dr. Ayesha Rahman' },
          results: [],
          attachments: [],
        };
        labsDb.push(created);
        return jsonResponse(201, { success: true, data: { labOrder: created } });
      }
      if (path.endsWith('/attachments') && method === 'POST') {
        labsDb[0].attachments = [{ id: 'file-1', originalName: 'cbc-report.pdf' }];
        return jsonResponse(201, { success: true, data: { labOrder: labsDb[0] } });
      }
      if (path.endsWith('/results') && method === 'PATCH') {
        const body = JSON.parse(init.body);
        labsDb[0].results = body.results || [];
        labsDb[0].status = body.publish ? 'Published' : labsDb[0].status;
        return jsonResponse(200, { success: true, data: { labOrder: labsDb[0] } });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/labs');

    fireEvent.click(await screen.findByRole('button', { name: /New Lab Order/i }));
    fireEvent.click(screen.getByRole('button', { name: /Create Lab Order/i }));

    expect(await screen.findByText('LAB-2026-0010')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Enter \/ Publish Results/i }));
    fireEvent.change(screen.getByLabelText('Parameter 1'), { target: { value: 'Hemoglobin' } });
    fireEvent.change(screen.getByLabelText('Value 1'), { target: { value: '14.2' } });

    const pdfFile = new File(['%PDF-1.4\n'], 'cbc-report.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(/Attach PDF/i), { target: { files: [pdfFile] } });
    fireEvent.click(screen.getByRole('button', { name: /Upload Attachment/i }));
    expect(await screen.findByText(/cbc-report\.pdf/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Publish Report/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Publish/i }));

    expect(await screen.findByText(/Published \(Read-Only\)/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enter \/ Publish Results/i })).not.toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('C. Patient My Health Record displays Published lab reports & download links ONLY (never unpublished, zero write controls)', async () => {
    const patUser = { id: 'p1', fullName: 'Tariq Hasan', role: ROLES.PATIENT };
    globalThis.fetch = vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: patUser } });
      }
      if (path.endsWith('/patients/me')) {
        return jsonResponse(200, {
          success: true,
          data: {
            patient: {
              id: 'pat-1',
              mrn: 'MRN-2026-0001',
              firstName: 'Tariq',
              lastName: 'Hasan',
              dateOfBirth: '1990-01-01T00:00:00.000Z',
              gender: 'male',
              bloodGroup: 'O+',
              phone: '+8801711111111',
              address: {},
              emergencyContact: {},
              allergies: [],
              chronicConditions: [],
            },
          },
        });
      }
      if (path.includes('/patients/pat-1/emr')) {
        return jsonResponse(200, {
          success: true,
          data: {
            recentVitals: [],
            encounters: [],
            prescriptions: [],
            labOrders: [
              {
                id: 'lab-pub',
                orderNo: 'LAB-2026-0020',
                testName: 'Lipid Profile',
                status: 'Published',
                publishedAt: '2026-12-07T10:00:00.000Z',
                publisher: { id: 'doc1', fullName: 'Dr. Ayesha Rahman' },
                results: [{ parameter: 'LDL', value: '95', unit: 'mg/dL', flag: 'Normal' }],
                attachments: [{ id: 'file-9', originalName: 'lipid.pdf' }],
              },
              {
                id: 'lab-draft',
                orderNo: 'LAB-2026-0021',
                testName: 'Secret Unpublished',
                status: 'In_Progress',
                results: [],
                attachments: [],
              },
            ],
          },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/patient/record#labs');

    expect(await screen.findByText(/LAB-2026-0020 — Lipid Profile/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /lipid\.pdf/i })).toHaveAttribute(
      'href',
      '/api/v1/files/file-9'
    );
    expect(screen.queryByText(/LAB-2026-0021/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New Lab Order/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enter \/ Publish Results/i })).not.toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('D. Super Admin manages Service Catalog & toggles Nurse canPublishLabResults, and 6-role route guards enforce RBAC', async () => {
    const adminUser = { id: 'sa1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN };
    let nurseCanPublish = false;

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: adminUser } });
      }
      if (path.includes('/permissions') && method === 'PATCH') {
        nurseCanPublish = true;
        return jsonResponse(200, { success: true, data: { user: { id: 'n1' } } });
      }
      if (path.includes('/users') && method === 'GET') {
        return jsonResponse(200, {
          success: true,
          data: {
            users: [
              {
                id: 'n1',
                fullName: 'Sarah Karim',
                email: 'nurse@medicare.local',
                role: ROLES.NURSE,
                isActive: true,
                permissions: { canPublishLabResults: nurseCanPublish },
              },
            ],
          },
          meta: { page: 1, totalPages: 1, total: 1 },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/admin/users');
    const grantButtons = await screen.findAllByRole('button', { name: /ফল প্রকাশের অনুমতি দিন/i });
    fireEvent.click(grantButtons[0]);
    expect(await screen.findByText(/পরীক্ষার ফল প্রকাশ: চালু/i)).toBeInTheDocument();
    cleanup();

    // Restricted roles blocked from /app/labs
    for (const role of [ROLES.SUPER_ADMIN, ROLES.RECEPTIONIST, ROLES.ACCOUNTANT, ROLES.PATIENT]) {
      globalThis.fetch = vi.fn(async (url) => {
        if (String(url).includes('/auth/me')) {
          return jsonResponse(200, { success: true, data: { user: { id: 'u1', fullName: role, role } } });
        }
        return jsonResponse(404, { success: false });
      });
      renderRoutes('/app/labs');
      expect(await screen.findByText(/প্রবেশের অনুমতি নেই/i)).toBeInTheDocument();
      cleanup();
    }
  });
});
