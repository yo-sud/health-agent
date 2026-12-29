export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export type AuthProvider = 'local' | 'auth0';

type TokenGetter = () => Promise<string | null>;
let auth0TokenGetter: TokenGetter | null = null;

export function setAuth0TokenGetter(getter: TokenGetter | null) {
  auth0TokenGetter = getter;
}

export function getAuthProvider(): AuthProvider {
  if (typeof window === 'undefined') return 'local';
  return localStorage.getItem('auth_provider') === 'auth0' ? 'auth0' : 'local';
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

export function setSession(token: string, user: any, provider: AuthProvider = 'local') {
  localStorage.setItem('token', token);
  localStorage.setItem('user', JSON.stringify(user));
  localStorage.setItem('auth_provider', provider);
}

export function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  localStorage.removeItem('auth_provider');
}

export function getUser() {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('user');
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function resolveToken(): Promise<string | null> {
  let token = getToken();
  if (getAuthProvider() === 'auth0' && auth0TokenGetter) {
    try {
      const fresh = await auth0TokenGetter();
      if (fresh) {
        token = fresh;
        if (typeof window !== 'undefined') localStorage.setItem('token', fresh);
      }
    } catch {
      // Se mantiene el último token conocido; el backend responderá 401 si expiró.
    }
  }
  return token;
}

export async function apiFetch(path: string, options: RequestInit = {}) {
  const token = await resolveToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> || {}),
  };
  if (!isFormData) headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = data?.detail || data?.message || `Error ${res.status}`;
    throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
  }
  return data;
}
