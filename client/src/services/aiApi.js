import { apiRequest } from './apiClient';

export const aiApi = {
  summarizeReport(labOrderId) {
    return apiRequest('/ai/report-summary', {
      method: 'POST',
      body: { labOrderId },
    });
  },

  summarizeNotes(patientId, encounterLimit = 5) {
    return apiRequest('/ai/notes-summary', {
      method: 'POST',
      body: { patientId, encounterLimit },
    });
  },

  explainPrescription(prescriptionId) {
    return apiRequest('/ai/prescription-explanation', {
      method: 'POST',
      body: { prescriptionId },
    });
  },

  assistAppointment({ symptoms, preferredDate, severity }) {
    return apiRequest('/ai/appointment-assistant', {
      method: 'POST',
      body: {
        symptoms,
        ...(preferredDate ? { preferredDate } : {}),
        ...(severity ? { severity } : {}),
      },
    });
  },

  analyzeHospitalMetrics({ from, to, focus }) {
    return apiRequest('/ai/hospital-analytics', {
      method: 'POST',
      body: {
        from,
        to,
        ...(focus ? { focus } : {}),
      },
    });
  },
};
