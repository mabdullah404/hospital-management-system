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

export const pharmacyApi = {
  getMedications(params = {}) {
    return apiRequest(`/pharmacy/medications${toQueryString(params)}`);
  },

  createMedication(payload) {
    return apiRequest('/pharmacy/medications', {
      method: 'POST',
      body: payload,
    });
  },

  updateMedication(id, payload) {
    return apiRequest(`/pharmacy/medications/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  adjustStock(id, payload) {
    return apiRequest(`/pharmacy/medications/${id}/stock`, {
      method: 'PATCH',
      body: payload,
    });
  },

  getDispenseQueue(params = {}) {
    return apiRequest(`/pharmacy/dispense-queue${toQueryString(params)}`);
  },

  dispensePrescription(id, payload) {
    return apiRequest(`/pharmacy/prescriptions/${id}/dispense`, {
      method: 'PATCH',
      body: payload,
    });
  },
};
