'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth0 } from '@auth0/auth0-react';
import { apiFetch, setSession } from '@/lib/api';
import { AUTH0_AUDIENCE, AUTH0_ENABLED } from '@/lib/auth0-config';
import { Icon } from '@/components/Icon';

export default function LoginPage() {
  const router = useRouter();
  const { loginWithRedirect } = useAuth0();
  const [mode, setMode] = useState<'login'|'register'>('login');
  const [email, setEmail] = useState('demo@healthagent.com');
  const [password, setPassword] = useState('Demo1234!');
  const [fullName, setFullName] = useState('Usuario Demo');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [auth0Loading, setAuth0Loading] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem('ha_auth_error');
    if (saved) setError(saved);
    function onAuthError(ev: Event) {
      const detail = (ev as CustomEvent<string>).detail;
      if (detail) {
        setError(detail);
        setAuth0Loading(false);
      }
    }
    window.addEventListener('ha-auth-error', onAuthError);
    return () => window.removeEventListener('ha-auth-error', onAuthError);
  }, []);

  async function handleAuth0Login() {
    if (!AUTH0_ENABLED) return;
    setError('');
    setAuth0Loading(true);
    try {
      sessionStorage.removeItem('ha_auth_error');
      sessionStorage.setItem('auth0_login_pending', '1');
      await loginWithRedirect({
        appState: { returnTo: '/dashboard' },
        authorizationParams: {
          redirect_uri: window.location.origin,
          audience: AUTH0_AUDIENCE,
          scope: 'openid profile email',
        },
      });
    } catch (err: any) {
      sessionStorage.removeItem('auth0_login_pending');
      setError(err?.message || 'No se pudo iniciar sesión con Auth0');
      setAuth0Loading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const path = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body: any = { email, password };
      if (mode === 'register') body.full_name = fullName;
      const data = await apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
      setSession(data.access_token, data.user, 'local');
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Error');
    } finally { setLoading(false); }
  }

  async function demoLogin() {
    setEmail('demo@healthagent.com');
    setPassword('Demo1234!');
    setError(''); setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: 'demo@healthagent.com', password: 'Demo1234!' }),
      });
      setSession(data.access_token, data.user, 'local');
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Error');
    } finally { setLoading(false); }
  }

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

          <div className="login-how">
            <h3>¿Cómo funciona?</h3>
            <div className="login-steps">
              <div className="login-step">
                <span className="login-step-num">1</span>
                <div><strong>Registra</strong> tu malestar en un check-in rápido (síntoma, intensidad, notas).</div>
              </div>
              <div className="login-step">
                <span className="login-step-num">2</span>
                <div><strong>Revisa</strong> tu historial y tendencias en el inicio.</div>
              </div>
              <div className="login-step">
                <span className="login-step-num">3</span>
                <div><strong>Genera</strong> un resumen claro para llevar a tu consulta médica.</div>
              </div>
            </div>
          </div>

          <div className="login-safety-note">
            <Icon name="shield" size={18} />
            <span><strong>Importante:</strong> esta herramienta no diagnostica ni receta. Ante señales de alarma, busca atención médica.</span>
          </div>
        </div>

        <div className="login-form-panel">
          <div className="login-form-head">
            <span className="ha-icon-box"><Icon name={mode === 'login' ? 'user' : 'clipboard'} size={20} /></span>
            <div>
              <h2>{mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}</h2>
              <p className="muted small" style={{ margin: '2px 0 0' }}>Ingresa para comenzar a usar el agente.</p>
            </div>
          </div>

          {error && <div className="alert">{error}</div>}

          {mode === 'login' && AUTH0_ENABLED && (
            <>
              <button
                type="button"
                className="btn login-auth0-btn"
                disabled={auth0Loading || loading}
                onClick={handleAuth0Login}
              >
                <Icon name="shield" size={17} />
                {auth0Loading ? 'Redirigiendo a Auth0...' : 'Continuar con Auth0'}
              </button>
              <div className="login-divider" aria-hidden="true">
                <span>o entra con tu correo</span>
              </div>
            </>
          )}

          <form onSubmit={submit}>
            {mode === 'register' && (
              <div className="field">
                <label>Nombre completo</label>
                <input value={fullName} onChange={e => setFullName(e.target.value)} required minLength={2} maxLength={120} />
              </div>
            )}
            <div className="field">
              <label>Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
            </div>
            <div className="field">
              <label>Contraseña</label>
              <div className="ha-pass-wrap">
                <input type={showPass ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
                <button type="button" className="ha-pass-toggle" onClick={() => setShowPass((v) => !v)} aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
                  {showPass ? 'Ocultar' : 'Ver'}
                </button>
              </div>
            </div>
            <button className="btn login-submit-btn" disabled={loading} type="submit">
              {loading ? 'Procesando...' : (mode === 'login' ? 'Entrar' : 'Crear cuenta')}
            </button>
          </form>

          {mode === 'login' && (
            <button type="button" className="btn secondary login-demo-btn" disabled={loading} onClick={demoLogin}>
              <Icon name="sparkles" size={16} /> Entrar con cuenta demo
            </button>
          )}

          <div className="login-switch-row">
            <span className="small muted">{mode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}</span>
            <button type="button" className="ha-link-btn" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
              {mode === 'login' ? 'Registrarme' : 'Iniciar sesión'}
            </button>
          </div>

          <div className="login-demo-box">
            <span className="small muted">Credenciales demo</span>
            <div className="login-demo-creds">
              <code>demo@healthagent.com</code>
              <span className="muted">/</span>
              <code>Demo1234!</code>
            </div>
          </div>
        </div>
      </div>
      <p className="login-footer-note muted small">Health Agent · Apoyo orientativo en salud · Solo datos de demostración</p>
    </div>
  );
}
