import { apiRequest } from './apiClient';

export const settingsApi = {
  getSettings() {
    return apiRequest('/settings');
  },

  updateSettings(payload) {
    return apiRequest('/settings', {
      method: 'PATCH',
      body: payload,
    });
  },
};
