/** Minimal fetch wrapper for the public API (no auth, no cookies needed). */
export class ApiError extends Error {
  constructor(message, status, code, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function api(path, { method = 'GET', body, headers } = {}) {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let res;
  try {
    res = await fetch(`/api/v1${path}`, {
      method,
      headers: { Accept: 'application/json', ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
    });
  } catch {
    throw new ApiError('We could not reach the server. Check your connection and try again.', 0, 'NETWORK');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) {
    const e = json?.error || {};
    throw new ApiError(e.message || 'Something went wrong. Please try again.', res.status, e.code, e.details);
  }
  return json?.data;
}
