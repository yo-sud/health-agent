'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, setSession } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login'|'register'>('login');
  const [email, setEmail] = useState('demo@healthagent.com');
  const [password, setPassword] = useState('Demo1234!');
  const [fullName, setFullName] = useState('Usuario Demo');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const path = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body: any = { email, password };
      if (mode === 'register') body.full_name = fullName;
      const data = await apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
      setSession(data.access_token, data.user);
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
      setSession(data.access_token, data.user);
      router.push('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Error');
    } finally { setLoading(false); }
  }

  return (
    <div style={{ maxWidth: 760, margin: '32px auto' }}>
      <div className="grid grid-2" style={{ alignItems: 'stretch' }}>
        <div className="card" style={{ background: '#f0fdfa' }}>
          <span className="badge">No diagnóstico ni receta</span>
          <h1 style={{ marginTop: 12, marginBottom: 8 }}>Health Agent</h1>
          <p className="muted">Un asistente para registrar cómo te sientes y preparar tu próxima consulta médica.</p>
          <h3 style={{ marginTop: 20 }}>¿Cómo funciona?</h3>
          <ol style={{ paddingLeft: 18, lineHeight: 1.8, margin: 0 }}>
            <li><strong>Registra</strong> tu malestar en un check-in rápido (síntoma, intensidad, notas).</li>
            <li><strong>Revisa</strong> tu historial y tendencias en el inicio.</li>
            <li><strong>Genera</strong> un resumen claro para llevar a tu consulta médica.</li>
          </ol>
          <p className="small muted" style={{ marginTop: 18 }}>
            Importante: esta herramienta no diagnostica ni receta. Ante señales de alarma, busca atención médica.
          </p>
        </div>

        <div className="card">
          <h2 style={{ marginBottom: 6 }}>{mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}</h2>
          <p className="muted small" style={{ marginTop: 0 }}>Ingresa para comenzar a usar el agente.</p>
          {error && <div className="alert">{error}</div>}
          <form onSubmit={submit}>
            {mode === 'register' && (
              <div className="field">
                <label>Nombre completo</label>
                <input value={fullName} onChange={e => setFullName(e.target.value)} required />
              </div>
            )}
            <div className="field">
              <label>Email</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required />
            </div>
            <div className="field">
              <label>Contraseña</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required />
            </div>
            <button className="btn" disabled={loading} type="submit" style={{ width: '100%' }}>
              {loading ? 'Procesando...' : (mode === 'login' ? 'Entrar' : 'Crear cuenta')}
            </button>
          </form>

          {mode === 'login' && (
            <button className="btn secondary" disabled={loading} onClick={demoLogin} style={{ width: '100%', marginTop: 10 }}>
              Entrar con cuenta demo
            </button>
          )}

          <p className="small muted" style={{ marginTop: 14, textAlign: 'center' }}>
            {mode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}{' '}
            <button className="btn secondary" style={{ padding: '4px 8px' }} onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Registrarme' : 'Iniciar sesión'}
            </button>
          </p>
          <p className="small muted" style={{ textAlign: 'center' }}>Demo: <code>demo@healthagent.com</code> / <code>Demo1234!</code></p>
        </div>
      </div>
    </div>
  );
}
