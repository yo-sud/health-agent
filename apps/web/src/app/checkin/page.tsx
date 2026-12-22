'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken } from '@/lib/api';
import { Nav } from '@/components/Nav';

const initial = { main_symptom: '', intensity: 5, duration_text: '', associated_symptoms: '', sleep_quality: 5, mood: 5, medication: '', notes: '' };

export default function CheckinPage() {
  const router = useRouter();
  const [form, setForm] = useState<any>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);

  useEffect(() => { if (!getToken()) router.replace('/login'); }, [router]);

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

  return (
    <div>
      <Nav />
      <h1>Check-in de malestares</h1>
      <p className="muted">Registro estructurado (demo). No es diagnóstico ni reemplaza atención médica.</p>
      {error && <div className="alert">{error}</div>}
      {result?.alert && <div className="alert"><strong>Alerta:</strong> {result.alert.message}<br />Señales: {result.alert.red_flags?.join(', ')}</div>}
      {result?.notice && !result?.alert && <div className="notice">{result.notice}</div>}
      <div className="card">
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
    </div>
  );
}
