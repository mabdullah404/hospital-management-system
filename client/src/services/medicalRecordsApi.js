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

export const medicalRecordsApi = {
  recordVitals: (data) =>
    apiRequest('/vitals', {
      method: 'POST',
      body: data,
    }),

  getPatientVitals: (patientId, params) =>
    apiRequest(`/patients/${patientId}/vitals${buildQueryString(params)}`),

  getPatientEmr: (patientId) => apiRequest(`/patients/${patientId}/emr`),

  getEncounters: (params) => apiRequest(`/encounters${buildQueryString(params)}`),

  createEncounter: (data) =>
    apiRequest('/encounters', {
      method: 'POST',
      body: data,
    }),

  getEncounterById: (id) => apiRequest(`/encounters/${id}`),

  updateDraftEncounter: (id, data) =>
    apiRequest(`/encounters/${id}`, {
      method: 'PATCH',
      body: data,
    }),

  finalizeEncounter: (id, data = {}) =>
    apiRequest(`/encounters/${id}/finalize`, {
      method: 'PATCH',
      body: data,
    }),

  addEncounterAddendum: (id, data) =>
    apiRequest(`/encounters/${id}/addendums`, {
      method: 'POST',
      body: data,
    }),
};
