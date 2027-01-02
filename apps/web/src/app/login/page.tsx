'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth0 } from '@auth0/auth0-react';
import { Icon } from '@/components/Icon';
import { AUTH0_AUDIENCE, AUTH0_ENABLED } from '@/lib/auth0-config';

export default function LoginPage() {
  const { isAuthenticated, isLoading, loginWithRedirect } = useAuth0();
  const router = useRouter();
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isAuthenticated) {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, router]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = sessionStorage.getItem('ha_auth_error');
    if (saved) setError(saved);

    const onAuthError = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setError(detail || 'No se pudo iniciar sesión con Auth0.');
      setRedirecting(false);
    };
    window.addEventListener('ha-auth-error', onAuthError);
    return () => window.removeEventListener('ha-auth-error', onAuthError);
  }, []);

  const handleAuth0Login = async () => {
    if (!AUTH0_ENABLED || redirecting) return;
    setError('');
    setRedirecting(true);
    sessionStorage.setItem('auth0_login_pending', '1');
    try {
      await loginWithRedirect({
        appState: { returnTo: '/dashboard' },
        authorizationParams: {
          audience: AUTH0_AUDIENCE,
          scope: 'openid profile email',
        },
      });
    } catch (err: any) {
      sessionStorage.removeItem('auth0_login_pending');
      setRedirecting(false);
      setError(err?.message || 'No se pudo conectar con Auth0. Inténtalo nuevamente.');
    }
  };

  return (
    <div className="login-page">
      <div className="login-shell">
        <div className="login-brand">
          <div className="login-brand-top">
            <span className="login-logo-box"><Icon name="heartPulse" size={24} /></span>
            <span className="login-brand-pill">No diagnóstico ni receta</span>
          </div>
          <h1>Health Agent</h1>
          <p className="login-lead">Un asistente para registrar cómo te sientes y preparar tu próxima consulta médica.</p>
        </div>

        <div className="login-form-panel">
          <div className="login-form-head">
            <span className="ha-icon-box"><Icon name="shield" size={20} /></span>
            <div>
              <h2>Iniciar sesión</h2>
              <p className="muted small" style={{ margin: '2px 0 0' }}>Accede con tu cuenta de Auth0.</p>
            </div>
          </div>

          {!AUTH0_ENABLED && (
            <p className="small" style={{ color: '#b91c1c', margin: '0 0 12px' }}>
              Auth0 no está configurado en este entorno. Revisa NEXT_PUBLIC_AUTH0_DOMAIN, NEXT_PUBLIC_AUTH0_CLIENT_ID y NEXT_PUBLIC_AUTH0_AUDIENCE en Vercel.
            </p>
          )}

          {error && (
            <p className="small" role="alert" style={{ color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 10px', margin: '0 0 12px' }}>
              {error}
            </p>
          )}

          <div className="login-auth0-box">
            <button
              type="button"
              className="btn login-auth0-btn"
              disabled={!AUTH0_ENABLED || isLoading || redirecting}
              onClick={handleAuth0Login}
            >
              <Icon name="shield" size={17} /> {redirecting ? 'Redirigiendo a Auth0...' : 'Continuar con Auth0'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
