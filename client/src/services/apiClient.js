const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export class ApiClientError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code || 'API_ERROR';
    this.details = details || [];
  }
}

export async function apiRequest(path, options = {}) {
  const { body, headers = {}, skipUnauthorizedCallback = false, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: isFormData ? body : JSON.stringify(body) } : {}),
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (response.status === 401 && !skipUnauthorizedCallback && unauthorizedHandler) {
      unauthorizedHandler();
    }

    const message = payload?.error?.message || `Request failed with status ${response.status}`;
    throw new ApiClientError(message, {
      status: response.status,
      code: payload?.error?.code,
      details: payload?.error?.details,
    });
  }

  return payload;
}
