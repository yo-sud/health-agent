'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken } from '@/lib/api';
import { Nav } from '@/components/Nav';

export default function ConsultaPage() {
  const router = useRouter();
  const [days, setDays] = useState(7);
  const [summary, setSummary] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function loadHistory() {
    try { setHistory(await apiFetch('/api/consult/summaries')); } catch (e: any) { /* ignore */ }
  }

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    loadHistory();
  }, [router]);

  async function generate() {
    setLoading(true); setError('');
    try {
      const data = await apiFetch(`/api/consult/summary?days=${days}`, { method: 'POST' });
      setSummary(data);
      await loadHistory();
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  return (
    <div>
      <Nav />
      <h1>Resumen para consulta m?dica</h1>
      <p className="muted">El agente organiza tus check-ins en un resumen orientativo. No diagnostica ni receta.</p>
      {error && <div className="alert">{error}</div>}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="field" style={{ maxWidth: 220 }}>
          <label>Periodo (d?as)</label>
          <input type="number" min={1} max={30} value={days} onChange={e=>setDays(Number(e.target.value))} />
        </div>
        <button className="btn" onClick={generate} disabled={loading}>{loading ? 'Generando...' : 'Generar resumen'}</button>
      </div>

      {summary && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>Resumen generado</h3>
            <button className="btn secondary" onClick={() => setSummary(null)}>Cerrar</button>
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>{new Date(summary.created_at).toLocaleString()} ? {summary.period_days} d?as</p>
          <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit' }}>{summary.summary_text}</pre>
        </div>
      )}

      <div className="card">
        <h3>Historial de res?menes</h3>
        {history.length === 0 ? <p className="muted">No hay res?menes a?n.</p> : (
          <table>
            <thead><tr><th>Fecha</th><th>Periodo</th><th>Vista previa</th><th></th></tr></thead>
            <tbody>
              {history.map((s) => (
                <tr key={s.id}>
                  <td>{new Date(s.created_at).toLocaleString()}</td>
                  <td>{s.period_days} d?as</td>
                  <td className="small muted">{s.summary_text.slice(0, 120)}...</td>
                  <td><button className="btn secondary" onClick={() => { setSummary(s); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Ver</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
