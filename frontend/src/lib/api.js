const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getToken() {
  return localStorage.getItem('gq_token') || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('gq_token', token);
  } else {
    localStorage.removeItem('gq_token');
  }
}

export async function apiRequest(path, { method = 'GET', body, isForm = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!isForm && body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: isForm ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.headers.get('content-type')?.includes('application/pdf')) {
    if (!res.ok) throw new Error('Failed to download PDF');
    return res.blob();
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const detail = data?.detail;
    const message =
      typeof detail === 'string'
        ? detail
        : detail?.message || (Array.isArray(detail) ? detail[0]?.msg : `Request failed (${res.status})`);
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  get: (p) => apiRequest(p),
  post: (p, body) => apiRequest(p, { method: 'POST', body }),
  put: (p, body) => apiRequest(p, { method: 'PUT', body }),
  patch: (p, body) => apiRequest(p, { method: 'PATCH', body }),
  del: (p) => apiRequest(p, { method: 'DELETE' }),
  upload: (p, formData) => apiRequest(p, { method: 'POST', body: formData, isForm: true }),
};
