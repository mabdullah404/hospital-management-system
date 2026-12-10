import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { getSidebarItemsForRole, ROLES } from '@/utils/roles';
import { DoctorEmrPage } from '@/pages/emr/DoctorEmrPage';
import { MyPatientProfilePage } from '@/pages/patients/MyPatientProfilePage';
import { PrescriptionsPage } from '@/pages/prescriptions/PrescriptionsPage';
import { RoleDashboardShellPage } from '@/pages/RoleDashboardShellPage';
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
            <Route element={<RoleRoute allowedRoles={[ROLES.DOCTOR]} />}>
              <Route path="/app/doctor" element={<RoleDashboardShellPage />} />
              <Route path="/app/emr" element={<DoctorEmrPage />} />
              <Route path="/app/prescriptions" element={<PrescriptionsPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.NURSE]} />}>
              <Route path="/app/nurse" element={<RoleDashboardShellPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}>
              <Route path="/app/admin" element={<RoleDashboardShellPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.RECEPTIONIST]} />}>
              <Route path="/app/receptionist" element={<RoleDashboardShellPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.ACCOUNTANT]} />}>
              <Route path="/app/accountant" element={<RoleDashboardShellPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={[ROLES.PATIENT]} />}>
              <Route path="/app/patient" element={<RoleDashboardShellPage />} />
              <Route path="/app/patient/record" element={<MyPatientProfilePage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Sprint 7 (Stage 04 Frontend): Prescription Management QA', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('A. Doctor creates Draft prescription with medication row validation, edits Draft, finalizes, and locks Finalized read-only', async () => {
    const docUser = { id: 'doc1', fullName: 'Dr. Ayesha Rahman', role: ROLES.DOCTOR };
    const createdPayloads = [];
    const updatedPayloads = [];

    const prescriptionsDb = [
      {
        id: 'rx-other-draft',
        prescriptionNo: 'RX-2026-0099',
        encounterId: 'enc-1',
        encounter: { id: 'enc-1', encounterNo: 'ENC-2026-0001', status: 'Finalized' },
        patientId: 'pat-1',
        patient: { id: 'pat-1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
        doctorId: 'doc2',
        doctor: { id: 'doc2', fullName: 'Dr. Imran Hossain' },
        medications: [
          {
            name: 'OtherDocMed',
            dosage: '10 mg',
            frequency: 'OD',
            duration: '7 days',
            route: 'Oral',
            instructions: '',
          },
        ],
        notes: '',
        status: 'Draft',
        createdAt: '2026-12-07T08:00:00.000Z',
      },
    ];

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();

      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: docUser } });
      }
      if (path.includes('/patients')) {
        return jsonResponse(200, {
          success: true,
          data: {
            patients: [{ id: 'pat-1', mrn: 'MRN-2026-0001', firstName: 'Tariq', lastName: 'Hasan' }],
          },
        });
      }
      if (path.includes('/encounters')) {
        return jsonResponse(200, {
          success: true,
          data: {
            encounters: [
              {
                id: 'enc-1',
                encounterNo: 'ENC-2026-0001',
                patientId: 'pat-1',
                doctorId: 'doc1',
                status: 'Finalized',
                chiefComplaint: 'Elevated BP',
              },
              {
                id: 'enc-other-draft',
                encounterNo: 'ENC-2026-0002',
                patientId: 'pat-1',
                doctorId: 'doc2',
                status: 'Draft',
                chiefComplaint: 'Other Doctor Draft Encounter',
              },
            ],
          },
        });
      }
      if (path.match(/\/prescriptions\/[^/]+\/finalize$/) && method === 'PATCH') {
        const target = prescriptionsDb.find((p) => p.id === 'rx-new');
        target.status = 'Finalized';
        target.finalizedAt = '2026-12-07T11:30:00.000Z';
        return jsonResponse(200, { success: true, data: { prescription: target } });
      }
      if (path.match(/\/prescriptions\/[^/]+$/) && method === 'PATCH') {
        const body = JSON.parse(init.body);
        updatedPayloads.push(body);
        const target = prescriptionsDb.find((p) => p.id === 'rx-new');
        target.medications = body.medications;
        target.notes = body.notes;
        return jsonResponse(200, { success: true, data: { prescription: target } });
      }
      if (path.includes('/prescriptions') && method === 'GET') {
        return jsonResponse(200, {
          success: true,
          data: {
            prescriptions: prescriptionsDb,
            meta: { page: 1, totalPages: 1, total: prescriptionsDb.length },
          },
        });
      }
      if (path.includes('/prescriptions') && method === 'POST') {
        const body = JSON.parse(init.body);
        createdPayloads.push(body);
        const created = {
          id: 'rx-new',
          prescriptionNo: 'RX-2026-0100',
          encounterId: body.encounterId,
          encounter: { id: 'enc-1', encounterNo: 'ENC-2026-0001', status: 'Finalized' },
          patientId: 'pat-1',
          patient: { id: 'pat-1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
          doctorId: 'doc1',
          doctor: { id: 'doc1', fullName: 'Dr. Ayesha Rahman' },
          medications: body.medications,
          notes: body.notes || '',
          status: 'Draft',
          createdAt: '2026-12-07T11:00:00.000Z',
        };
        prescriptionsDb.unshift(created);
        return jsonResponse(201, { success: true, data: { prescription: created } });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/prescriptions');

    // Other doctor's Draft is visible in list ONLY as read-only (no Edit/Finalize buttons)
    expect(await screen.findByText('RX-2026-0099')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Draft/i })).not.toBeInTheDocument();

    // Open New Prescription modal
    fireEvent.click(screen.getByRole('button', { name: /New Prescription/i }));
    // Other doctor's Draft encounter must NOT be offered as eligible
    expect(screen.queryByText(/Other Doctor Draft Encounter/i)).not.toBeInTheDocument();

    // Test add/remove medication row and validation error on empty submit
    fireEvent.click(screen.getByRole('button', { name: /Add Medication/i }));
    expect(screen.getByText('Medication #2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Remove medication 2/i }));
    expect(screen.queryByText('Medication #2')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));
    expect(await screen.findByText(/Medication #1: name is required/i)).toBeInTheDocument();

    // Fill valid medication fields & save Draft
    fireEvent.change(screen.getByLabelText('Medication Name'), { target: { value: 'Amlodipine' } });
    fireEvent.change(screen.getByLabelText('Dosage'), { target: { value: '5 mg' } });
    fireEvent.change(screen.getByLabelText('Frequency'), { target: { value: 'Once daily' } });
    fireEvent.change(screen.getByLabelText('Duration'), { target: { value: '14 days' } });
    fireEvent.change(screen.getByLabelText(/General Prescription Notes/i), {
      target: { value: 'Monitor BP' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));

    expect(await screen.findByText('RX-2026-0100')).toBeInTheDocument();
    expect(createdPayloads).toHaveLength(1);
    expect(createdPayloads[0]).not.toHaveProperty('doctorId');
    expect(createdPayloads[0]).not.toHaveProperty('patientId');
    expect(createdPayloads[0]).not.toHaveProperty('prescriptionNo');
    expect(createdPayloads[0]).not.toHaveProperty('status');
    expect(createdPayloads[0].medications[0]).not.toHaveProperty('quantityDispensed');

    // Edit own Draft
    fireEvent.click(screen.getByRole('button', { name: /Edit Draft/i }));
    fireEvent.change(screen.getByLabelText(/General Prescription Notes/i), {
      target: { value: 'Updated BP guidance' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));
    await waitFor(() => expect(updatedPayloads).toHaveLength(1));
    expect(updatedPayloads[0].notes).toBe('Updated BP guidance');

    // Finalize own Draft
    fireEvent.click(screen.getByRole('button', { name: /^Finalize$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Finalize/i }));
    expect(await screen.findByText(/Finalized \(Read-Only\)/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Draft/i })).not.toBeInTheDocument();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('B. integrates Prescriptions into Doctor EMR workspace (TD-03)', async () => {
    const docUser = { id: 'doc1', fullName: 'Dr. Ayesha Rahman', role: ROLES.DOCTOR };
    globalThis.fetch = vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: docUser } });
      }
      if (path.includes('/appointments')) {
        return jsonResponse(200, { success: true, data: { appointments: [] }, meta: { totalPages: 1 } });
      }
      if (path.includes('/patients/pat-1/emr')) {
        return jsonResponse(200, {
          success: true,
          data: {
            patient: {
              id: 'pat-1',
              mrn: 'MRN-2026-0001',
              fullName: 'Tariq Hasan',
              gender: 'male',
              bloodGroup: 'O+',
              allergies: [],
              chronicConditions: [],
            },
            recentVitals: [],
            encounters: [
              {
                id: 'enc-1',
                encounterNo: 'ENC-2026-0001',
                doctorId: 'doc1',
                status: 'Finalized',
                chiefComplaint: 'Checkup',
                clinicalNotes: 'Stable',
                diagnosis: 'Healthy',
                createdAt: '2026-12-07T09:00:00.000Z',
                finalizedAt: '2026-12-07T09:15:00.000Z',
              },
            ],
            prescriptions: [
              {
                id: 'rx-emr-1',
                prescriptionNo: 'RX-2026-0007',
                encounterId: 'enc-1',
                encounter: { id: 'enc-1', encounterNo: 'ENC-2026-0001', status: 'Finalized' },
                doctorId: 'doc1',
                doctor: { id: 'doc1', fullName: 'Dr. Ayesha Rahman' },
                status: 'Finalized',
                finalizedAt: '2026-12-07T09:20:00.000Z',
                medications: [
                  {
                    name: 'Vitamin D3',
                    dosage: '1000 IU',
                    frequency: 'Daily',
                    duration: '30 days',
                    route: 'Oral',
                  },
                ],
                notes: 'Take with meal',
              },
            ],
          },
        });
      }
      if (path.includes('/patients')) {
        return jsonResponse(200, {
          success: true,
          data: {
            patients: [{ id: 'pat-1', mrn: 'MRN-2026-0001', firstName: 'Tariq', lastName: 'Hasan' }],
          },
          meta: { totalPages: 1 },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/emr?patientId=pat-1');

    expect(await screen.findByText('RX-2026-0007')).toBeInTheDocument();
    expect(screen.getByText(/Vitamin D3/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New Prescription/i })).toBeEnabled();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('C. Patient My Health Record displays Finalized prescriptions only without write actions and preserves profile updates', async () => {
    const patUser = { id: 'pat-user-1', fullName: 'Tariq Hasan', role: ROLES.PATIENT };
    let profileUpdated = false;

    globalThis.fetch = vi.fn(async (url, init = {}) => {
      const path = String(url);
      const method = (init.method || 'GET').toUpperCase();
      if (path.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: patUser } });
      }
      if (path.endsWith('/patients/me') && method === 'GET') {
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
              address: { line1: 'Road 1', city: 'Dhaka', state: 'Dhaka', postalCode: '1207' },
              emergencyContact: { name: 'Sara', relationship: 'Spouse', phone: '+8801722222222' },
              allergies: [],
              chronicConditions: [],
            },
          },
        });
      }
      if (path.endsWith('/patients/me') && method === 'PATCH') {
        profileUpdated = true;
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
              address: { line1: 'Road 1', city: 'Dhaka', state: 'Dhaka', postalCode: '1207' },
              emergencyContact: { name: 'Sara', relationship: 'Spouse', phone: '+8801799999999' },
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
            prescriptions: [
              {
                id: 'rx-fin',
                prescriptionNo: 'RX-2026-0010',
                doctor: { id: 'doc1', fullName: 'Dr. Ayesha Rahman' },
                status: 'Finalized',
                finalizedAt: '2026-12-07T10:00:00.000Z',
                medications: [
                  {
                    name: 'Paracetamol',
                    dosage: '500 mg',
                    frequency: 'TDS',
                    duration: '5 days',
                    route: 'Oral',
                  },
                ],
                notes: 'After food',
              },
              {
                id: 'rx-draft-hidden',
                prescriptionNo: 'RX-2026-0011',
                status: 'Draft',
                medications: [{ name: 'HiddenDraftMed', dosage: '1mg', frequency: 'OD', duration: '1d', route: 'Oral' }],
              },
            ],
          },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/patient/record#prescriptions');

    expect(await screen.findByText('RX-2026-0010')).toBeInTheDocument();
    expect(screen.getByText(/Paracetamol/i)).toBeInTheDocument();
    expect(screen.queryByText('RX-2026-0011')).not.toBeInTheDocument();
    expect(screen.queryByText('HiddenDraftMed')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New Prescription/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Edit Draft/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Finalize/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /তথ্য সংরক্ষণ করুন/i }));
    await waitFor(() => expect(profileUpdated).toBe(true));
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('D. enforces 6-role RBAC on /app/prescriptions, sidebar links, and Module 7 dashboard card (Doctor & Patient only)', async () => {
    for (const role of [
      ROLES.SUPER_ADMIN,
      ROLES.RECEPTIONIST,
      ROLES.NURSE,
      ROLES.ACCOUNTANT,
      ROLES.PATIENT,
    ]) {
      globalThis.fetch = vi.fn(async (url) => {
        if (String(url).includes('/auth/me')) {
          return jsonResponse(200, { success: true, data: { user: { id: 'u1', fullName: role, role } } });
        }
        return jsonResponse(404, { success: false });
      });

      renderRoutes('/app/prescriptions');
      expect(await screen.findByText(/প্রবেশের অনুমতি নেই/i)).toBeInTheDocument();
      cleanup();
    }

    // Sidebar links check
    const docSidebar = getSidebarItemsForRole(ROLES.DOCTOR);
    const patSidebar = getSidebarItemsForRole(ROLES.PATIENT);
    const nurseSidebar = getSidebarItemsForRole(ROLES.NURSE);
    expect(docSidebar.find((i) => i.label === 'প্রেসক্রিপশন')?.to).toBe('/app/prescriptions');
    expect(patSidebar.find((i) => i.label === 'প্রেসক্রিপশন')?.to).toBe(
      '/app/patient/record#prescriptions'
    );
    expect(nurseSidebar.some((i) => i.label === 'প্রেসক্রিপশন')).toBe(false);

    // Module 7 Dashboard Card: ONLY Doctor and Patient
    for (const [role, path, expected] of [
      [ROLES.DOCTOR, '/app/doctor', true],
      [ROLES.PATIENT, '/app/patient', true],
      [ROLES.NURSE, '/app/nurse', false],
      [ROLES.SUPER_ADMIN, '/app/admin', false],
      [ROLES.RECEPTIONIST, '/app/receptionist', false],
      [ROLES.ACCOUNTANT, '/app/accountant', false],
    ]) {
      globalThis.fetch = vi.fn(async (url) => {
        const u = String(url);
        if (u.includes('/auth/me')) {
          return jsonResponse(200, { success: true, data: { user: { id: 'u1', fullName: role, role } } });
        }
        if (u.includes('/protected/')) {
          return jsonResponse(200, { success: true, data: { message: 'Verified' } });
        }
        return jsonResponse(404, { success: false });
      });
      renderRoutes(path);
      await screen.findByText(/আপনার কাজের মডিউল/i);
      if (expected) {
        if (role === ROLES.DOCTOR) {
          expect(screen.getByRole('link', { name: /প্রেসক্রিপশন খুলুন/i })).toBeInTheDocument();
        } else {
          expect(screen.getByRole('link', { name: /স্বাস্থ্য নথি খুলুন/i })).toBeInTheDocument();
        }
      } else {
        expect(screen.queryByRole('link', { name: /প্রেসক্রিপশন খুলুন/i })).not.toBeInTheDocument();
      }
      cleanup();
    }
  });

  it('E. validates instructions/notes length, quantity bounds, 20-row limit, Create & Finalize payload, filters, and API error state', async () => {
    const docUser = { id: 'doc1', fullName: 'Dr. Ayesha Rahman', role: ROLES.DOCTOR };
    const createdPayloads = [];
    let failGet = true;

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
      if (path.includes('/encounters')) {
        return jsonResponse(200, {
          success: true,
          data: {
            encounters: [
              { id: 'enc-1', encounterNo: 'ENC-2026-0001', doctorId: 'doc1', status: 'Finalized', chiefComplaint: 'Checkup' },
            ],
          },
        });
      }
      if (path.includes('/prescriptions') && method === 'GET') {
        if (failGet) {
          failGet = false;
          return jsonResponse(500, { success: false, error: { message: 'Prescriptions service unavailable' } });
        }
        return jsonResponse(200, {
          success: true,
          data: { prescriptions: [], meta: { page: 1, totalPages: 1, total: 0 } },
        });
      }
      if (path.includes('/prescriptions') && method === 'POST') {
        const body = JSON.parse(init.body);
        createdPayloads.push(body);
        return jsonResponse(201, {
          success: true,
          data: {
            prescription: {
              id: 'rx-imm',
              prescriptionNo: 'RX-2026-0200',
              encounterId: body.encounterId,
              patientId: 'pat-1',
              doctorId: 'doc1',
              doctor: { id: 'doc1', fullName: 'Dr. Ayesha Rahman' },
              medications: body.medications,
              notes: body.notes || '',
              status: 'Finalized',
              finalizedAt: '2026-12-07T12:00:00.000Z',
            },
          },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/prescriptions');

    // Error state surfaced on initial 500, then filter change reloads to empty state
    expect(await screen.findByText(/Prescriptions service unavailable/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'Finalized' } });
    expect(await screen.findByText(/No prescriptions match your current filters/i)).toBeInTheDocument();

    // Open New Prescription and verify length/quantity/20-row limits + immediate Create & Finalize
    fireEvent.click(screen.getByRole('button', { name: /New Prescription/i }));
    fireEvent.change(screen.getByLabelText('Medication Name'), { target: { value: 'Metformin' } });
    fireEvent.change(screen.getByLabelText('Dosage'), { target: { value: '500 mg' } });
    fireEvent.change(screen.getByLabelText('Frequency'), { target: { value: 'Twice daily' } });
    fireEvent.change(screen.getByLabelText('Duration'), { target: { value: '30 days' } });

    // Invalid quantityPrescribed (0)
    fireEvent.change(screen.getByLabelText(/Qty Prescribed/i), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));
    expect(await screen.findByText(/integer between 1 and 10000/i)).toBeInTheDocument();

    // Instructions > 500 chars
    fireEvent.change(screen.getByLabelText(/Qty Prescribed/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/Instructions/i), { target: { value: 'a'.repeat(501) } });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));
    expect(await screen.findByText(/instructions cannot exceed 500 characters/i)).toBeInTheDocument();

    // Notes > 1000 chars
    fireEvent.change(screen.getByLabelText(/Instructions/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/General Prescription Notes/i), { target: { value: 'b'.repeat(1001) } });
    fireEvent.click(screen.getByRole('button', { name: /Save as Draft/i }));
    expect(await screen.findByText(/notes cannot exceed 1000 characters/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/General Prescription Notes/i), { target: { value: '' } });

    // Add up to 20 rows -> Add Medication disables at 20
    const addBtn = screen.getByRole('button', { name: /Add Medication/i });
    for (let i = 0; i < 19; i += 1) {
      fireEvent.click(addBtn);
    }
    expect(screen.getByText('Medications (20/20)')).toBeInTheDocument();
    expect(addBtn).toBeDisabled();

    // Remove back to 1 row and test immediate Create & Finalize
    for (let i = 20; i >= 2; i -= 1) {
      fireEvent.click(screen.getByRole('button', { name: `Remove medication ${i}` }));
    }
    expect(screen.getByText('Medications (1/20)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Create & Finalize/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Finalize/i }));

    await waitFor(() => expect(createdPayloads).toHaveLength(1));
    expect(createdPayloads[0].finalize).toBe(true);
    expect(createdPayloads[0].medications[0]).not.toHaveProperty('quantityPrescribed');
    expect(createdPayloads[0].medications[0]).not.toHaveProperty('instructions');
    expect(createdPayloads[0]).not.toHaveProperty('notes');
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
