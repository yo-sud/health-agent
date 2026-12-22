'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, getToken } from '@/lib/api';
import { Nav } from '@/components/Nav';

const initial = { main_symptom: '', intensity: 5, duration_text: '', associated_symptoms: '', sleep_quality: 5, mood: 5, medication: '', notes: '' };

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
  const [loadingDoc, setLoadingDoc] = useState(false);

  async function loadDocs() {
    try { setDocs(await apiFetch('/api/documents')); } catch { /* ignore */ }
  }

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    loadDocs();
  }, [router]);

  function set<K extends string>(k: K, v: any) { setForm((p: any) => ({ ...p, [k]: v })); }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError(''); setResult(null);
    try {
      const payload = {
        ...form,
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
      (e.target as HTMLFormElement).reset();
      await loadDocs();
    } catch (err: any) { setError(err.message); }
    finally { setUploading(false); }
  }

  return (
    <div>
      <Nav />
      <div className="badge">Paso 1</div>
      <h1 style={{ marginBottom: 6 }}>Registrar cómo me siento</h1>
      <p className="muted" style={{ marginTop: 0 }}>Completa este check-in para guardar tu estado de salud. Luego podrás generar un resumen para tu consulta.</p>
      {error && <div className="alert">{error}</div>}
      {result?.alert && <div className="alert"><strong>Señal de alerta detectada:</strong> {result.alert.message}<br /><strong>Señales:</strong> {result.alert.red_flags?.join(', ')}</div>}
      {result?.notice && !result?.alert && <div className="notice">{result.notice}</div>}
      {result && !result?.alert && (
        <div className="notice" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Check-in guardado. ¿Quieres preparar un resumen para tu consulta?</span>
          <Link href="/consulta" className="btn" style={{ display: 'inline-block' }}>Ir a resumen de consulta</Link>
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Check-in de malestares</h3>
        <form onSubmit={submit}>
          <div className="grid grid-2">
            <div className="field">
              <label>Síntoma principal *</label>
              <input value={form.main_symptom} onChange={e=>set('main_symptom', e.target.value)} required placeholder="Ej: dolor de cabeza" />
            </div>
            <div className="field">
              <label>Intensidad (0-10) *</label>
              <input type="number" min={0} max={10} value={form.intensity} onChange={e=>set('intensity', e.target.value)} required />
            </div>
            <div className="field">
              <label>Duración / frecuencia</label>
              <input value={form.duration_text} onChange={e=>set('duration_text', e.target.value)} placeholder="Ej: 2 días, intermitente" />
            </div>
            <div className="field">
              <label>Síntomas asociados</label>
              <input value={form.associated_symptoms} onChange={e=>set('associated_symptoms', e.target.value)} placeholder="Ej: náuseas, fatiga" />
            </div>
            <div className="field">
              <label>Calidad de sueño (0-10)</label>
              <input type="number" min={0} max={10} value={form.sleep_quality} onChange={e=>set('sleep_quality', e.target.value)} />
            </div>
            <div className="field">
              <label>Ánimo (0-10)</label>
              <input type="number" min={0} max={10} value={form.mood} onChange={e=>set('mood', e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label>Medicación tomada (si aplica)</label>
            <input value={form.medication} onChange={e=>set('medication', e.target.value)} placeholder="Ej: paracetamol (no indicar dosis recomendada por el sistema)" />
          </div>
          <div className="field">
            <label>Notas</label>
            <textarea rows={4} value={form.notes} onChange={e=>set('notes', e.target.value)} placeholder="Contexto adicional, desencadenantes, etc." />
          </div>
          <button className="btn" disabled={loading} type="submit">{loading ? 'Guardando...' : 'Guardar check-in'}</button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Adjuntar documento médico (PDF) <span className="muted small">(opcional)</span></h3>
        <p className="muted small">Sube una cita médica o resultado para guardar antecedentes. El texto se extrae para referencia.</p>
        {uploadMsg && <div className="notice">{uploadMsg}</div>}
        <form onSubmit={uploadDocument}>
          <div className="grid grid-2">
            <div className="field">
              <label>Tipo de documento</label>
              <select value={docType} onChange={e=>setDocType(e.target.value)}>
                <option value="cita_medica">Cita médica</option>
                <option value="resultado_laboratorio">Resultado de laboratorio</option>
                <option value="receta">Receta / indicación</option>
                <option value="otro">Otro</option>
              </select>
            </div>
            <div className="field">
              <label>Archivo PDF</label>
              <input type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0] || null)} />
            </div>
          </div>
          <button className="btn secondary" disabled={uploading || !file} type="submit">{uploading ? 'Subiendo...' : 'Subir PDF'}</button>
        </form>

        <h4 style={{ marginTop: 18 }}>Documentos subidos</h4>
        {docs.length === 0 ? <p className="muted small">No hay documentos.</p> : (
          <table>
            <thead><tr><th>Fecha</th><th>Tipo</th><th>Archivo</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id}>
                  <td>{new Date(d.created_at).toLocaleString()}</td>
                  <td>{d.doc_type || '-'}</td>
                  <td>{d.filename}</td>
                  <td className="small muted">{d.status}</td>
                  <td><button className="btn secondary" type="button" onClick={async () => {
                    setLoadingDoc(true); setError('');
                    try { const full = await apiFetch(`/api/documents/${d.id}`); setSelectedDoc(full); }
                    catch (err:any) { setError(err.message); }
                    finally { setLoadingDoc(false); }
                  }}>{loadingDoc && selectedDoc?.id===d.id ? '...' : 'Ver'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {selectedDoc && (
          <div className="card" style={{ marginTop: 16, background: '#f9fafb' }}>
            <div style={{ display:'flex', justifyContent:'space-between', gap:12, alignItems:'center' }}>
              <h4 style={{ margin: 0 }}>Documento: {selectedDoc.filename}</h4>
              <button className="btn secondary" type="button" onClick={() => setSelectedDoc(null)}>Cerrar</button>
            </div>
            <p className="small muted" style={{ marginTop: 8 }}>
              Tipo: {selectedDoc.doc_type || '-'} · Estado: {selectedDoc.status} · {new Date(selectedDoc.created_at).toLocaleString()}
            </p>
            <h4>Texto extraído</h4>
            {selectedDoc.extracted_text ? (
              <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit', maxHeight: 320, overflow: 'auto', padding: 12, background: 'white', border: '1px solid #e5e7eb', borderRadius: 8 }}>{selectedDoc.extracted_text}</pre>
            ) : (
              <p className="muted small">No se pudo extraer texto del PDF (o el PDF no contiene texto seleccionable).</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
