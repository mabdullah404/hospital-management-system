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

export const reportsApi = {
  getAdminOverview() {
    return apiRequest('/reports/admin-overview');
  },

  getFinancialReport(params = {}) {
    return apiRequest(`/reports/financial${toQueryString(params)}`);
  },

  getAppointmentReport(params = {}) {
    return apiRequest(`/reports/appointments${toQueryString(params)}`);
  },
};
