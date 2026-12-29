'use client';
import { useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Auth0Provider, useAuth0 } from '@auth0/auth0-react';
import { API_URL, clearSession, getAuthProvider, getToken, setAuth0TokenGetter, setSession } from '@/lib/api';
import { AUTH0_AUDIENCE, AUTH0_CLIENT_ID, AUTH0_DOMAIN, AUTH0_ENABLED } from '@/lib/auth0-config';

function reportAuthError(message: string) {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem('ha_auth_error', message);
  window.dispatchEvent(new CustomEvent('ha-auth-error', { detail: message }));
}

function clearAuthError() {
  if (typeof window === 'undefined') return;
  sessionStorage.removeItem('ha_auth_error');
}

function Auth0SessionBridge({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated, error, getAccessTokenSilently } = useAuth0();
  const router = useRouter();
  const syncingRef = useRef(false);

  useEffect(() => {
    setAuth0TokenGetter(async () => {
      try {
        const token = await getAccessTokenSilently({
          authorizationParams: { audience: AUTH0_AUDIENCE, scope: 'openid profile email' },
        });
        return token || null;
      } catch {
        return null;
      }
    });
    return () => setAuth0TokenGetter(null);
  }, [getAccessTokenSilently]);

  useEffect(() => {
    if (isLoading || syncingRef.current) return;

    async function syncSession() {
      syncingRef.current = true;
      let wasPending = sessionStorage.getItem('auth0_login_pending') === '1';
      try {
        const search = typeof window !== 'undefined' ? window.location.search : '';
        const params = new URLSearchParams(search);
        const hasCallback = params.has('code') && params.has('state');
        const pending = sessionStorage.getItem('auth0_login_pending') === '1';
        wasPending = pending || hasCallback;

        if (error) {
          sessionStorage.removeItem('auth0_login_pending');
          const desc = (error as any)?.error_description || error.message || 'No se pudo iniciar sesión con Auth0';
          reportAuthError(`Auth0: ${desc}`);
          if (window.location.pathname !== '/login') router.replace('/login');
          return;
        }

        if (isAuthenticated) {
          // No sobrescribir una sesión local explícita (demo/clásica) salvo que el usuario acabe de entrar por Auth0.
          const shouldSync = getAuthProvider() !== 'local' || pending || hasCallback;
          if (!shouldSync) return;

          const accessToken = await getAccessTokenSilently({
            authorizationParams: { audience: AUTH0_AUDIENCE, scope: 'openid profile email' },
          });
          if (!accessToken) return;

          const meRes = await fetch(`${API_URL}/api/auth/me`, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (!meRes.ok) {
            let detail = `Error ${meRes.status}`;
            try {
              const body = await meRes.json();
              if (body?.detail) detail = body.detail;
            } catch { /* respuesta no JSON */ }
            throw new Error(
              `Auth0 autenticó tu cuenta, pero la API la rechazó (${detail}). Revisa AUTH0_DOMAIN y AUTH0_AUDIENCE en el backend.`
            );
          }
          const me = await meRes.json();
          setSession(accessToken, me, 'auth0');
          sessionStorage.removeItem('auth0_login_pending');
          clearAuthError();

          const currentPath = window.location.pathname;
          if (hasCallback || pending || currentPath === '/login' || currentPath === '/') {
            router.replace('/dashboard');
          }
          return;
        }

        // Auth0 terminó de inicializar sin sesión SSO activa.
        if (getAuthProvider() === 'auth0') {
          // Si aún tenemos un JWT de Auth0 vigente en localStorage, comprobarlo antes de cerrar sesión
          // (evita cierres de sesión al recargar cuando se bloquean cookies de terceros en el iframe silencioso).
          const existing = getToken();
          if (existing) {
            try {
              const meRes = await fetch(`${API_URL}/api/auth/me`, {
                headers: { Authorization: `Bearer ${existing}` },
              });
              if (meRes.ok) return;
            } catch {
              // Error de red: conservar sesión local hasta la próxima llamada a la API.
              return;
            }
          }
          clearSession();
          const currentPath = window.location.pathname;
          if (currentPath !== '/' && currentPath !== '/login') {
            router.replace('/login');
          }
        }
      } catch (err: any) {
        sessionStorage.removeItem('auth0_login_pending');
        if (getAuthProvider() !== 'local' || wasPending) {
          const msg = err?.message || 'No se pudo completar el inicio de sesión con Auth0.';
          reportAuthError(msg);
          if (window.location.pathname !== '/login') router.replace('/login');
        }
      } finally {
        syncingRef.current = false;
      }
    }

    syncSession();
  }, [isLoading, isAuthenticated, error, getAccessTokenSilently, router]);

  return <>{children}</>;
}

export function Auth0SessionProvider({ children }: { children: React.ReactNode }) {
  const onRedirectCallback = useCallback((appState?: { returnTo?: string }) => {
    // Marca que el retorno de Auth0 requiere sincronizar sesión con el backend antes de navegar.
    sessionStorage.setItem('auth0_login_pending', '1');
    const target = appState?.returnTo && appState.returnTo.startsWith('/') ? appState.returnTo : '/dashboard';
    window.history.replaceState({}, document.title, target);
  }, []);

  if (!AUTH0_ENABLED) {
    return <>{children}</>;
  }

  return (
    <Auth0Provider
      domain={AUTH0_DOMAIN}
      clientId={AUTH0_CLIENT_ID}
      authorizationParams={{
        audience: AUTH0_AUDIENCE,
        scope: 'openid profile email',
      }}
      onRedirectCallback={onRedirectCallback}
    >
      <Auth0SessionBridge>{children}</Auth0SessionBridge>
    </Auth0Provider>
  );
}
