import { apiRequest } from './apiClient';

export const authApi = {
  login: (credentials) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: credentials,
      skipUnauthorizedCallback: true,
    }),

  register: (payload) =>
    apiRequest('/auth/register', {
      method: 'POST',
      body: payload,
      skipUnauthorizedCallback: true,
    }),

  forgotPassword: (payload) =>
    apiRequest('/auth/forgot-password', {
      method: 'POST',
      body: payload,
      skipUnauthorizedCallback: true,
    }),

  resetPassword: (payload) =>
    apiRequest('/auth/reset-password', {
      method: 'POST',
      body: payload,
      skipUnauthorizedCallback: true,
    }),

  logout: () =>
    apiRequest('/auth/logout', {
      method: 'POST',
      skipUnauthorizedCallback: true,
    }),

  getMe: () =>
    apiRequest('/auth/me', {
      method: 'GET',
      skipUnauthorizedCallback: true,
    }),

  updateProfile: (payload) =>
    apiRequest('/users/me', {
      method: 'PATCH',
      body: payload,
    }),

  changePassword: (payload) =>
    apiRequest('/auth/change-password', {
      method: 'PATCH',
      body: payload,
    }),

  probeProtectedRoute: (probePath) =>
    apiRequest(probePath, {
      method: 'GET',
    }),
};
