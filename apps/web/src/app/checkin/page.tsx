'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, getToken } from '@/lib/api';
import { Nav } from '@/components/Nav';
import { Icon } from '@/components/Icon';

const initial = { main_symptom: '', intensity: 5, duration_text: '', associated_symptoms: '', sleep_quality: 5, mood: 5, medication: '', notes: '' };

const DOC_TYPES: { value: string; label: string }[] = [
  { value: 'cita_medica', label: 'Cita médica' },
  { value: 'resultado_laboratorio', label: 'Resultado de laboratorio' },
  { value: 'receta', label: 'Receta / indicación' },
  { value: 'otro', label: 'Otro' },
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function docTypeLabel(v: string | null | undefined): string {
  return DOC_TYPES.find((d) => d.value === v)?.label || v || '-';
}

function docStatusMeta(status: string) {
  if (status === 'processed') return { label: 'Texto extraído', bg: '#f0fdf4', color: '#166534', border: '#bbf7d0' };
  if (status === 'uploaded_no_text') return { label: 'Sin texto extraíble', bg: '#fffbeb', color: '#92400e', border: '#fde68a' };
  return { label: status || '-', bg: '#ecfeff', color: '#155e75', border: '#a5f3fc' };
}

function intensityLevelLabel(n: number): { text: string; color: string; bg: string } {
  if (n <= 3) return { text: 'Leve (0–3)', color: '#166534', bg: '#f0fdf4' };
  if (n <= 6) return { text: 'Moderada (4–6)', color: '#155e75', bg: '#ecfeff' };
  if (n <= 8) return { text: 'Alta (7–8)', color: '#92400e', bg: '#fffbeb' };
  return { text: 'Muy alta (9–10): posible señal de alerta', color: '#991b1b', bg: '#fef2f2' };
}

export default function CheckinPage() {
  const router = useRouter();
  const [form, setForm] = useState<any>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState('cita_medica');
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');
  const [docs, setDocs] = useState<any[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<any | null>(null);
  const [loadingDocId, setLoadingDocId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function loadDocs() {
    try { setDocs(await apiFetch('/api/documents')); } catch { /* ignore */ }
  }

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    loadDocs();
  }, [router]);

  function set<K extends string>(k: K, v: any) { setForm((p: any) => ({ ...p, [k]: v })); }

  const intensityNum = Math.min(10, Math.max(0, Number(form.intensity) || 0));
  const level = intensityLevelLabel(intensityNum);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError(''); setResult(null);
    try {
      const payload = {
        ...form,
        main_symptom: String(form.main_symptom || '').trim(),
        intensity: Number(form.intensity),
        sleep_quality: form.sleep_quality === '' ? null : Number(form.sleep_quality),
        mood: form.mood === '' ? null : Number(form.mood),
      };
      const data = await apiFetch('/api/checkins', { method: 'POST', body: JSON.stringify(payload) });
      setResult(data);
      setForm(initial);
    } catch (err: any) { setError(err.message); }
    finally { setLoading(false); }
  }

  function onPickFile(f: File | null) {
    setUploadMsg('');
    if (!f) { setFile(null); return; }
    if (!f.name.toLowerCase().endsWith('.pdf')) {
      setFile(null);
      setError('Solo se permiten archivos PDF.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setFile(null);
      setError('El archivo PDF es demasiado grande (máximo 5 MB).');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setError('');
    setFile(f);
  }

  async function uploadDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true); setUploadMsg(''); setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('doc_type', docType);
      const doc = await apiFetch('/api/documents/upload', { method: 'POST', body: fd });
      setUploadMsg(`Documento subido: ${doc.filename}`);
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadDocs();
    } catch (err: any) { setError(err.message); }
    finally { setUploading(false); }
  }

  async function openDoc(id: string) {
    setLoadingDocId(id); setError('');
    try {
      const full = await apiFetch(`/api/documents/${id}`);
      setSelectedDoc(full);
    } catch (err: any) { setError(err.message); }
    finally { setLoadingDocId(null); }
  }

  return (
    <div className="ha-page">
      <Nav />

      <div className="crm-hero">
        <div className="crm-hero-text">
          <span className="badge">Paso 1 · Check-in</span>
          <h1>Registrar cómo me siento</h1>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            Completa este check-in para guardar tu estado de salud. Luego podrás generar un resumen para tu consulta.
          </p>
        </div>
        <div className="crm-hero-actions">
          <Link href="/consulta" className="btn secondary ha-btn-with-icon"><Icon name="fileText" size={16} /> Ir a resumen de consulta</Link>
        </div>
      </div>

      {error && <div className="alert">{error}</div>}

      {result?.alert && (
        <div className="ha-alert-box" role="alert">
          <div className="ha-alert-icon"><Icon name="alert" size={22} /></div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <strong>Señal de alerta detectada:</strong> {result.alert.message}
            {result.alert.red_flags?.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 5 }}>Señales:</div>
                <div className="ha-chips" style={{ marginTop: 0 }}>
                  {result.alert.red_flags.map((rf: string) => (
                    <span key={rf} className="ha-chip danger">{rf}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {result?.notice && !result?.alert && (
        <div className="ha-success-box" role="status">
          <div className="ha-success-icon"><Icon name="check" size={20} /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div>{result.notice}</div>
            <div style={{ marginTop: 8, fontWeight: 600, color: '#1f2937' }}>Check-in guardado. ¿Quieres preparar un resumen para tu consulta?</div>
            <div style={{ marginTop: 10 }}>
              <Link href="/consulta" className="btn ha-btn-with-icon" style={{ display: 'inline-flex' }}><Icon name="fileText" size={15} /> Ir a resumen de consulta</Link>
            </div>
          </div>
        </div>
      )}

      <div className="ha-checkin-grid">
        <div className="ha-col-stack">
          <div className="ha-panel">
            <div className="ha-panel-head">
              <div className="ha-panel-title">
                <span className="ha-icon-box"><Icon name="clipboard" size={18} /></span>
                <div>
                  <h3>Check-in de malestares</h3>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>Los campos marcados con * son obligatorios.</p>
                </div>
              </div>
              <span className="crm-status-chip ok"><span className="crm-status-dot" /> Menos de 1 min</span>
            </div>

            <form onSubmit={submit}>
              <div className="ha-section-label">Síntoma e intensidad</div>
              <div className="grid grid-2">
                <div className="field">
                  <label>Síntoma principal *</label>
                  <input value={form.main_symptom} onChange={e=>set('main_symptom', e.target.value)} required minLength={2} maxLength={200} placeholder="Ej: dolor de cabeza" />
                </div>
                <div className="field">
                  <label>Duración / frecuencia</label>
                  <input value={form.duration_text} onChange={e=>set('duration_text', e.target.value)} placeholder="Ej: 2 días, intermitente" />
                </div>
              </div>

              <div className="ha-intensity-card" style={{ background: level.bg }}>
                <div className="ha-intensity-head">
                  <label htmlFor="checkin-intensity" style={{ margin: 0, fontWeight: 700 }}>Intensidad (0-10) *</label>
                  <span className="ha-intensity-value">{form.intensity}/10</span>
                </div>
                <div className="ha-intensity-controls">
                  <input
                    id="checkin-intensity"
                    type="number"
                    min={0}
                    max={10}
                    value={form.intensity}
                    onChange={e=>set('intensity', e.target.value)}
                    required
                    className="ha-number-input"
                  />
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={intensityNum}
                    aria-label="Selector visual de intensidad"
                    className="ha-range"
                    onChange={e=>set('intensity', e.target.value)}
                  />
                </div>
                <div className="ha-intensity-foot">
                  <span className="small muted">0 = sin molestia · 10 = máxima intensidad</span>
                  <strong className="small" style={{ color: level.color }}>{level.text}</strong>
                </div>
              </div>

              <div className="field">
                <label>Síntomas asociados</label>
                <input value={form.associated_symptoms} onChange={e=>set('associated_symptoms', e.target.value)} placeholder="Ej: náuseas, fatiga" />
              </div>

              <div className="ha-section-label">Descanso y estado general</div>
              <div className="grid grid-2">
                <div className="field">
                  <label>Calidad de sueño (0-10)</label>
                  <input type="number" min={0} max={10} value={form.sleep_quality} onChange={e=>set('sleep_quality', e.target.value)} />
                  <div className="ha-mini-track" aria-hidden="true">
                    <div style={{ width: `${Math.min(100, Math.max(0, (Number(form.sleep_quality) || 0) * 10))}%` }} />
                  </div>
                </div>
                <div className="field">
                  <label>Ánimo (0-10)</label>
                  <input type="number" min={0} max={10} value={form.mood} onChange={e=>set('mood', e.target.value)} />
                  <div className="ha-mini-track cyan" aria-hidden="true">
                    <div style={{ width: `${Math.min(100, Math.max(0, (Number(form.mood) || 0) * 10))}%` }} />
                  </div>
                </div>
              </div>

              <div className="field">
                <label>Medicación tomada (si aplica)</label>
                <input value={form.medication} onChange={e=>set('medication', e.target.value)} placeholder="Ej: medicación que ya tomaste según indicación médica" />
                <p className="ha-field-hint">Anota únicamente lo que tomaste. El sistema no recomienda medicamentos ni dosis.</p>
              </div>
              <div className="field">
                <label>Notas</label>
                <textarea rows={4} value={form.notes} onChange={e=>set('notes', e.target.value)} placeholder="Contexto adicional, desencadenantes, etc." />
              </div>

              <div className="ha-form-footer">
                <button className="btn ha-btn-with-icon" disabled={loading} type="submit">
                  <Icon name="check" size={16} /> {loading ? 'Guardando...' : 'Guardar check-in'}
                </button>
                <span className="small muted">Tus registros se guardan de forma privada en tu cuenta.</span>
              </div>
            </form>
          </div>

          {/* Documentos PDF */}
          <div className="ha-panel">
            <div className="ha-panel-head">
              <div className="ha-panel-title">
                <span className="ha-icon-box cyan"><Icon name="upload" size={18} /></span>
                <div>
                  <h3>Adjuntar documento médico (PDF) <span className="muted small" style={{ fontWeight: 400 }}>(opcional)</span></h3>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>Sube una cita médica o resultado para guardar antecedentes. El texto se extrae para referencia.</p>
                </div>
              </div>
              <span className="ha-date-chip">{docs.length} doc{docs.length === 1 ? '' : 's'}</span>
            </div>

            <p className="ha-field-hint" style={{ marginTop: 0, marginBottom: 12 }}>Formato PDF · Máximo 5 MB · Se extraen hasta las primeras 10 páginas.</p>
            {uploadMsg && <div className="notice ha-mint-notice">{uploadMsg}</div>}
            <form onSubmit={uploadDocument}>
              <div className="grid grid-2">
                <div className="field">
                  <label>Tipo de documento</label>
                  <select value={docType} onChange={e=>setDocType(e.target.value)}>
                    {DOC_TYPES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Archivo PDF</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="ha-file-input"
                    onChange={e=>onPickFile(e.target.files?.[0] || null)}
                  />
                  {file && <p className="ha-field-hint" style={{ color: '#0f766e', fontWeight: 600 }}>Seleccionado: {file.name} ({(file.size / 1024).toFixed(0)} KB)</p>}
                </div>
              </div>
              <button className="btn ha-btn-with-icon" disabled={uploading || !file} type="submit">
                <Icon name="upload" size={16} /> {uploading ? 'Subiendo...' : 'Subir PDF'}
              </button>
            </form>

            <div className="ha-section-label" style={{ marginTop: 20 }}>Documentos subidos</div>
            {docs.length === 0 ? (
              <div className="ha-empty-inline muted small">No hay documentos.</div>
            ) : (
              <div className="crm-table-wrap ha-table-wrap">
                <table className="crm-table ha-table">
                  <thead>
                    <tr><th>Fecha</th><th>Tipo</th><th>Archivo</th><th>Estado</th><th></th></tr>
                  </thead>
                  <tbody>
                    {docs.map((d) => {
                      const st = docStatusMeta(d.status);
                      return (
                        <tr key={d.id} className="ha-row">
                          <td className="ha-nowrap">
                            <span className="ha-td-label">Fecha</span>
                            {formatDate(d.created_at)}
                          </td>
                          <td>
                            <span className="ha-td-label">Tipo</span>
                            <span className="badge">{docTypeLabel(d.doc_type)}</span>
                          </td>
                          <td>
                            <span className="ha-td-label">Archivo</span>
                            <span style={{ fontWeight: 600, color: '#1f2937', wordBreak: 'break-all' }}>{d.filename}</span>
                          </td>
                          <td>
                            <span className="ha-td-label">Estado</span>
                            <span className="status-pill" style={{ background: st.bg, color: st.color, borderColor: st.border }}>{st.label}</span>
                          </td>
                          <td>
                            <button className="btn secondary ha-btn-sm" type="button" disabled={loadingDocId === d.id} onClick={() => openDoc(d.id)}>
                              {loadingDocId === d.id ? '...' : 'Ver'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {selectedDoc && (
              <div className="ha-doc-viewer">
                <div className="ha-doc-viewer-head">
                  <h4 style={{ margin: 0 }}>Documento: {selectedDoc.filename}</h4>
                  <button className="btn secondary ha-btn-sm" type="button" onClick={() => setSelectedDoc(null)}>Cerrar</button>
                </div>
                <div className="ha-chips" style={{ margin: '10px 0 12px' }}>
                  <span className="ha-chip">Tipo: {docTypeLabel(selectedDoc.doc_type)}</span>
                  <span className="ha-chip">Estado: {docStatusMeta(selectedDoc.status).label}</span>
                  <span className="ha-chip">{formatDate(selectedDoc.created_at)}</span>
                </div>
                <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Texto extraído</h4>
                {selectedDoc.extracted_text ? (
                  <pre className="ha-pre-box">{selectedDoc.extracted_text}</pre>
                ) : (
                  <p className="muted small" style={{ margin: 0 }}>No se pudo extraer texto del PDF (o el PDF no contiene texto seleccionable).</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Panel lateral */}
        <div>
          <div className="crm-side">
            <div className="crm-side-head">
              <h3>Cómo registrar bien</h3>
              <span className="crm-side-saved">Guía</span>
            </div>

            <div className="ha-side-list" style={{ marginTop: 0 }}>
              {[
                { icon: 'clipboard' as const, title: '1. Describe con tus palabras', text: 'Indica el síntoma principal y cuánto tiempo lleva o cómo se repite.' },
                { icon: 'activity' as const, title: '2. Valora la intensidad', text: 'Usa la escala de 0 a 10: 0 es sin molestia y 10 la mayor intensidad posible.' },
                { icon: 'clock' as const, title: '3. Suma contexto', text: 'Anota sueño, ánimo, síntomas asociados y medicación que ya tomaste.' },
                { icon: 'fileText' as const, title: '4. Adjunta si lo necesitas', text: 'Puedes subir un PDF de cita o laboratorio para tenerlo a mano.' },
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

            <Link href="/consulta" className="crm-side-cta" style={{ textDecoration: 'none' }}>
              Preparar resumen para consulta <Icon name="arrowRight" size={15} />
            </Link>

            <div className="ha-side-warn">
              <Icon name="alert" size={18} />
              <div>
                <strong>Si presentas señales de alarma</strong> (dolor de pecho, dificultad para respirar, desmayo u otras), no esperes al resumen: busca atención médica inmediata.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
