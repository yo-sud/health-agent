'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, getToken, getUser } from '@/lib/api';
import { Nav } from '@/components/Nav';

export default function DashboardPage() {
  const router = useRouter();
  const [trend, setTrend] = useState<any>(null);
  const [checkins, setCheckins] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    setUser(getUser());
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

  const hasData = (trend?.count || 0) > 0;

  return (
    <div>
      <Nav />
      <h1 style={{ marginBottom: 4 }}>Inicio</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {user?.full_name ? `Hola, ${user.full_name}. ` : ''}Aquí puedes registrar tu salud y preparar tu consulta.
      </p>
      {error && <div className="alert">{error}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginBottom: 8 }}>¿Qué quieres hacer?</h3>
        <div className="grid grid-2">
          <Link href="/checkin" className="card" style={{ display: 'block', borderColor: '#99f6e4', background: '#f0fdfa' }}>
            <div className="badge">Paso 1</div>
            <h3 style={{ margin: '10px 0 6px' }}>Registrar cómo me siento</h3>
            <p className="muted small" style={{ margin: 0 }}>Haz un check-in de síntomas, intensidad y notas. Toma menos de 1 minuto.</p>
          </Link>
          <Link href="/consulta" className="card" style={{ display: 'block', borderColor: '#bfdbfe', background: '#eff6ff' }}>
            <div className="badge" style={{ background: '#dbeafe', color: '#1e40af' }}>Paso 2</div>
            <h3 style={{ margin: '10px 0 6px' }}>Preparar resumen para consulta</h3>
            <p className="muted small" style={{ margin: 0 }}>Genera un resumen con tu historial para llevarlo a tu cita médica.</p>
          </Link>
        </div>
      </div>

      {!hasData && (
        <div className="notice" style={{ marginBottom: 16 }}>
          <strong>Empieza aquí:</strong> aún no tienes registros. Haz tu primer check-in para que el agente pueda mostrar tendencias y generar un resumen.
          <div style={{ marginTop: 10 }}>
            <Link href="/checkin" className="btn" style={{ display: 'inline-block' }}>Hacer mi primer check-in</Link>
          </div>
        </div>
      )}

      <div className="grid grid-2">
        <div className="card">
          <h3>Tendencia (7 días)</h3>
          {!trend ? <p className="muted">Cargando...</p> : (
            <div>
              <p><strong>Check-ins:</strong> {trend.count}</p>
              <p><strong>Intensidad promedio:</strong> {trend.avg_intensity ?? '-'}</p>
              <p><strong>Máx / Mín:</strong> {trend.max_intensity ?? '-'} / {trend.min_intensity ?? '-'}</p>
              <p><strong>Síntomas frecuentes:</strong> {trend.common_symptoms?.length ? trend.common_symptoms.join(', ') : '-'}</p>
            </div>
          )}
        </div>
        <div className="card">
          <h3>Estado del agente</h3>
          <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
            <li>Seguridad: activo (detecta señales de alarma, no diagnostica)</li>
            <li>Seguimiento: activo</li>
            <li>Preparación de consulta: activo</li>
            <li>Documentos PDF: disponible en check-in</li>
            <li>Mini-LLM desde cero: <Link href="/chat">pruébalo aquí</Link></li>
          </ul>
          <p className="small muted" style={{ marginTop: 12, marginBottom: 0 }}>Los datos mostrados son de demostración.</p>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Últimos check-ins</h3>
        {checkins.length === 0 ? <p className="muted">Aún no hay registros.</p> : (
          <table>
            <thead><tr><th>Fecha</th><th>Síntoma</th><th>Intensidad</th><th>Señales</th></tr></thead>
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
