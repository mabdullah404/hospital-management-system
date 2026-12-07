import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { RoleRoute } from '@/routes/RoleRoute';
import { ROLES } from '@/utils/roles';
import { AiAssistPanel } from '@/components/ai/AiAssistPanel';
import { LabsPage } from '@/pages/labs/LabsPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { aiApi } from '@/services/aiApi';

function jsonResponse(status, body) {
  return {
    ok: status < 400,
    status,
    json: async () => body,
  };
}

function renderWithRole(element) {
  return render(
    <MemoryRouter initialEntries={['/test']}>
      <AuthProvider>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route element={<RoleRoute allowedRoles={Object.values(ROLES)} />}>
              <Route path="/test" element={element} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('MediCare HMS — Sprint 13 Frontend AI Suite (FE-019 & AI-009)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('AiAssistPanel handles explicit click, loading state, structured results, disclaimers, 503 retry, and 429 rate limits', async () => {
    let resolvePending;
    const onInvoke = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePending = resolve;
          })
      )
      .mockRejectedValueOnce(
        Object.assign(new Error('Service unavailable'), {
          status: 503,
          code: 'SERVICE_UNAVAILABLE',
        })
      )
      .mockRejectedValueOnce(
        Object.assign(new Error('Too many requests'), {
          status: 429,
          code: 'TOO_MANY_REQUESTS',
        })
      )
      .mockResolvedValueOnce({
        data: {
          structuredReason: 'Persistent headache for 3 days.',
          suggestedDepartments: ['Neurology'],
          recommendedQuestions: ['Is the headache accompanied by vision changes?'],
          disclaimer: 'Not a medical diagnosis. Booking guidance only.',
        },
      });

    render(
      <AiAssistPanel
        title="AI Lab Report Summarizer"
        buttonLabel="Summarize Report"
        isClinicalReview
        isNonDiagnostic
        onInvoke={onInvoke}
      />
    );

    // Explicit click required: not invoked on mount
    expect(onInvoke).not.toHaveBeenCalled();

    // 1. Click -> loading shimmer
    fireEvent.click(screen.getByRole('button', { name: /Summarize Report/i }));
    expect(onInvoke).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Generating AI assistance')).toBeInTheDocument();

    resolvePending({
      data: {
        summary: 'WBC is mildly elevated.',
        flaggedParameters: [{ parameter: 'WBC', flag: 'High', note: '12.4 vs 4.0-11.0' }],
        requiresDoctorReview: true,
        disclaimer: 'Assistive AI summary only. Requires licensed doctor review.',
      },
    });

    await waitFor(() => {
      expect(screen.getByText('WBC is mildly elevated.')).toBeInTheDocument();
    });
    expect(screen.getByText(/Doctor Review Required:/i)).toBeInTheDocument();
    expect(screen.getByText(/Assistive AI summary only/i)).toBeInTheDocument();
    expect(screen.getByText('Non-Diagnostic')).toBeInTheDocument();

    // 2. Regenerate -> 503 fallback & Retry
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/i }));
    await waitFor(() => {
      expect(screen.getByText(/currently unavailable/i)).toBeInTheDocument();
    });

    // 3. Retry -> 429 rate-limit message
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByText(/rate limit reached/i)).toBeInTheDocument();
    });

    // 4. Retry -> succeeds with non-diagnostic structure
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }));
    await waitFor(() => {
      expect(screen.getByText('Persistent headache for 3 days.')).toBeInTheDocument();
    });
    expect(screen.getByText('Neurology')).toBeInTheDocument();
    expect(screen.getByText(/Not a medical diagnosis/i)).toBeInTheDocument();
  });

  it('shows AI Lab Report Summarizer to doctor on Published labs and hides it from nurse', async () => {
    const publishedLab = {
      id: 'lab-1',
      orderNo: 'LAB-2026-0001',
      status: 'Published',
      priority: 'Routine',
      testName: 'CBC',
      patient: { id: 'pat-1', firstName: 'A', lastName: 'B', mrn: 'MRN-2026-0001' },
      results: [{ parameter: 'WBC', value: '12.4', unit: '10^9/L', referenceRange: '4-11', flag: 'High' }],
      attachments: [],
    };

    const summarizeSpy = vi.spyOn(aiApi, 'summarizeReport').mockResolvedValue({
      data: {
        summary: 'Elevated WBC count.',
        flaggedParameters: ['WBC (High)'],
        requiresDoctorReview: true,
        disclaimer: 'Assistive AI summary only. Requires licensed doctor review.',
      },
    });

    // Doctor view
    vi.stubGlobal('fetch', async (url) => {
      if (url.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: { id: 'doc-1', role: ROLES.DOCTOR, fullName: 'Dr One' } } });
      }
      if (url.includes('/labs')) {
        return jsonResponse(200, { success: true, data: { labOrders: [publishedLab], meta: { page: 1, totalPages: 1 } } });
      }
      return jsonResponse(200, { success: true, data: {} });
    });

    renderWithRole(<LabsPage />);
    await waitFor(() => {
      expect(screen.getByText('AI Lab Report Summarizer')).toBeInTheDocument();
    });
    expect(summarizeSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Summarize Report/i }));
    await waitFor(() => {
      expect(screen.getByText('Elevated WBC count.')).toBeInTheDocument();
    });

    cleanup();

    // Nurse view -> panel MUST NOT render
    vi.stubGlobal('fetch', async (url) => {
      if (url.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: { id: 'nurse-1', role: ROLES.NURSE, fullName: 'Nurse Joy' } } });
      }
      if (url.includes('/labs')) {
        return jsonResponse(200, { success: true, data: { labOrders: [publishedLab], meta: { page: 1, totalPages: 1 } } });
      }
      return jsonResponse(200, { success: true, data: {} });
    });

    renderWithRole(<LabsPage />);
    await waitFor(() => {
      expect(screen.getByText('LAB-2026-0001')).toBeInTheDocument();
    });
    expect(screen.queryByText('AI Lab Report Summarizer')).not.toBeInTheDocument();
  });

  it('shows AI Hospital Analytics to super_admin on ReportsPage and hides it from receptionist', async () => {
    vi.stubGlobal('fetch', async (url) => {
      if (url.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: { id: 'adm-1', role: ROLES.SUPER_ADMIN, fullName: 'Admin' } } });
      }
      if (url.includes('/settings')) {
        return jsonResponse(200, { success: true, data: { settings: { currencyCode: 'USD', minorUnitDigits: 2 } } });
      }
      if (url.includes('/departments')) {
        return jsonResponse(200, { success: true, data: { departments: [] } });
      }
      if (url.includes('/reports/admin-overview')) {
        return jsonResponse(200, { success: true, data: { report: { users: { totalStaff: 5 }, patients: { total: 10 }, appointments: { todayTotal: 2 }, beds: { occupancyPercent: 50, occupied: 1, totalActive: 2 } } } });
      }
      if (url.includes('/reports/financial')) {
        return jsonResponse(200, { success: true, data: { report: { summary: { billedMinor: 1000, collectedMinor: 500, netCollectedMinor: 500, outstandingMinor: 500, voidCount: 0, voidedMinor: 0, refundCount: 0, refundedMinor: 0 } } } });
      }
      if (url.includes('/reports/appointments')) {
        return jsonResponse(200, { success: true, data: { report: { summary: { total: 2, avgTurnaroundMinutes: 15 }, byStatus: [], byDepartment: [], dailyTrend: [] } } });
      }
      return jsonResponse(200, { success: true, data: {} });
    });

    renderWithRole(<ReportsPage />);
    await waitFor(() => {
      expect(screen.getByText('AI Hospital Analytics')).toBeInTheDocument();
    });

    cleanup();

    // Receptionist view -> AI Hospital Analytics MUST NOT render
    vi.stubGlobal('fetch', async (url) => {
      if (url.includes('/auth/me')) {
        return jsonResponse(200, { success: true, data: { user: { id: 'rec-1', role: ROLES.RECEPTIONIST, fullName: 'Rec' } } });
      }
      if (url.includes('/departments')) {
        return jsonResponse(200, { success: true, data: { departments: [] } });
      }
      if (url.includes('/reports/appointments')) {
        return jsonResponse(200, { success: true, data: { report: { summary: { total: 2, avgTurnaroundMinutes: 15 }, byStatus: [], byDepartment: [], dailyTrend: [] } } });
      }
      return jsonResponse(200, { success: true, data: {} });
    });

    renderWithRole(<ReportsPage />);
    await waitFor(() => {
      expect(screen.getByText(/Reports & Analytics/i)).toBeInTheDocument();
    });
    expect(screen.queryByText('AI Hospital Analytics')).not.toBeInTheDocument();
  });
});
