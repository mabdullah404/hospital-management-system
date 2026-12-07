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

export const prescriptionApi = {
  getPrescriptions: (params) => apiRequest(`/prescriptions${buildQueryString(params)}`),

  createPrescription: (data) =>
    apiRequest('/prescriptions', {
      method: 'POST',
      body: data,
    }),

  getPrescriptionById: (id) => apiRequest(`/prescriptions/${id}`),

  updateDraftPrescription: (id, data) =>
    apiRequest(`/prescriptions/${id}`, {
      method: 'PATCH',
      body: data,
    }),

  finalizePrescription: (id) =>
    apiRequest(`/prescriptions/${id}/finalize`, {
      method: 'PATCH',
    }),
};
