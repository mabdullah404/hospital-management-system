import { apiRequest } from './apiClient';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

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

export const labApi = {
  getLabs: (params) => apiRequest(`/labs${buildQueryString(params)}`),

  createLabOrder: (data) =>
    apiRequest('/labs', {
      method: 'POST',
      body: data,
    }),

  getLabById: (id) => apiRequest(`/labs/${id}`),

  updateLabStatus: (id, status) =>
    apiRequest(`/labs/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),

  updateLabResults: (id, data) =>
    apiRequest(`/labs/${id}/results`, {
      method: 'PATCH',
      body: data,
    }),

  uploadLabAttachment: (id, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest(`/labs/${id}/attachments`, {
      method: 'POST',
      body: formData,
    });
  },

  getFileDownloadUrl: (fileId) => `${API_BASE_URL}/files/${fileId}`,
};
