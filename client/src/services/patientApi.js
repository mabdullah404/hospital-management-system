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

export const patientApi = {
  listPatients: (params) => apiRequest(`/patients${buildQueryString(params)}`),

  getPatient: (id) => apiRequest(`/patients/${id}`),

  registerPatient: (payload) =>
    apiRequest('/patients', {
      method: 'POST',
      body: payload,
    }),

  updatePatient: (id, payload) =>
    apiRequest(`/patients/${id}`, {
      method: 'PATCH',
      body: payload,
    }),

  getMyPatientProfile: () => apiRequest('/patients/me'),

  updateMyPatientProfile: (payload) =>
    apiRequest('/patients/me', {
      method: 'PATCH',
      body: payload,
    }),
};
