// Shared helper for all requests to the backend.
// Use it instead of calling fetch directly:
//
//   import { api } from '../api';
//   const tasks = await api.get(`/children/${childId}/tasks`);
//   await api.post(`/children/${childId}/tasks`, { title, dueDate });
//
// It adds the login token, sends and reads JSON, and throws an Error with the
// server's message when the response is not successful.

const TOKEN_KEY = 'hive_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

// Sent when the server answers 401 (token missing, invalid or expired),
// so that the app can return to the login page.
export const UNAUTHORIZED_EVENT = 'hive:unauthorized';

async function request(method, path, { body, formData, responseType = 'json' } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      // A file upload (FormData) is sent as it is: the browser sets the
      // multipart Content-Type itself.
      body: formData ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new Error('Could not reach the server. Is the backend running?');
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    if (response.status === 401 && path !== '/auth/login') {
      setToken(null);
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    const error = new Error((data && data.error) || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  if (responseType === 'blob') {
    return response.blob();
  }

  // 204 No Content has no body.
  return response.status === 204 ? null : response.json().catch(() => null);
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, { body: body ?? {} }),
  patch: (path, body) => request('PATCH', path, { body: body ?? {} }),
  delete: (path) => request('DELETE', path),
  // M6 – send a file:  api.upload(`/children/${childId}/documents`, formData)
  upload: (path, formData) => request('POST', path, { formData }),
  // M6 – read a file with the login token, for viewing or downloading it
  getBlob: (path) => request('GET', path, { responseType: 'blob' }),
};
