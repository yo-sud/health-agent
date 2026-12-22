'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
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
      <div className="badge" style={{ background: '#dbeafe', color: '#1e40af' }}>Paso 2</div>
      <h1 style={{ marginBottom: 6 }}>Preparar resumen para consulta</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        El agente re?ne tus check-ins recientes y genera un resumen claro para llevar a tu cita m?dica.
      </p>
      {error && <div className="alert">{error}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Generar nuevo resumen</h3>
        <p className="small muted">Elige el periodo y haz clic en generar. Si no hay check-ins, igual podr?s generar un resumen base.</p>
        <div style={{ display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap' }}>
          <div className="field" style={{ maxWidth: 220, marginBottom: 0 }}>
            <label>Periodo (d?as)</label>
            <input type="number" min={1} max={30} value={days} onChange={e=>setDays(Number(e.target.value))} />
          </div>
          <button className="btn" onClick={generate} disabled={loading}>{loading ? 'Generando...' : 'Generar resumen'}</button>
          <Link href="/checkin" className="btn secondary" style={{ display: 'inline-block' }}>Registrar otro check-in</Link>
        </div>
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
        <p className="small muted">Aqu? quedan guardados los res?menes que generes. Haz clic en ?Ver? para abrir uno completo.</p>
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
