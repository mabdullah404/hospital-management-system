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

export const wardApi = {
  getWardsAndBeds(params = {}) {
    return apiRequest(`/wards/beds${toQueryString(params)}`);
  },

  createWard(payload) {
    return apiRequest('/wards', {
      method: 'POST',
      body: payload,
    });
  },

  updateWard(id, payload) {
    return apiRequest(`/wards/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  createBed(wardId, payload) {
    return apiRequest(`/wards/${wardId}/beds`, {
      method: 'POST',
      body: payload,
    });
  },

  updateBedStatus(bedId, status) {
    return apiRequest(`/wards/beds/${bedId}/status`, {
      method: 'PATCH',
      body: { status },
    });
  },
};
