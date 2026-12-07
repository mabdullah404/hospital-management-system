import { apiRequest } from './apiClient';

function toQueryString(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value));
    }
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

export const admissionApi = {
  getAdmissions(params = {}) {
    return apiRequest(`/admissions${toQueryString(params)}`);
  },

  getAdmission(id) {
    return apiRequest(`/admissions/${id}`);
  },

  createAdmission(payload) {
    return apiRequest('/admissions', {
      method: 'POST',
      body: payload,
    });
  },

  cancelAdmission(id) {
    return apiRequest(`/admissions/${id}/cancel`, {
      method: 'PATCH',
    });
  },

  admitPatient(id, bedId) {
    return apiRequest(`/admissions/${id}/admit`, {
      method: 'PATCH',
      body: { bedId },
    });
  },

  startCare(id) {
    return apiRequest(`/admissions/${id}/start-care`, {
      method: 'PATCH',
    });
  },

  transferBed(id, payload) {
    return apiRequest(`/admissions/${id}/transfer-bed`, {
      method: 'PATCH',
      body: payload,
    });
  },

  initiateDischarge(id, dischargeSummary) {
    return apiRequest(`/admissions/${id}/discharge-initiate`, {
      method: 'PATCH',
      body: { dischargeSummary },
    });
  },

  nursingClear(id) {
    return apiRequest(`/admissions/${id}/nursing-clear`, {
      method: 'PATCH',
    });
  },

  billingClear(id) {
    return apiRequest(`/admissions/${id}/billing-clear`, {
      method: 'PATCH',
    });
  },

  finalizeDischarge(id) {
    return apiRequest(`/admissions/${id}/discharge`, {
      method: 'PATCH',
    });
  },
};
