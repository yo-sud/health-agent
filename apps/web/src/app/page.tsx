'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth0 } from '@auth0/auth0-react';
import { Icon } from '@/components/Icon';
import { getToken } from '@/lib/api';
import { AUTH0_AUDIENCE, AUTH0_ENABLED } from '@/lib/auth0-config';

export default function LandingPage() {
  const { isAuthenticated, isLoading, loginWithRedirect } = useAuth0();
  const router = useRouter();
  const [hasToken, setHasToken] = useState(false);
  const [loadingMode, setLoadingMode] = useState<'login' | 'signup' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setHasToken(Boolean(getToken()));
  }, [isAuthenticated]);

  const startAuth0 = async (mode: 'login' | 'signup') => {
    if (!AUTH0_ENABLED || loadingMode) return;
    setError('');
    setLoadingMode(mode);
    sessionStorage.setItem('auth0_login_pending', '1');
    try {
      await loginWithRedirect({
        appState: { returnTo: '/dashboard' },
        authorizationParams: {
          audience: AUTH0_AUDIENCE,
          scope: 'openid profile email',
          ...(mode === 'signup' ? { screen_hint: 'signup' } : {}),
        },
      });
    } catch (err: any) {
      sessionStorage.removeItem('auth0_login_pending');
      setLoadingMode(null);
      setError(err?.message || 'No se pudo conectar con Auth0. Inténtalo nuevamente.');
    }
  };

  const loggedIn = isAuthenticated || hasToken;

  return (
    <main className="landing-page">
      <section className="landing-hero">
        <div className="landing-hero-content">
          <div className="landing-pill-row">
            <span className="landing-logo-box"><Icon name="heartPulse" size={24} /></span>
            <span className="landing-badge">Apoyo orientativo · No diagnóstico ni receta</span>
          </div>

          <h1>Health Agent</h1>
          <p className="landing-lead">
            Un asistente para registrar cómo te sientes, ordenar tus síntomas y preparar tu próxima consulta médica.
          </p>

          {error && (
            <p className="small" role="alert" style={{ color: '#b91c1c', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '8px 12px', margin: '0 0 14px' }}>
              {error}
            </p>
          )}

          {!AUTH0_ENABLED && (
            <p className="small" style={{ color: '#b91c1c', margin: '0 0 14px' }}>
              Auth0 no está configurado en este entorno. Revisa las variables NEXT_PUBLIC_AUTH0_* en Vercel.
            </p>
          )}

          <div className="landing-actions">
            {loggedIn ? (
              <button type="button" className="btn landing-btn-primary" onClick={() => router.push('/dashboard')}>
                Ir a mi panel <Icon name="arrowRight" size={17} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn landing-btn-primary"
                  disabled={!AUTH0_ENABLED || isLoading || loadingMode !== null}
                  onClick={() => startAuth0('login')}
                >
                  <Icon name="user" size={17} />
                  {loadingMode === 'login' ? 'Redirigiendo...' : 'Iniciar sesión'}
                </button>
                <button
                  type="button"
                  className="btn landing-btn-secondary"
                  disabled={!AUTH0_ENABLED || isLoading || loadingMode !== null}
                  onClick={() => startAuth0('signup')}
                >
                  {loadingMode === 'signup' ? 'Abriendo registro...' : 'Registrarse'}
                </button>
              </>
            )}
          </div>

          <p className="muted small landing-auth-note">
            <Icon name="shield" size={14} /> Acceso seguro con Auth0 (puedes entrar con tu cuenta de Google o tu correo).
          </p>
        </div>
      </section>

      <section className="landing-features" aria-label="Características">
        <div className="landing-feature">
          <span className="ha-icon-box"><Icon name="clipboard" size={20} /></span>
          <h2>Check-ins sencillos</h2>
          <p>Registra síntomas, energía y estado de ánimo en segundos, sin formularios largos.</p>
        </div>
        <div className="landing-feature">
          <span className="ha-icon-box"><Icon name="fileText" size={20} /></span>
          <h2>Resumen para tu médico</h2>
          <p>Ordena lo que has sentido en los últimos días para aprovechar mejor tu consulta.</p>
        </div>
        <div className="landing-feature">
          <span className="ha-icon-box"><Icon name="shield" size={20} /></span>
          <h2>Tus datos protegidos</h2>
          <p>Autenticación gestionada por Auth0 y acceso individual a tu historial.</p>
        </div>
      </section>

      <p className="landing-footer muted small">
        Health Agent es una herramienta de apoyo y organización personal. No sustituye el criterio ni el diagnóstico de un profesional de la salud.
      </p>
    </main>
  );
}
