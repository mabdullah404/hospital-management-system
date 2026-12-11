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

export const doctorApi = {
  getPublicDoctors: (params) => apiRequest(`/doctors/public${buildQueryString(params)}`),

  getPublicDoctorById: (id) => apiRequest(`/doctors/public/${id}`),

  getDoctors: (params) => apiRequest(`/doctors${buildQueryString(params)}`),

  getDoctorById: (id) => apiRequest(`/doctors/${id}`),

  createDoctor: (data) =>
    apiRequest('/doctors', {
      method: 'POST',
      body: data,
    }),

  updateDoctor: (id, data) =>
    apiRequest(`/doctors/${id}`, {
      method: 'PATCH',
      body: data,
    }),

  updateDoctorSchedule: (id, data) =>
    apiRequest(`/doctors/${id}/schedule`, {
      method: 'PUT',
      body: data,
    }),
};
