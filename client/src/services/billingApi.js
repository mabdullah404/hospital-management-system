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

export const billingApi = {
  getInvoices(params = {}) {
    return apiRequest(`/invoices${toQueryString(params)}`);
  },

  createInvoice(payload) {
    return apiRequest('/invoices', {
      method: 'POST',
      body: payload,
    });
  },

  getInvoice(id) {
    return apiRequest(`/invoices/${id}`);
  },

  updateDraftInvoice(id, payload) {
    return apiRequest(`/invoices/${id}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  issueInvoice(id) {
    return apiRequest(`/invoices/${id}/issue`, {
      method: 'PATCH',
    });
  },

  recordPayment(id, payload) {
    return apiRequest(`/invoices/${id}/payments`, {
      method: 'POST',
      body: payload,
    });
  },

  voidInvoice(id, payload) {
    return apiRequest(`/invoices/${id}/void`, {
      method: 'PATCH',
      body: payload,
    });
  },

  refundInvoice(id, payload) {
    return apiRequest(`/invoices/${id}/refund`, {
      method: 'POST',
      body: payload,
    });
  },

  createStripeCheckout(id) {
    return apiRequest(`/invoices/${id}/stripe-checkout`, {
      method: 'POST',
    });
  },
};
