/**
 * API client. Auth lives in HTTP-only cookies set by the server — nothing
 * sensitive is stored in JS. Mutations send the CSRF double-submit token read
 * from the readable `acw_csrf` cookie. A 401 triggers one silent refresh and a
 * retry; if that fails the app shows the session-expired screen.
 */
export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const readCookie = (name) => document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.split('=').slice(1).join('=');
let csrfPromise = null;
async function csrfToken() {
  const existing = readCookie('acw_csrf');
  if (existing) return decodeURIComponent(existing);
  csrfPromise ||= fetch('/api/v1/auth/csrf', { credentials: 'include' }).then((r) => r.json()).then((j) => j.data.csrfToken).finally(() => { csrfPromise = null; });
  return csrfPromise;
}

let refreshPromise = null;
const listeners = new Set();
export const onSessionExpired = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

async function refreshSession() {
  refreshPromise ||= (async () => {
    const res = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'X-CSRF-Token': await csrfToken() } });
    return res.ok;
  })().finally(() => { setTimeout(() => { refreshPromise = null; }, 0); });
  return refreshPromise;
}

const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/logout', '/auth/forgot-password', '/auth/reset-password', '/auth/invitations'];

export async function api(path, { method = 'GET', body, headers = {}, raw = false, _retry = false, signal } = {}) {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const h = { Accept: 'application/json', ...headers };
  if (body !== undefined && !isForm) h['Content-Type'] = 'application/json';
  if (method !== 'GET') h['X-CSRF-Token'] = await csrfToken();
  let res;
  try {
    res = await fetch(`/api/v1${path}`, { method, credentials: 'include', headers: h, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body), signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError('Cannot reach the server. Check your connection.', 0, 'NETWORK');
  }
  if (res.status === 401 && !_retry && !NO_REFRESH.some((p) => path.startsWith(p))) {
    if (await refreshSession()) return api(path, { method, body, headers, raw, _retry: true, signal });
    listeners.forEach((fn) => fn());
  }
  if (res.status === 403 && !_retry) {
    const clone = res.clone();
    const j = await clone.json().catch(() => null);
    if (j?.error?.code === 'CSRF_FAILED') {
      document.cookie = 'acw_csrf=; Max-Age=0; path=/';
      return api(path, { method, body, headers, raw, _retry: true, signal });
    }
  }
  if (raw && res.ok) return res;
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) {
    const e = json?.error || {};
    throw new ApiError(e.message || `Request failed (${res.status})`, res.status, e.code, e.details);
  }
  return json?.meta ? { data: json.data, meta: json.meta } : json?.data;
}

/** Downloads/opens a protected file (PDF/CSV) using the cookie session. */
export async function openFile(path, { download = false, filename } = {}) {
  const res = await api(path, { raw: true });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const name = filename || res.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/)?.[1] || 'download';
  if (download) {
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  } else {
    window.open(url, '_blank', 'noopener');
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Converts a plain object (+ files) to FormData; arrays/objects are JSON-encoded. */
export function toFormData(values, files = {}) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return;
    fd.append(k, typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : String(v));
  });
  Object.entries(files).forEach(([field, list]) => (list || []).forEach((f) => fd.append(field, f)));
  return fd;
}
