'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth0 } from '@auth0/auth0-react';
import { Icon } from '@/components/Icon';
import { AUTH0_AUDIENCE, AUTH0_ENABLED } from '@/lib/auth0-config';

export default function LoginPage() {
  const { isAuthenticated, loginWithRedirect } = useAuth0();
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      if (isAuthenticated) {
        router.replace('/dashboard');
      } else {
        setIsLoading(false);
      }
    };
    checkAuth();
  }, [isAuthenticated, router]);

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
          {/* Acceso principal con Auth0 */}
          <div className="login-form-head">
            <span className="ha-icon-box"><Icon name="shield" size={20} /></span>
            <div>
              <h2>Iniciar sesión</h2>
              <p className="muted small" style={{ margin: '2px 0 0' }}>Accede con tu cuenta de Auth0.</p>
            </div>
          </div>

          <div className="login-auth0-box">
            <button
              type="button"
              className="btn login-auth0-btn"
              onClick={() => loginWithRedirect({
                appState: { returnTo: '/dashboard' },
                authorizationParams: {
                  audience: AUTH0_AUDIENCE,
                  scope: 'openid profile email',
                },
              })}>
              <Icon name="shield" size={17} /> Continuar con Auth0
            </button>
          </div>

          <div className="login-divider" aria-hidden="true">
            <span>o inicia con tu correo</span>
          </div>

          {/* Ya no mostramos el formulario clásico ni las credenciales demo */}
          {/* <form onSubmit={submit}> */}

          {/* <div className="login-switch-row"> */}
            {/* <span className="small muted">{mode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}</span> */ }
            {/* <button type="button" className="ha-link-btn" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}> }}
              {mode === 'login' ? 'Registrarme' : 'Iniciar sesión'}
            {/* */} />
          {/* </div> */}

          {/* <div className="login-demo-box"> */}
            {/* <span className="small muted">Credenciales demo</span> */}
            {/* <div className="login-demo-creds"> */}
              {/* <code>demo@healthagent.com</code> */}
              {/* <span className="muted">/</span> */}
              {/* <code>Demo1234!</code> */ }
            {/* } */ }
          {/* </div> */}

          {/* <div className="login-footer-note muted small">Health Agent · Apoyo orientativo en salud · Solo datos de demostración</p> */ }
        </div>
      </div>
    </div>
  );
}