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

export const departmentApi = {
  getDepartments: (params) => apiRequest(`/departments${buildQueryString(params)}`),

  createDepartment: (data) =>
    apiRequest('/departments', {
      method: 'POST',
      body: data,
    }),

  updateDepartment: (id, data) =>
    apiRequest(`/departments/${id}`, {
      method: 'PATCH',
      body: data,
    }),
};
