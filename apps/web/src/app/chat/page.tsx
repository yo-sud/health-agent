'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken } from '@/lib/api';
import { Nav } from '@/components/Nav';

type Message = { role: 'user' | 'assistant'; text: string; blocked?: boolean; source?: string };

const suggestions = [
  '¿Cómo puedo organizar mis síntomas antes de la consulta?',
  '¿Qué debo anotar en un check-in?',
  '¿Cómo preparo un resumen para mi cita médica?',
];

export default function ChatPage() {
  const router = useRouter();
  const [status, setStatus] = useState<any>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    apiFetch('/api/llm/status').then(setStatus).catch(() => setStatus({ available: false }));
  }, [router]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || loading) return;
    setError('');
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setPrompt('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/llm/generate', {
        method: 'POST',
        body: JSON.stringify({ prompt: q, max_new_tokens: 90, temperature: 0.8 }),
      });
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: data.reply, blocked: data.blocked, source: data.source },
      ]);
    } catch (e: any) {
      setError(e.message || 'Error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <Nav />
      <div className="badge">Mini-LLM desde cero</div>
      <h1 style={{ marginBottom: 6 }}>Probar el modelo de lenguaje</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Modelo pequeño entrenado desde cero en la nube (tokenizador BPE + transformer propio).
        Genera texto breve con estilo de apoyo en salud; no diagnostica ni receta.
      </p>

      {status && !status.available && (
        <div className="alert">
          <strong>Aún no hay pesos cargados.</strong> Abre el notebook de Google Colab (
          <code>ml/notebooks/entrenar_mini_llm.ipynb</code>), entrena y copia <code>config.json</code>,{' '}
          <code>tokenizer.json</code> y <code>weights.npz</code> a <code>apps/api/ml_artifacts/</code>, luego haz redeploy en Render.
        </div>
      )}
      {status?.available && (
        <div className="notice">Modelo cargado y listo. Prueba una pregunta o elige una sugerencia.</div>
      )}
      {error && <div className="alert">{error}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Sugerencias para empezar</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {suggestions.map((s) => (
            <button key={s} className="btn secondary" type="button" disabled={loading} onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ minHeight: 220 }}>
        {messages.length === 0 ? (
          <p className="muted">Escribe una pregunta abajo para ver qué responde el modelo.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '80%',
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: m.role === 'user' ? '#ccfbf1' : (m.blocked ? '#fee2e2' : '#f3f4f6'),
                }}
              >
                <div className="small muted" style={{ marginBottom: 4 }}>
                  {m.role === 'user' ? 'Tú' : (m.blocked ? 'Guardrail de seguridad' : 'Mini-LLM')}
                </div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <form
        className="card"
        style={{ marginTop: 16, display: 'flex', gap: 10, alignItems: 'end' }}
        onSubmit={(e) => { e.preventDefault(); send(prompt); }}
      >
        <div className="field" style={{ flex: 1, marginBottom: 0 }}>
          <label>Tu pregunta</label>
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ej: ¿Cómo organizo mis síntomas para la consulta?"
            maxLength={300}
          />
        </div>
        <button className="btn" disabled={loading || !prompt.trim()} type="submit">
          {loading ? 'Generando...' : 'Enviar'}
        </button>
      </form>

      <p className="small muted" style={{ marginTop: 12 }}>
        Información orientativa, no constituye diagnóstico ni reemplaza evaluación médica.
      </p>
    </div>
  );
}
