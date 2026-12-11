import { apiRequest } from './apiClient';

export const settingsApi = {
  getSettings() {
    return apiRequest('/settings');
  },

  getPublicSettings() {
    return apiRequest('/settings/public', {
      skipUnauthorizedCallback: true,
    });
  },

  updateSettings(payload) {
    return apiRequest('/settings', {
      method: 'PATCH',
      body: payload,
    });
  },
};
