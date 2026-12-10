import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { appointmentApi } from '@/services/appointmentApi';
import { getSidebarItemsForRole, ROLES } from '@/utils/roles';
import { AppointmentsPage } from '@/pages/appointments/AppointmentsPage';
import { PatientAppointmentsPage } from '@/pages/appointments/PatientAppointmentsPage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';

const DOCTORS = [
  {
    id: 'doc-prof-1',
    userId: 'doc-user-1',
    fullName: 'Dr. Ayesha Rahman',
    specialization: 'Cardiologist',
    department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
  },
];

const PATIENTS = [
  {
    id: 'pat-1',
    mrn: 'MRN-2026-0001',
    firstName: 'Tariq',
    lastName: 'Hasan',
  },
];

const FUTURE_START = '2099-12-10T03:00:00.000Z';
const FUTURE_END = '2099-12-10T03:20:00.000Z';
const FUTURE_SLOT_2 = '2099-12-10T03:20:00.000Z';

function jsonResponse(status, body) {
  return {
    ok: status < 400,
    status,
    json: async () => body,
  };
}

function renderAppointmentsRoute(initialPath = '/app/appointments') {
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
              <Route path="/app/patient/appointments" element={<PatientAppointmentsPage />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Sprint 5 (Module 5): Appointment Management Frontend QA', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    vi.restoreAllMocks();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });

  it('A. Patient books appointment (no patientId or scheduledEnd sent), reschedules, and cancels with required reason', async () => {
    let appointments = [
      {
        id: 'apt-1',
        appointmentNo: 'APT-2026-0001',
        patientId: 'pat-1',
        doctorId: 'doc-user-1',
        doctor: { id: 'doc-user-1', fullName: 'Dr. Ayesha Rahman' },
        department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
        scheduledStart: FUTURE_START,
        scheduledEnd: FUTURE_END,
        visitType: 'new_consultation',
        reason: 'Initial checkup',
        status: 'Scheduled',
      },
    ];
    let lastCreatePayload = null;
    let lastReschedulePayload = null;

    globalThis.fetch = vi.fn(async (url, options = {}) => {
      const path = String(url);
      const method = options.method || 'GET';

      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'pat-user-1', fullName: 'Tariq Hasan', role: ROLES.PATIENT } },
        });
      }
      if (path.includes('/doctors/doc-prof-1/availability')) {
        return jsonResponse(200, {
          success: true,
          data: {
            doctorProfileId: 'doc-prof-1',
            timeZone: 'Asia/Dhaka',
            availableSlots: [
              { slotId: FUTURE_START, start: FUTURE_START, end: FUTURE_END, localStart: '09:00', localEnd: '09:20' },
              { slotId: FUTURE_SLOT_2, start: FUTURE_SLOT_2, end: '2099-12-10T03:40:00.000Z', localStart: '09:20', localEnd: '09:40' },
            ],
          },
        });
      }
      if (path.includes('/doctors')) {
        return jsonResponse(200, { success: true, data: { doctors: DOCTORS } });
      }
      if (path.includes('/appointments/apt-1/status') && method === 'PATCH') {
        const body = JSON.parse(options.body);
        appointments = appointments.map((a) =>
          a.id === 'apt-1' ? { ...a, status: body.status, cancellationReason: body.cancellationReason } : a
        );
        return jsonResponse(200, { success: true, data: { appointment: appointments[0] } });
      }
      if (path.includes('/appointments/apt-1') && method === 'PATCH') {
        lastReschedulePayload = JSON.parse(options.body);
        appointments = appointments.map((a) =>
          a.id === 'apt-1' ? { ...a, scheduledStart: lastReschedulePayload.scheduledStart } : a
        );
        return jsonResponse(200, { success: true, data: { appointment: appointments[0] } });
      }
      if (path.includes('/appointments') && method === 'POST') {
        lastCreatePayload = JSON.parse(options.body);
        const created = {
          id: 'apt-2',
          appointmentNo: 'APT-2026-0002',
          patientId: 'pat-1',
          doctorId: 'doc-user-1',
          doctor: { id: 'doc-user-1', fullName: 'Dr. Ayesha Rahman' },
          department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
          scheduledStart: lastCreatePayload.scheduledStart,
          scheduledEnd: FUTURE_END,
          visitType: lastCreatePayload.visitType,
          status: 'Scheduled',
        };
        appointments = [created, ...appointments];
        return jsonResponse(201, { success: true, data: { appointment: created } });
      }
      if (path.includes('/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: { appointments },
          meta: { page: 1, limit: 50, total: appointments.length, totalPages: 1 },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderAppointmentsRoute('/app/patient/appointments');

    expect(await screen.findByText('APT-2026-0001')).toBeTruthy();

    // Book Appointment
    fireEvent.click(screen.getByRole('button', { name: /অ্যাপয়েন্টমেন্ট নিন/i }));
    fireEvent.change(await screen.findByLabelText('অ্যাপয়েন্টমেন্টের তারিখ'), {
      target: { value: '2099-12-10' },
    });
    expect(await screen.findByText('09:00–09:20')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /09:00–09:20/i }));
    fireEvent.click(screen.getByRole('button', { name: /অ্যাপয়েন্টমেন্ট নিশ্চিত করুন/i }));

    expect(await screen.findByText(/অ্যাপয়েন্টমেন্ট APT-2026-0002 নিশ্চিত হয়েছে/i)).toBeTruthy();
    expect(lastCreatePayload.patientId).toBeUndefined();
    expect(lastCreatePayload.scheduledEnd).toBeUndefined();
    expect(lastCreatePayload.doctorProfileId).toBe('doc-prof-1');

    // Reschedule APT-2026-0001
    const row1 = screen.getByText('APT-2026-0001').closest('tr');
    fireEvent.click(within(row1).getByRole('button', { name: /সময় পরিবর্তন/i }));
    fireEvent.change(await screen.findByLabelText('অ্যাপয়েন্টমেন্টের তারিখ'), {
      target: { value: '2099-12-10' },
    });
    expect(await screen.findByText('09:20–09:40')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /09:20–09:40/i }));
    fireEvent.click(screen.getByRole('button', { name: /নতুন সময় সংরক্ষণ করুন/i }));
    expect(await screen.findByText(/অ্যাপয়েন্টমেন্ট APT-2026-0001 পুনর্নির্ধারণ করা হয়েছে/i)).toBeTruthy();
    expect(lastReschedulePayload.scheduledStart).toBe(FUTURE_SLOT_2);

    // Cancel requires reason
    const row1After = screen.getByText('APT-2026-0001').closest('tr');
    fireEvent.click(within(row1After).getByRole('button', { name: /বাতিল/i }));
    fireEvent.click(screen.getByRole('button', { name: /বাতিল নিশ্চিত করুন/i }));
    expect(await screen.findByText('বাতিলের কারণ লিখুন।')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('বাতিলের কারণ'), {
      target: { value: 'Schedule conflict' },
    });
    fireEvent.click(screen.getByRole('button', { name: /বাতিল নিশ্চিত করুন/i }));
    expect(await screen.findByText(/অ্যাপয়েন্টমেন্ট APT-2026-0001 বাতিল করা হয়েছে/i)).toBeTruthy();
  });

  it('B. Receptionist books with patientId, handles 409 conflict + refreshes availability, and performs Check-In', async () => {
    let availabilityCalls = 0;
    let createCalls = 0;
    let lastCreatePayload = null;
    let appointments = [
      {
        id: 'apt-10',
        appointmentNo: 'APT-2026-0010',
        patientId: 'pat-1',
        patient: { id: 'pat-1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
        doctorId: 'doc-user-1',
        doctor: { id: 'doc-user-1', fullName: 'Dr. Ayesha Rahman' },
        department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
        scheduledStart: FUTURE_START,
        scheduledEnd: FUTURE_END,
        visitType: 'follow_up',
        status: 'Scheduled',
      },
    ];

    globalThis.fetch = vi.fn(async (url, options = {}) => {
      const path = String(url);
      const method = options.method || 'GET';

      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'rec-1', fullName: 'Rafi Ahmed', role: ROLES.RECEPTIONIST } },
        });
      }
      if (path.includes('/patients')) {
        return jsonResponse(200, { success: true, data: { patients: PATIENTS } });
      }
      if (path.includes('/doctors/doc-prof-1/availability')) {
        availabilityCalls += 1;
        return jsonResponse(200, {
          success: true,
          data: {
            doctorProfileId: 'doc-prof-1',
            timeZone: 'Asia/Dhaka',
            availableSlots: [
              { slotId: FUTURE_SLOT_2, start: FUTURE_SLOT_2, end: '2099-12-10T03:40:00.000Z', localStart: '09:20', localEnd: '09:40' },
            ],
          },
        });
      }
      if (path.includes('/doctors')) {
        return jsonResponse(200, { success: true, data: { doctors: DOCTORS } });
      }
      if (path.includes('/appointments/apt-10/status') && method === 'PATCH') {
        const body = JSON.parse(options.body);
        appointments = appointments.map((a) => (a.id === 'apt-10' ? { ...a, status: body.status } : a));
        return jsonResponse(200, { success: true, data: { appointment: appointments[0] } });
      }
      if (path.includes('/appointments') && method === 'POST') {
        createCalls += 1;
        lastCreatePayload = JSON.parse(options.body);
        if (createCalls === 1) {
          return jsonResponse(409, {
            success: false,
            error: { message: 'Selected time slot is already booked.' },
          });
        }
        return jsonResponse(201, {
          success: true,
          data: {
            appointment: { ...appointments[0], id: 'apt-11', appointmentNo: 'APT-2026-0011' },
          },
        });
      }
      if (path.includes('/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: { appointments },
          meta: { page: 1, limit: 20, total: appointments.length, totalPages: 1 },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderAppointmentsRoute('/app/appointments');
    expect(await screen.findByText('APT-2026-0010')).toBeTruthy();

    // Check In APT-2026-0010
    fireEvent.click(screen.getByRole('button', { name: /check in/i }));
    expect(await screen.findByText(/updated APT-2026-0010 to Checked In/i)).toBeTruthy();

    // Open Book modal -> first attempt returns 409 and triggers availability refresh
    fireEvent.click(screen.getByRole('button', { name: /book appointment/i }));
    expect(await screen.findByText('09:20–09:40')).toBeTruthy();
    const initialAvailCalls = availabilityCalls;

    fireEvent.click(screen.getByRole('button', { name: /09:20–09:40/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }));

    expect(await screen.findByText('Selected time slot is already booked.')).toBeTruthy();
    expect(lastCreatePayload.patientId).toBe('pat-1');
    expect(lastCreatePayload.scheduledEnd).toBeUndefined();
    await waitFor(() => expect(availabilityCalls).toBeGreaterThan(initialAvailCalls));
  });

  it('C. Nurse Triage Queue and Doctor My Appointments execute only role-authorized transitions', async () => {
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
        return jsonResponse(200, { success: true, data: { doctors: DOCTORS } });
      }
      if (path.includes('/appointments/apt-20/status') && method === 'PATCH') {
        aptStatus = JSON.parse(options.body).status;
        return jsonResponse(200, { success: true, data: { appointment: { id: 'apt-20', status: aptStatus } } });
      }
      if (path.includes('/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: {
            appointments: [
              {
                id: 'apt-20',
                appointmentNo: 'APT-2026-0020',
                patient: { id: 'pat-1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
                doctor: { id: 'doc-user-1', fullName: 'Dr. Ayesha Rahman' },
                department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
                scheduledStart: FUTURE_START,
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

    const { unmount } = renderAppointmentsRoute('/app/appointments');
    expect(await screen.findByRole('heading', { name: 'Triage Queue' })).toBeTruthy();

    // Nurse: Checked_In -> In_Triage -> Ready_For_Doctor
    fireEvent.click(await screen.findByRole('button', { name: /start triage/i }));
    expect(await screen.findByRole('button', { name: /ready for doctor/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /ready for doctor/i }));
    expect(await screen.findByText(/updated APT-2026-0020 to Ready For Doctor/i)).toBeTruthy();
    unmount();

    // Doctor: Ready_For_Doctor -> In_Consultation -> Completed
    globalThis.fetch = vi.fn(async (url, options = {}) => {
      const path = String(url);
      const method = options.method || 'GET';

      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'doc-user-1', fullName: 'Dr. Ayesha Rahman', role: ROLES.DOCTOR } },
        });
      }
      if (path.includes('/doctors')) {
        return jsonResponse(200, { success: true, data: { doctors: DOCTORS } });
      }
      if (path.includes('/appointments/apt-20/status') && method === 'PATCH') {
        aptStatus = JSON.parse(options.body).status;
        return jsonResponse(200, { success: true, data: { appointment: { id: 'apt-20', status: aptStatus } } });
      }
      if (path.includes('/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: {
            appointments: [
              {
                id: 'apt-20',
                appointmentNo: 'APT-2026-0020',
                patient: { id: 'pat-1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
                doctor: { id: 'doc-user-1', fullName: 'Dr. Ayesha Rahman' },
                department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
                scheduledStart: FUTURE_START,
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

    renderAppointmentsRoute('/app/appointments');
    expect(await screen.findByRole('heading', { name: 'My Appointments' })).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: /start consultation/i }));
    expect(await screen.findByRole('button', { name: /complete/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /complete/i }));
    expect(await screen.findByText(/updated APT-2026-0020 to Completed/i)).toBeTruthy();
  });

  it('D. enforces Super Admin read-only summary and Accountant denial', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      const path = String(url);
      if (path.includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'admin-1', fullName: 'Super Admin', role: ROLES.SUPER_ADMIN } },
        });
      }
      if (path.includes('/doctors')) {
        return jsonResponse(200, { success: true, data: { doctors: DOCTORS } });
      }
      if (path.includes('/appointments')) {
        return jsonResponse(200, {
          success: true,
          data: {
            appointments: [
              {
                id: 'apt-30',
                appointmentNo: 'APT-2026-0030',
                patient: { id: 'pat-1', mrn: 'MRN-2026-0001', fullName: 'Tariq Hasan' },
                doctor: { id: 'doc-user-1', fullName: 'Dr. Ayesha Rahman' },
                department: { id: 'dept-1', code: 'CARD', name: 'Cardiology' },
                scheduledStart: FUTURE_START,
                visitType: 'new_consultation',
                status: 'Scheduled',
              },
            ],
          },
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        });
      }
      return jsonResponse(404, { success: false });
    });

    const { unmount } = renderAppointmentsRoute('/app/appointments');
    expect(await screen.findByText('Appointments Summary')).toBeTruthy();
    expect(await screen.findByText('Read-only')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /book appointment/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /details/i })).toBeNull();
    unmount();

    // Accountant denied
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('/auth/me')) {
        return jsonResponse(200, {
          success: true,
          data: { user: { id: 'acc-1', fullName: 'Accountant', role: ROLES.ACCOUNTANT } },
        });
      }
      return jsonResponse(404, { success: false });
    });

    renderAppointmentsRoute('/app/appointments');
    expect(await screen.findByText(/প্রবেশের অনুমতি নেই/i)).toBeTruthy();
    expect(
      getSidebarItemsForRole(ROLES.ACCOUNTANT).some((item) => item.to.includes('appointments'))
    ).toBe(false);
  });

  it('E. exposes expected appointmentApi service methods', async () => {
    globalThis.fetch = vi.fn(async () => jsonResponse(200, { success: true, data: {} }));
    await appointmentApi.getDoctorAvailability('doc-prof-1', '2099-12-10');
    await appointmentApi.getAppointments({ status: 'Scheduled' });
    await appointmentApi.getAppointmentById('apt-1');
    await appointmentApi.createAppointment({ doctorProfileId: 'doc-prof-1' });
    await appointmentApi.rescheduleAppointment('apt-1', { scheduledStart: FUTURE_START });
    await appointmentApi.updateAppointmentStatus('apt-1', { status: 'Checked_In' });
    expect(globalThis.fetch).toHaveBeenCalledTimes(6);
  });
});
