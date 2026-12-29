'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, getToken, getUser } from '@/lib/api';
import { Nav } from '@/components/Nav';
import { Icon } from '@/components/Icon';

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function intensityTone(value: number | null | undefined) {
  if (value == null) return { label: '-', bg: '#f3f4f6', color: '#374151', border: '#e5e7eb' };
  if (value <= 3) return { label: 'Leve', bg: '#f0fdf4', color: '#166534', border: '#bbf7d0' };
  if (value <= 6) return { label: 'Moderada', bg: '#ecfeff', color: '#155e75', border: '#a5f3fc' };
  if (value <= 8) return { label: 'Alta', bg: '#fffbeb', color: '#92400e', border: '#fde68a' };
  return { label: 'Muy alta', bg: '#fef2f2', color: '#991b1b', border: '#fecaca' };
}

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
  const avg = trend?.avg_intensity ?? null;
  const minI = trend?.min_intensity ?? null;
  const maxI = trend?.max_intensity ?? null;
  const avgLeft = avg != null ? Math.min(100, Math.max(0, (Number(avg) / 10) * 100)) : 0;
  const minLeft = minI != null ? Math.min(100, Math.max(0, (minI / 10) * 100)) : 0;
  const maxLeft = maxI != null ? Math.min(100, Math.max(0, (maxI / 10) * 100)) : 0;

  return (
    <div className="ha-page">
      <Nav />

      <div className="crm-hero">
        <div className="crm-hero-text">
          <span className="badge">Panel principal</span>
          <h1>Inicio</h1>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            {user?.full_name ? `Hola, ${user.full_name}. ` : ''}Aquí puedes registrar tu salud y preparar tu consulta.
          </p>
        </div>
        <div className="crm-hero-actions">
          <Link href="/consulta" className="btn secondary ha-btn-with-icon">
            <Icon name="fileText" size={16} /> Resumen consulta
          </Link>
          <Link href="/checkin" className="btn ha-btn-with-icon" style={{ display: 'inline-flex', whiteSpace: 'nowrap' }}>
            <Icon name="plus" size={16} /> Nuevo check-in
          </Link>
        </div>
      </div>

      {error && <div className="alert">{error}</div>}

      <div className="crm-kpis" style={{ marginBottom: 16 }}>
        <div className="crm-kpi" style={{ background: '#ccfbf1' }}>
          <div className="crm-kpi-inner" style={{ ['--kpi-deep' as string]: '#0f766e' }}>
            <div className="crm-kpi-top">
              <span>Check-ins (7 días)</span>
              <Icon name="clipboard" size={17} />
            </div>
            <div className="crm-kpi-value">{trend ? trend.count : '—'}</div>
            <span className="crm-kpi-badge">{hasData ? 'Seguimiento con registros' : 'Sin registros aún'}</span>
          </div>
        </div>
        <div className="crm-kpi" style={{ background: '#ecfeff' }}>
          <div className="crm-kpi-inner" style={{ ['--kpi-deep' as string]: '#155e75' }}>
            <div className="crm-kpi-top">
              <span>Intensidad media</span>
              <Icon name="activity" size={17} />
            </div>
            <div className="crm-kpi-value">{avg != null ? `${avg}` : '—'}</div>
            <span className="crm-kpi-badge">{avg != null ? `De 10 · ${intensityTone(Math.round(avg)).label.toLowerCase()}` : 'Escala de 0 a 10'}</span>
          </div>
        </div>
        <div className="crm-kpi" style={{ background: '#f0fdf4' }}>
          <div className="crm-kpi-inner" style={{ ['--kpi-deep' as string]: '#166534' }}>
            <div className="crm-kpi-top">
              <span>Máx / Mín</span>
              <Icon name="layers" size={17} />
            </div>
            <div className="crm-kpi-value">{maxI != null && minI != null ? `${maxI} / ${minI}` : '—'}</div>
            <span className="crm-kpi-badge">Intensidad en el periodo</span>
          </div>
        </div>
      </div>

      <div className="ha-dash-grid">
        <div className="ha-col-stack">
          {/* Acciones principales */}
          <div className="ha-panel">
            <div className="ha-panel-head">
              <div className="ha-panel-title">
                <span className="ha-icon-box"><Icon name="sparkles" size={18} /></span>
                <div>
                  <h3>¿Qué quieres hacer?</h3>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>Dos pasos sencillos para llegar mejor preparado a tu cita.</p>
                </div>
              </div>
            </div>
            <div className="ha-action-grid">
              <Link href="/checkin" className="ha-action-card step-1">
                <div className="ha-action-top">
                  <span className="ha-step-pill">Paso 1</span>
                  <span className="ha-action-arrow"><Icon name="arrowRight" size={16} /></span>
                </div>
                <h4>Registrar cómo me siento</h4>
                <p>Haz un check-in de síntomas, intensidad y notas. Toma menos de 1 minuto.</p>
              </Link>
              <Link href="/consulta" className="ha-action-card step-2">
                <div className="ha-action-top">
                  <span className="ha-step-pill cyan">Paso 2</span>
                  <span className="ha-action-arrow"><Icon name="arrowRight" size={16} /></span>
                </div>
                <h4>Preparar resumen para consulta</h4>
                <p>Genera un resumen con tu historial para llevarlo a tu cita médica.</p>
              </Link>
            </div>
          </div>

          {!hasData && trend && (
            <div className="ha-empty-banner">
              <div className="ha-empty-icon"><Icon name="info" size={20} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <strong>Empieza aquí:</strong> aún no tienes registros en los últimos 7 días. Haz tu primer check-in para que el agente pueda mostrar tendencias y generar un resumen.
                <div style={{ marginTop: 10 }}>
                  <Link href="/checkin" className="btn ha-btn-with-icon" style={{ display: 'inline-flex' }}><Icon name="plus" size={15} /> Hacer mi primer check-in</Link>
                </div>
              </div>
            </div>
          )}

          {/* Tendencia 7 días */}
          <div className="ha-panel">
            <div className="ha-panel-head">
              <div className="ha-panel-title">
                <span className="ha-icon-box"><Icon name="activity" size={18} /></span>
                <div>
                  <h3>Tendencia (7 días)</h3>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>Resumen de intensidad y síntomas del periodo.</p>
                </div>
              </div>
              {trend?.latest_checkin && (
                <span className="ha-date-chip"><Icon name="clock" size={13} /> Último: {formatDate(trend.latest_checkin)}</span>
              )}
            </div>

            {!trend ? (
              <p className="muted" style={{ margin: 0 }}>Cargando...</p>
            ) : (
              <>
                <div className="ha-meter-box">
                  <div className="ha-meter-head">
                    <span>Intensidad reportada (0 a 10)</span>
                    <strong>{avg != null ? `Media ${avg}/10` : 'Sin datos'}</strong>
                  </div>
                  <div className="ha-meter-track" aria-hidden="true">
                    {hasData && minI != null && maxI != null && (
                      <div
                        className="ha-meter-range"
                        style={{ left: `${minLeft}%`, width: `${Math.max(2, maxLeft - minLeft)}%` }}
                      />
                    )}
                    {hasData && (
                      <div className="ha-meter-marker" style={{ left: `${avgLeft}%` }} />
                    )}
                  </div>
                  <div className="ha-meter-scale muted small">
                    <span>0 · Sin molestia</span>
                    <span>5</span>
                    <span>10 · Máxima</span>
                  </div>
                </div>

                <div className="ha-fact-grid">
                  <div className="ha-fact-item">
                    <span className="muted small">Check-ins</span>
                    <strong>{trend.count}</strong>
                  </div>
                  <div className="ha-fact-item">
                    <span className="muted small">Intensidad promedio</span>
                    <strong>{trend.avg_intensity ?? '-'}</strong>
                  </div>
                  <div className="ha-fact-item">
                    <span className="muted small">Máx / Mín</span>
                    <strong>{trend.max_intensity != null ? `${trend.max_intensity} / ${trend.min_intensity}` : '-'}</strong>
                  </div>
                </div>

                <div style={{ marginTop: 14 }}>
                  <div className="muted small" style={{ fontWeight: 600, marginBottom: 7 }}>Síntomas frecuentes</div>
                  {trend.common_symptoms?.length ? (
                    <div className="ha-chips">
                      {trend.common_symptoms.map((s: string) => (
                        <span key={s} className="ha-chip">{s}</span>
                      ))}
                    </div>
                  ) : (
                    <span className="muted small">-</span>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Últimos check-ins */}
          <div className="crm-table-card ha-table-card">
            <div className="ha-panel-head">
              <div className="ha-panel-title">
                <span className="ha-icon-box"><Icon name="clock" size={18} /></span>
                <div>
                  <h3>Últimos check-ins</h3>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>Tus 5 registros más recientes.</p>
                </div>
              </div>
              <Link href="/checkin" className="btn secondary ha-btn-sm ha-btn-with-icon">Ver / añadir</Link>
            </div>
            {checkins.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>Aún no hay registros.</p>
            ) : (
              <div className="crm-table-wrap ha-table-wrap">
                <table className="crm-table ha-table">
                  <thead>
                    <tr><th>Fecha</th><th>Síntoma</th><th>Intensidad</th><th>Señales</th></tr>
                  </thead>
                  <tbody>
                    {checkins.map((c) => {
                      const tone = intensityTone(c.intensity);
                      return (
                        <tr key={c.id} className="ha-row">
                          <td data-label="Fecha" className="ha-nowrap">
                            <span className="ha-td-label">Fecha</span>
                            {formatDate(c.checkin_date)}
                          </td>
                          <td data-label="Síntoma">
                            <span className="ha-td-label">Síntoma</span>
                            <div style={{ fontWeight: 600, color: '#1f2937' }}>{c.main_symptom}</div>
                            {c.duration_text && <div className="small muted">{c.duration_text}</div>}
                          </td>
                          <td data-label="Intensidad">
                            <span className="ha-td-label">Intensidad</span>
                            <span className="status-pill" style={{ background: tone.bg, color: tone.color, borderColor: tone.border }}>
                              {c.intensity}/10 · {tone.label}
                            </span>
                          </td>
                          <td data-label="Señales">
                            <span className="ha-td-label">Señales</span>
                            {c.red_flags?.length ? (
                              <span style={{ color: '#b91c1c', fontWeight: 600, fontSize: 12 }}>{c.red_flags.join(', ')}</span>
                            ) : (
                              <span className="muted">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Panel lateral oscuro estilo CRM */}
        <div>
          <div className="crm-side">
            <div className="crm-side-head">
              <h3>Estado del agente</h3>
              <span className="crm-side-saved">Activo</span>
            </div>

            <div className="crm-side-banner">
              <div className="crm-side-avatar"><Icon name="heartPulse" size={26} /></div>
            </div>
            <div className="crm-side-name">Health Agent</div>
            <div className="ha-side-subtitle">Tu acompañamiento diario · Datos personales</div>

            <div className="ha-side-list">
              {[
                { icon: 'shield' as const, title: 'Seguridad', text: 'Detecta señales de alarma; no diagnostica' },
                { icon: 'activity' as const, title: 'Seguimiento', text: 'Registro de intensidad, sueño y ánimo' },
                { icon: 'fileText' as const, title: 'Preparación de consulta', text: 'Resumen claro para tu cita médica' },
                { icon: 'upload' as const, title: 'Documentos PDF', text: 'Disponible desde la página de check-in' },
              ].map((it) => (
                <div key={it.title} className="ha-side-item">
                  <span className="ha-side-item-icon"><Icon name={it.icon} size={17} /></span>
                  <div style={{ minWidth: 0 }}>
                    <strong>{it.title}</strong>
                    <p>{it.text}</p>
                  </div>
                </div>
              ))}
            </div>

            <Link href="/chat" className="crm-side-cta" style={{ textDecoration: 'none' }}>
              <Icon name="chat" size={16} /> Probar mini-LLM y CRM
            </Link>

            <div className="ha-side-note">
              <Icon name="shield" size={15} />
              <span>Información orientativa y datos de demostración. No sustituye la valoración de un profesional de salud.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
