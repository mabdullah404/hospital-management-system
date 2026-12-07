import { apiRequest } from './apiClient';

function buildQueryString(params = {}) {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
}

export const appointmentApi = {
  getDoctorAvailability: (doctorProfileId, date) =>
    apiRequest(`/doctors/${doctorProfileId}/availability${buildQueryString({ date })}`),

  getAppointments: (params) => apiRequest(`/appointments${buildQueryString(params)}`),

  getAppointmentById: (id) => apiRequest(`/appointments/${id}`),

  createAppointment: (data) =>
    apiRequest('/appointments', {
      method: 'POST',
      body: data,
    }),

  rescheduleAppointment: (id, data) =>
    apiRequest(`/appointments/${id}`, {
      method: 'PATCH',
      body: data,
    }),

  updateAppointmentStatus: (id, data) =>
    apiRequest(`/appointments/${id}/status`, {
      method: 'PATCH',
      body: data,
    }),
};
