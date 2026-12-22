'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken } from '@/lib/api';
import { Nav } from '@/components/Nav';

export default function DashboardPage() {
  const router = useRouter();
  const [trend, setTrend] = useState<any>(null);
  const [checkins, setCheckins] = useState<any[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    (async () => {
      try {
        const [t, c] = await Promise.all([
          apiFetch('/api/checkins/trend?days=7'),
          apiFetch('/api/checkins?limit=5'),
        ]);
        setTrend(t); setCheckins(c);
      } catch (e: any) { setError(e.message); }
    })();
  }, [router]);

  return (
    <div>
      <Nav />
      <h1>Dashboard</h1>
      <p className="muted">Resumen de seguimiento (datos demo). Esta herramienta no diagnostica.</p>
      {error && <div className="alert">{error}</div>}
      <div className="grid grid-2">
        <div className="card">
          <h3>Tendencia (7 d?as)</h3>
          {!trend ? <p className="muted">Cargando...</p> : (
            <div>
              <p><strong>Check-ins:</strong> {trend.count}</p>
              <p><strong>Intensidad promedio:</strong> {trend.avg_intensity ?? '-'}</p>
              <p><strong>M?x / M?n:</strong> {trend.max_intensity ?? '-'} / {trend.min_intensity ?? '-'}</p>
              <p><strong>S?ntomas frecuentes:</strong> {trend.common_symptoms?.length ? trend.common_symptoms.join(', ') : '-'}</p>
            </div>
          )}
        </div>
        <div className="card">
          <h3>Estado del agente</h3>
          <ul>
            <li>Agente de Seguridad: activo (red flags + no diagn?stico)</li>
            <li>Agente de Seguimiento: activo</li>
            <li>Agente de Preparaci?n de consulta: activo</li>
            <li>Agente de Documentos: API base (PDF)</li>
            <li>Agente de Recordatorios: scaffold (sin credenciales Google)</li>
          </ul>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>?ltimos check-ins</h3>
        {checkins.length === 0 ? <p className="muted">A?n no hay registros. Crea el primero en "Check-in".</p> : (
          <table>
            <thead><tr><th>Fecha</th><th>S?ntoma</th><th>Intensidad</th><th>Se?ales</th></tr></thead>
            <tbody>
              {checkins.map((c) => (
                <tr key={c.id}>
                  <td>{new Date(c.checkin_date).toLocaleString()}</td>
                  <td>{c.main_symptom}</td>
                  <td>{c.intensity}/10</td>
                  <td>{c.red_flags?.length ? <span style={{color:'#b91c1c'}}>{c.red_flags.join(', ')}</span> : <span className="muted">-</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
