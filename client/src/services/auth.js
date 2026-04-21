const API_BASE = '/api';

const SESSION_TOKEN_KEY = 'fawry_session_token';
const SESSION_EXPIRES_AT_KEY = 'fawry_session_expires_at';
const RETURN_TO_PATH_KEY = 'fawry_return_to_path';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await response.text();
  let data = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const error = new Error(data?.error || data?.message || `Request failed (${response.status})`);
    error.code = data?.code || `HTTP_${response.status}`;
    error.status = response.status;
    throw error;
  }

  return data;
}

export async function loginWithPin(pin) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

export async function logoutSession(token) {
  return request('/auth/logout', {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

export function storeSession(session) {
  localStorage.setItem(SESSION_TOKEN_KEY, session.token);
  localStorage.setItem(SESSION_EXPIRES_AT_KEY, session.expiresAt);
}

export function clearSession() {
  localStorage.removeItem(SESSION_TOKEN_KEY);
  localStorage.removeItem(SESSION_EXPIRES_AT_KEY);
}

export function getStoredSession() {
  const token = localStorage.getItem(SESSION_TOKEN_KEY);
  const expiresAt = localStorage.getItem(SESSION_EXPIRES_AT_KEY);

  if (!token || !expiresAt) {
    return null;
  }

  return {
    token,
    expiresAt,
    expiresAtMs: Date.parse(expiresAt),
  };
}

export function hasActiveStoredSession() {
  const session = getStoredSession();

  if (!session || Number.isNaN(session.expiresAtMs)) {
    return false;
  }

  return session.expiresAtMs > Date.now();
}

export function setReturnToPath(path) {
  if (path) {
    sessionStorage.setItem(RETURN_TO_PATH_KEY, path);
  }
}

export function getReturnToPath() {
  const path = sessionStorage.getItem(RETURN_TO_PATH_KEY);

  if (!path) {
    return '/';
  }

  sessionStorage.removeItem(RETURN_TO_PATH_KEY);
  return path;
}
