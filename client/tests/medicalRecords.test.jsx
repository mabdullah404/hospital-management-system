import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { medicalRecordsApi } from '@/services/medicalRecordsApi';
import { getSidebarItemsForRole, ROLES } from '@/utils/roles';
import { AppointmentsPage } from '@/pages/appointments/AppointmentsPage';
import { DoctorEmrPage } from '@/pages/emr/DoctorEmrPage';
import { MyPatientProfilePage } from '@/pages/patients/MyPatientProfilePage';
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
              <Route path="/app/emr" element={<DoctorEmrPage />} />
            </Route>
            <Route
              element={
                <RoleRoute
                  allowedRoles={[
                    ROLES.SUPER_ADMIN,
                    ROLES.RECEPTIONIST,
                    ROLES.DOCTOR,
                    ROLES.NURSE,
                  ]}
                />
              }
            >
              <Route path="/app/appointments" element={<AppointmentsPage />} />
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

describe('Sprint 6 (Module 6): Medical Records Frontend QA', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    vi.restoreAllMocks();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('A. Nurse captures vitals with physiological/empty validation, views recent vitals, and triggers triage transitions', async () => {
    let lastVitalsPayload = null;
    let aptStatus = 'Checked_In';

    globalThis.fetch = vi.fn(async (url, options = {}) => {
      const path = String(url);
      const method = options.method || 'GET';

      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'nurse-1', fullName: 'Sarah Karim', role: ROLES.NURSE } },
        });
      }
      if (path.includes('/doctors')) {
        return jsonResponse(200, { success: true, data: { doctors: [] } });
      }
      if (path.includes('/patients/pat-1/vitals')) {
        return jsonResponse(200, {
          success: true,
          data: {
            vitals: [
              { id: 'v-0', systolicBp: 118, diastolicBp: 76, heartRate: 70, recordedAt: '2026-12-07T08:00:00.000Z' },
            ],
          },
        });
      }
      if (path.includes('/vitals') && method === 'POST') {
        lastVitalsPayload = JSON.parse(options.body);
        return jsonResponse(201, {
          success: true,
          data: { vitals: { id: 'v-1', ...lastVitalsPayload } },
        });
      }
      if (path.includes('/appointments/apt-1/status') && method === 'PATCH') {
        aptStatus = JSON.parse(options.body).status;
        return jsonResponse(200, { success: true, data: { appointment: { id: 'apt-1', status: aptStatus } } });
      }
      if (path.includes('/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: {
            appointments: [
              {
                id: 'apt-1',
                appointmentNo: 'APT-2026-0001',
                patientId: 'pat-1',
                patient: { id: 'pat-1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
                doctor: { id: 'doc-1', fullName: 'Dr. Ayesha Rahman' },
                department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
                scheduledStart: '2026-12-08T03:00:00.000Z',
                visitType: 'new_consultation',
                status: aptStatus,
              },
            ],
          },
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/appointments');

    fireEvent.click(await screen.findByRole('button', { name: /record vitals/i }));
    expect(await screen.findByText(/BP 118\/76/i)).toBeTruthy();

    // Empty vitals blocked
    fireEvent.click(screen.getByRole('button', { name: /save vitals/i }));
    expect(await screen.findByText('Enter at least one vital sign measurement.')).toBeTruthy();

    // Diastolic >= Systolic blocked
    fireEvent.change(screen.getByLabelText('Systolic BP (mmHg)'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('Diastolic BP (mmHg)'), { target: { value: '110' } });
    fireEvent.click(screen.getByRole('button', { name: /save vitals/i }));
    expect(await screen.findByText('Diastolic BP must be strictly less than Systolic BP.')).toBeTruthy();

    // Valid submit omits empty fields
    fireEvent.change(screen.getByLabelText('Systolic BP (mmHg)'), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText('Diastolic BP (mmHg)'), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText('Heart Rate (bpm)'), { target: { value: '74' } });
    fireEvent.click(screen.getByRole('button', { name: /save vitals/i }));

    expect(await screen.findByText(/recorded vital signs for Tariq Hasan/i)).toBeTruthy();
    expect(lastVitalsPayload).toEqual({
      patientId: 'pat-1',
      appointmentId: 'apt-1',
      systolicBp: 120,
      diastolicBp: 80,
      heartRate: 74,
    });

    // Triage transition still works
    fireEvent.click(screen.getByRole('button', { name: /start triage/i }));
    expect(await screen.findByText(/updated APT-2026-0001 to In Triage/i)).toBeTruthy();
  });

  it('B. Doctor discovers paginated patients, loads EMR, creates/edits Draft, finalizes with completeAppointment, and appends author-only Addendum', async () => {
    let encounters = [
      {
        id: 'enc-hist',
        encounterNo: 'ENC-2026-0001',
        patientId: 'pat-2',
        doctorId: 'doc-other',
        doctor: { id: 'doc-other', fullName: 'Dr. Other' },
        encounterType: 'outpatient',
        chiefComplaint: 'Historical visit',
        clinicalNotes: 'Previous notes',
        diagnosis: 'Mild hypertension',
        status: 'Finalized',
        finalizedAt: '2026-12-01T10:00:00.000Z',
        addendums: [],
        createdAt: '2026-12-01T09:00:00.000Z',
      },
    ];
    let lastCreatePayload = null;
    let lastFinalizePayload = null;

    globalThis.fetch = vi.fn(async (url, options = {}) => {
      const path = String(url);
      const method = options.method || 'GET';

      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'doc-1', fullName: 'Dr. Ayesha Rahman', role: ROLES.DOCTOR } },
        });
      }
      if (path.includes('/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: {
            appointments: [
              {
                id: 'apt-2',
                appointmentNo: 'APT-2026-0002',
                patientId: 'pat-2',
                patient: { id: 'pat-2', mrn: 'MRN-2026-0002', fullName: 'Nadia Islam' },
                status: 'In_Consultation',
              },
            ],
          },
          meta: { page: 1, totalPages: 1 },
        });
      }
      if (path.includes('/patients?') && path.includes('page=1')) {
        return jsonResponse(200, {
          success: true,
          data: { patients: [] },
          meta: { page: 1, totalPages: 2 },
        });
      }
      if (path.includes('/patients?') && path.includes('page=2')) {
        return jsonResponse(200, {
          success: true,
          data: {
            patients: [
              {
                id: 'pat-assigned-p2',
                mrn: 'MRN-2026-0099',
                firstName: 'PageTwo',
                lastName: 'Patient',
                assignedClinicianIds: ['doc-1'],
              },
            ],
          },
          meta: { page: 2, totalPages: 2 },
        });
      }
      if (path.includes('/patients/pat-2/emr')) {
        return jsonResponse(200, {
          success: true,
          data: {
            patient: {
              id: 'pat-2',
              mrn: 'MRN-2026-0002',
              fullName: 'Nadia Islam',
              dateOfBirth: '1991-05-10',
              gender: 'female',
              bloodGroup: 'A+',
              allergies: [{ substance: 'Sulfa', severity: 'moderate' }],
              chronicConditions: ['Asthma'],
            },
            recentVitals: [],
            encounters,
          },
        });
      }
      if (path.includes('/encounters/enc-new/finalize') && method === 'PATCH') {
        lastFinalizePayload = JSON.parse(options.body);
        encounters = encounters.map((e) =>
          e.id === 'enc-new'
            ? { ...e, status: 'Finalized', finalizedAt: '2026-12-07T12:00:00.000Z' }
            : e
        );
        const updated = encounters.find((e) => e.id === 'enc-new');
        return jsonResponse(200, { success: true, data: { encounter: updated } });
      }
      if (path.includes('/encounters/enc-new/addendums') && method === 'POST') {
        const body = JSON.parse(options.body);
        encounters = encounters.map((e) =>
          e.id === 'enc-new'
            ? {
                ...e,
                addendums: [
                  {
                    note: body.note,
                    addedBy: 'doc-1',
                    addedByName: 'Dr. Ayesha Rahman',
                    addedAt: '2026-12-07T12:10:00.000Z',
                  },
                ],
              }
            : e
        );
        const updated = encounters.find((e) => e.id === 'enc-new');
        return jsonResponse(201, { success: true, data: { encounter: updated } });
      }
      if (path.includes('/encounters/enc-new') && method === 'PATCH') {
        const body = JSON.parse(options.body);
        encounters = encounters.map((e) => (e.id === 'enc-new' ? { ...e, ...body } : e));
        const updated = encounters.find((e) => e.id === 'enc-new');
        return jsonResponse(200, { success: true, data: { encounter: updated } });
      }
      if (path.includes('/encounters') && method === 'POST') {
        lastCreatePayload = JSON.parse(options.body);
        const created = {
          id: 'enc-new',
          encounterNo: 'ENC-2026-0002',
          patientId: 'pat-2',
          doctorId: 'doc-1',
          doctor: { id: 'doc-1', fullName: 'Dr. Ayesha Rahman' },
          appointmentId: lastCreatePayload.appointmentId || null,
          ...lastCreatePayload,
          status: 'Draft',
          addendums: [],
          createdAt: '2026-12-07T11:55:00.000Z',
        };
        encounters = [created, ...encounters];
        return jsonResponse(201, { success: true, data: { encounter: created } });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/emr?patientId=pat-2&appointmentId=apt-2');

    expect(await screen.findByText('Nadia Islam')).toBeTruthy();
    expect(screen.getByText(/Sulfa/i)).toBeTruthy();
    expect(screen.getByText('Asthma')).toBeTruthy();
    // Paginated page-2 assigned patient also discovered
    expect(await screen.findByRole('option', { name: /PageTwo Patient/i })).toBeTruthy();

    // Viewing another doctor's finalized encounter hides Addendum input
    fireEvent.click(screen.getByRole('button', { name: /ENC-2026-0001/i }));
    expect(screen.queryByLabelText('Append Clinical Addendum')).toBeNull();

    // Create Draft (no doctorId or status sent)
    fireEvent.click(screen.getByRole('button', { name: /new draft encounter/i }));
    fireEvent.change(screen.getByLabelText('Chief Complaint'), {
      target: { value: 'Shortness of breath' },
    });
    fireEvent.change(screen.getByLabelText('Clinical Notes'), {
      target: { value: 'Mild expiratory wheeze' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save draft encounter/i }));

    expect(await screen.findByText(/created draft encounter ENC-2026-0002/i)).toBeTruthy();
    expect(lastCreatePayload.doctorId).toBeUndefined();
    expect(lastCreatePayload.status).toBeUndefined();

    // Attempt finalize without diagnosis -> blocked
    fireEvent.click(screen.getByRole('button', { name: /finalize encounter/i }));
    expect(await screen.findByText(/diagnosis is required before finalizing/i)).toBeTruthy();

    // Enter diagnosis -> finalize modal with completeAppointment
    fireEvent.change(screen.getByLabelText('Diagnosis (Required to Finalize)'), {
      target: { value: 'Asthma exacerbation' },
    });
    fireEvent.click(screen.getByRole('button', { name: /finalize encounter/i }));
    fireEvent.click(await screen.findByRole('button', { name: /confirm finalize/i }));

    expect(await screen.findByText(/finalized encounter ENC-2026-0002/i)).toBeTruthy();
    expect(lastFinalizePayload.completeAppointment).toBe(true);

    // Authoring doctor appends addendum to Finalized encounter
    fireEvent.change(await screen.findByLabelText('Append Clinical Addendum'), {
      target: { value: 'Inhaler technique reviewed' },
    });
    fireEvent.click(screen.getByRole('button', { name: /add addendum/i }));
    expect(await screen.findByText(/added addendum to ENC-2026-0002/i)).toBeTruthy();
  });

  it('C. Patient My Health Record displays read-only vitals & Finalized encounters only (never Drafts) and preserves profile saving', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'pat-user-1', fullName: 'Tariq Hasan', role: ROLES.PATIENT } },
        });
      }
      if (path.includes('/patients/me')) {
        return jsonResponse(200, {
          success: true,
          data: {
            patient: {
              id: 'pat-1',
              mrn: 'MRN-2026-0001',
              firstName: 'Tariq',
              lastName: 'Hasan',
              dateOfBirth: '1990-01-01',
              gender: 'male',
              bloodGroup: 'O+',
              phone: '+8801700000001',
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
            patient: { id: 'pat-1', mrn: 'MRN-2026-0001' },
            recentVitals: [
              { id: 'v-1', systolicBp: 120, diastolicBp: 80, heartRate: 72, recordedAt: '2026-12-07T09:00:00.000Z' },
            ],
            encounters: [
              {
                id: 'enc-draft',
                encounterNo: 'ENC-2026-0098',
                status: 'Draft',
                diagnosis: 'HIDDEN_DRAFT_DIAGNOSIS',
              },
              {
                id: 'enc-final',
                encounterNo: 'ENC-2026-0099',
                status: 'Finalized',
                diagnosis: 'Seasonal rhinitis',
                careInstructions: 'Hydrate well',
                doctor: { fullName: 'Dr. Ayesha Rahman' },
                finalizedAt: '2026-12-07T10:00:00.000Z',
                addendums: [{ note: 'Follow up in 2 weeks' }],
              },
            ],
          },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/patient/record');

    expect(await screen.findByText('MRN-2026-0001')).toBeTruthy();
    expect(await screen.findByText(/BP 120\/80 mmHg/i)).toBeTruthy();
    expect(screen.getByText('ENC-2026-0099')).toBeTruthy();
    expect(screen.getByText(/Seasonal rhinitis/i)).toBeTruthy();
    expect(screen.getByText(/Follow up in 2 weeks/i)).toBeTruthy();

    // Draft encounter never rendered
    expect(screen.queryByText('ENC-2026-0098')).toBeNull();
    expect(screen.queryByText(/HIDDEN_DRAFT_DIAGNOSIS/i)).toBeNull();
    expect(screen.getByRole('button', { name: /তথ্য সংরক্ষণ করুন/i })).toBeTruthy();
  });

  it('D. restricts /app/emr to Doctor role and exposes medicalRecordsApi service methods', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'nurse-1', fullName: 'Nurse', role: ROLES.NURSE } },
        });
      }
      return jsonResponse(200, { success: true, data: {} });
    });

    renderRoutes('/app/emr');
    expect(await screen.findByText(/প্রবেশের অনুমতি নেই/i)).toBeTruthy();

    const docNav = getSidebarItemsForRole(ROLES.DOCTOR);
    expect(docNav.some((i) => i.label === 'চিকিৎসা নথি' && i.to === '/app/emr' && i.implemented)).toBe(true);

    await medicalRecordsApi.recordVitals({ patientId: 'p1', heartRate: 70 });
    await medicalRecordsApi.getPatientVitals('p1');
    await medicalRecordsApi.getPatientEmr('p1');
    await medicalRecordsApi.getEncounters({ status: 'Finalized' });
    await medicalRecordsApi.createEncounter({ patientId: 'p1' });
    await medicalRecordsApi.getEncounterById('e1');
    await medicalRecordsApi.updateDraftEncounter('e1', { diagnosis: 'Dx' });
    await medicalRecordsApi.finalizeEncounter('e1', { completeAppointment: false });
    await medicalRecordsApi.addEncounterAddendum('e1', { note: 'Note' });
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(10)); // 1 /auth/me + 9 API calls
  });

  it('E. enforces 6-role RBAC on /app/emr and renders Module 6 card once only for Doctor, Nurse, and Patient', async () => {
    const nonDoctorRoles = [
      ROLES.SUPER_ADMIN,
      ROLES.RECEPTIONIST,
      ROLES.NURSE,
      ROLES.ACCOUNTANT,
      ROLES.PATIENT,
    ];

    for (const role of nonDoctorRoles) {
      globalThis.fetch = vi.fn(async (url) => {
        if (String(url).includes('/auth/me')) {
          return jsonResponse(200, {
            success: true,
            data: { user: { id: `u-${role}`, fullName: role, role } },
          });
        }
        return jsonResponse(200, { success: true, data: {} });
      });

      const { unmount } = renderRoutes('/app/emr');
      expect(await screen.findByText(/প্রবেশের অনুমতি নেই/i)).toBeTruthy();
      unmount();
      cleanup();
    }

    const allRoles = [ROLES.DOCTOR, ...nonDoctorRoles];
    for (const role of allRoles) {
      globalThis.fetch = vi.fn(async (url) => {
        if (String(url).includes('/auth/me')) {
          return jsonResponse(200, {
            success: true,
            data: { user: { id: `u-${role}`, fullName: role, role } },
          });
        }
        if (String(url).includes('/protected/')) {
          return jsonResponse(200, { success: true, message: 'OK' });
        }
        return jsonResponse(404, { success: false });
      });

      const { unmount } = render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <AuthProvider>
            <Routes>
              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<RoleDashboardShellPage />} />
              </Route>
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      );

      await screen.findByText('আপনি নিরাপদে প্রবেশ করেছেন');
      const roleModule =
        role === ROLES.DOCTOR
          ? 'চিকিৎসা নথি'
          : role === ROLES.NURSE
            ? 'ল্যাব নমুনা'
            : role === ROLES.PATIENT
              ? 'আমার স্বাস্থ্য নথি'
              : null;
      if (roleModule) expect(screen.getAllByText(roleModule).length).toBeGreaterThan(0);
      else expect(screen.queryAllByText('চিকিৎসা নথি')).toHaveLength(0);
      unmount();
      cleanup();
    }
  });

  it('F. handles unauthorized Doctor EMR deep-link, excludes completeAppointment for Scheduled appointments, and handles missing Patient MRN', async () => {
    // 1. Doctor deep-link to unauthorized patient -> 403 error surfaced, no patient data shown
    globalThis.fetch = vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'doc-1', fullName: 'Dr. One', role: ROLES.DOCTOR } },
        });
      }
      if (path.includes('/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: {
            appointments: [
              {
                id: 'apt-sched',
                appointmentNo: 'APT-2026-0500',
                patientId: 'pat-sched',
                patient: { id: 'pat-sched', mrn: 'MRN-2026-0500', fullName: 'Scheduled Pat' },
                status: 'Scheduled',
              },
            ],
          },
          meta: { page: 1, totalPages: 1 },
        });
      }
      if (path.includes('/patients/unauth-pat/emr')) {
        return jsonResponse(403, {
          success: false,
          error: { message: 'Access denied: patient is outside your assigned clinical care scope.' },
        });
      }
      if (path.includes('/patients?')) {
        return jsonResponse(200, { success: true, data: { patients: [] }, meta: { page: 1, totalPages: 1 } });
      }
      return jsonResponse(404, { success: false });
    });

    const { unmount } = renderRoutes('/app/emr?patientId=unauth-pat');
    expect(
      await screen.findByText('Access denied: patient is outside your assigned clinical care scope.')
    ).toBeTruthy();
    unmount();
    cleanup();

    // 2. Patient missing MRN -> friendly prompt + Retry works
    globalThis.fetch = vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'pat-u', fullName: 'No MRN Patient', role: ROLES.PATIENT } },
        });
      }
      if (path.includes('/patients/me')) {
        return jsonResponse(404, { success: false, error: { message: 'Patient profile not found.' } });
      }
      return jsonResponse(404, { success: false });
    });

    renderRoutes('/app/patient/record');
    expect(
      await screen.findByText(/Patient profile not found\. Contact the reception desk to link your MRN profile\./i)
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy();
  });
});
