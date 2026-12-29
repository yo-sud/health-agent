'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, getToken } from '@/lib/api';
import { Nav } from '@/components/Nav';
import { Icon } from '@/components/Icon';

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function SummaryBody({ text }: { text: string }) {
  const lines = (text || '').split('\n');
  return (
    <div className="ha-summary-body">
      {lines.map((raw, idx) => {
        const line = raw.trimEnd();
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="ha-summary-spacer" />;
        if (/^Resumen para consulta/.test(trimmed)) {
          return <div key={idx} className="ha-summary-title">{trimmed}</div>;
        }
        if (/^\d+\.\s/.test(trimmed)) {
          return <div key={idx} className="ha-summary-section">{trimmed}</div>;
        }
        if (/^-\s/.test(trimmed)) {
          return (
            <div key={idx} className="ha-summary-bullet">
              <span className="ha-bullet-dot" aria-hidden="true" />
              <span>{trimmed.slice(1).trim()}</span>
            </div>
          );
        }
        if (/^Aviso:/.test(trimmed)) {
          return (
            <div key={idx} className="ha-summary-aviso">
              <Icon name="shield" size={15} />
              <span>{trimmed}</span>
            </div>
          );
        }
        return <div key={idx} className="ha-summary-line">{trimmed}</div>;
      })}
    </div>
  );
}

export default function ConsultaPage() {
  const router = useRouter();
  const [days, setDays] = useState(7);
  const [summary, setSummary] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  async function loadHistory() {
    try { setHistory(await apiFetch('/api/consult/summaries')); } catch (e: any) { /* ignore */ }
  }

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    loadHistory();
  }, [router]);

  async function generate() {
    const safeDays = Math.min(30, Math.max(1, Number(days) || 7));
    setDays(safeDays);
    setLoading(true); setError(''); setCopied(false);
    try {
      const data = await apiFetch(`/api/consult/summary?days=${safeDays}`, { method: 'POST' });
      setSummary(data);
      await loadHistory();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function copySummary() {
    if (!summary?.summary_text) return;
    const text = summary.summary_text;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch { ok = false; }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        ta.setAttribute('readonly', '');
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch { ok = false; }
    }
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } else {
      setError('No se pudo copiar automáticamente. Selecciona el texto del resumen para copiarlo.');
    }
  }

  function showFromHistory(s: any) {
    setSummary(s);
    setCopied(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="ha-page">
      <Nav />

      <div className="crm-hero">
        <div className="crm-hero-text">
          <span className="badge cyan">Paso 2 · Resumen para consulta</span>
          <h1>Preparar resumen para consulta</h1>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            El agente reúne tus check-ins recientes y genera un resumen claro para llevar a tu cita médica.
          </p>
        </div>
        <div className="crm-hero-actions">
          <Link href="/checkin" className="btn secondary ha-btn-with-icon"><Icon name="clipboard" size={16} /> Registrar otro check-in</Link>
        </div>
      </div>

      {error && <div className="alert">{error}</div>}

      <div className="ha-consulta-grid">
        <div className="ha-col-stack">
          {/* Generador */}
          <div className="ha-panel">
            <div className="ha-panel-head">
              <div className="ha-panel-title">
                <span className="ha-icon-box"><Icon name="fileText" size={18} /></span>
                <div>
                  <h3>Generar nuevo resumen</h3>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>Elige el periodo y haz clic en generar. Si no hay check-ins, igual podrás generar un resumen base.</p>
                </div>
              </div>
            </div>

            <div className="ha-gen-row">
              <div className="ha-gen-days">
                <label htmlFor="periodo-dias" style={{ marginBottom: 6 }}>Periodo (días)</label>
                <div className="ha-gen-input-row">
                  <input
                    id="periodo-dias"
                    type="number"
                    min={1}
                    max={30}
                    value={days}
                    onChange={e=>setDays(Number(e.target.value))}
                    className="ha-number-input"
                    style={{ maxWidth: 110 }}
                  />
                  <div className="ha-chips" style={{ margin: 0 }}>
                    {[7, 14, 30].map((d) => (
                      <button
                        key={d}
                        type="button"
                        className={`crm-chip-btn${days === d ? ' active' : ''}`}
                        onClick={() => setDays(d)}
                      >
                        {d} días
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="ha-gen-actions">
                <button type="button" className="btn ha-btn-with-icon" onClick={generate} disabled={loading}>
                  <Icon name="sparkles" size={16} /> {loading ? 'Generando...' : 'Generar resumen'}
                </button>
                <Link href="/checkin" className="btn secondary ha-btn-with-icon" style={{ display: 'inline-flex' }}>Registrar otro check-in</Link>
              </div>
            </div>
          </div>

          {/* Resumen generado */}
          {summary && (
            <div className="ha-panel ha-summary-panel">
              <div className="ha-panel-head" style={{ marginBottom: 10 }}>
                <div className="ha-panel-title">
                  <span className="ha-icon-box"><Icon name="fileText" size={18} /></span>
                  <div>
                    <h3>Resumen generado</h3>
                    <p className="muted small" style={{ margin: '2px 0 0' }}>{formatDate(summary.created_at)}</p>
                  </div>
                </div>
                <div className="ha-inline-actions">
                  <span className="badge cyan">{summary.period_days} días</span>
                  <button type="button" className="btn secondary ha-btn-sm ha-btn-with-icon" onClick={copySummary}>
                    <Icon name={copied ? 'check' : 'copy'} size={14} /> {copied ? 'Copiado' : 'Copiar resumen'}
                  </button>
                  <button type="button" className="btn secondary ha-btn-sm" onClick={() => setSummary(null)}>Cerrar</button>
                </div>
              </div>
              <div className="ha-summary-sheet">
                <SummaryBody text={summary.summary_text} />
              </div>
            </div>
          )}

          {/* Historial */}
          <div className="crm-table-card ha-table-card">
            <div className="ha-panel-head">
              <div className="ha-panel-title">
                <span className="ha-icon-box cyan"><Icon name="clock" size={18} /></span>
                <div>
                  <h3>Historial de resúmenes</h3>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>Aquí quedan guardados los resúmenes que generes. Haz clic en “Ver” para abrir uno completo.</p>
                </div>
              </div>
              <span className="ha-date-chip">{history.length} guardados</span>
            </div>
            {history.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>No hay resúmenes aún.</p>
            ) : (
              <div className="crm-table-wrap ha-table-wrap">
                <table className="crm-table ha-table">
                  <thead>
                    <tr><th>Fecha</th><th>Periodo</th><th>Vista previa</th><th></th></tr>
                  </thead>
                  <tbody>
                    {history.map((s) => (
                      <tr key={s.id} className={`ha-row${summary?.id === s.id ? ' selected' : ''}`}>
                        <td className="ha-nowrap">
                          <span className="ha-td-label">Fecha</span>
                          <span style={{ fontWeight: 600, color: '#1f2937' }}>{formatDate(s.created_at)}</span>
                        </td>
                        <td>
                          <span className="ha-td-label">Periodo</span>
                          <span className="badge">{s.period_days} días</span>
                        </td>
                        <td>
                          <span className="ha-td-label">Vista previa</span>
                          <span className="small muted ha-preview-clamp">{s.summary_text.slice(0, 120)}...</span>
                        </td>
                        <td>
                          <button type="button" className="btn secondary ha-btn-sm" onClick={() => showFromHistory(s)}>Ver</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Panel lateral */}
        <div>
          <div className="crm-side">
            <div className="crm-side-head">
              <h3>Para tu cita médica</h3>
              <span className="crm-side-saved">{history.length} resúm.</span>
            </div>

            <div className="ha-side-list" style={{ marginTop: 0 }}>
              {[
                { icon: 'fileText' as const, title: 'Revisa antes de ir', text: 'Comprueba que síntomas, duración y medicación reflejen lo que quieres contar.' },
                { icon: 'copy' as const, title: 'Llévalo siempre contigo', text: 'Usa «Copiar resumen» para pegarlo en notas de tu móvil o compartirlo en tu cita.' },
                { icon: 'chat' as const, title: 'Anota tus preguntas', text: 'Incluye las preguntas sugeridas al final del resumen y añade las tuyas propias.' },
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

            <Link href="/checkin" className="crm-side-cta" style={{ textDecoration: 'none' }}>
              Hacer un check-in ahora <Icon name="arrowRight" size={15} />
            </Link>

            <div className="ha-side-note">
              <Icon name="shield" size={15} />
              <span>Este documento organiza la información que tú registraste. No es un diagnóstico médico ni una receta.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
