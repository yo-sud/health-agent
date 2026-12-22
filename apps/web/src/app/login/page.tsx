'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, setSession } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login'|'register'>('login');
  const [email, setEmail] = useState('demo@health-agent.local');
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

  return (
    <div style={{ maxWidth: 520, margin: '40px auto' }}>
      <div className="card">
        <span className="badge">No diagn?stico ni receta</span>
        <h1 style={{ marginTop: 12 }}>Health Agent</h1>
        <p className="muted">Agente de apoyo en salud: seguimiento de malestares y preparaci?n de consulta.</p>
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
            <label>Contrase?a</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required />
          </div>
          <button className="btn" disabled={loading} type="submit">{loading ? 'Procesando...' : (mode === 'login' ? 'Iniciar sesi?n' : 'Crear cuenta')}</button>
        </form>
        <p className="small muted" style={{ marginTop: 14 }}>
          {mode === 'login' ? '?No tienes cuenta?' : '?Ya tienes cuenta?'}{' '}
          <button className="btn secondary" style={{ padding: '4px 8px' }} onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'Registrarme' : 'Iniciar sesi?n'}
          </button>
        </p>
        <p className="small muted">Demo: <code>demo@health-agent.local</code> / <code>Demo1234!</code></p>
      </div>
    </div>
  );
}
