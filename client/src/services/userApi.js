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

export const userApi = {
  listUsers: (params) => apiRequest(`/users${buildQueryString(params)}`),

  getUser: (id) => apiRequest(`/users/${id}`),

  createUser: (payload) =>
    apiRequest('/users', {
      method: 'POST',
      body: payload,
    }),

  updateUser: (id, payload) =>
    apiRequest(`/users/${id}`, {
      method: 'PATCH',
      body: payload,
    }),

  changeUserRole: (id, role) =>
    apiRequest(`/users/${id}/role`, {
      method: 'PATCH',
      body: { role },
    }),

  changeUserStatus: (id, isActive) =>
    apiRequest(`/users/${id}/status`, {
      method: 'PATCH',
      body: { isActive },
    }),

  updateUserPermissions: (id, canPublishLabResults) =>
    apiRequest(`/users/${id}/permissions`, {
      method: 'PATCH',
      body: { canPublishLabResults },
    }),
};
