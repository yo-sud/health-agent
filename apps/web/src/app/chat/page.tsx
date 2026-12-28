'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken, getUser } from '@/lib/api';
import { Nav } from '@/components/Nav';

type StatusKey = 'nuevo' | 'en_seguimiento' | 'pendiente' | 'resuelto';

type ConversationSummary = {
  id: string;
  user_id: string;
  user_email: string | null;
  user_name: string | null;
  title: string;
  status: StatusKey;
  tag: string | null;
  notes: string;
  created_at: string | null;
  updated_at: string | null;
  messages_count: number;
  blocked_count: number;
  last_message: string | null;
  last_message_at: string | null;
};

type ChatMessageItem = {
  id: string;
  role: string;
  content: string;
  blocked: boolean;
  source: string;
  created_at: string | null;
};

type ConversationDetail = ConversationSummary & { messages: ChatMessageItem[] };

const STATUS_META: Record<StatusKey, { label: string; color: string; bg: string; border: string }> = {
  nuevo: { label: 'Nuevo', color: '#155e75', bg: '#ecfeff', border: '#a5f3fc' },
  en_seguimiento: { label: 'En seguimiento', color: '#1e40af', bg: '#eff6ff', border: '#bfdbfe' },
  pendiente: { label: 'Pendiente', color: '#92400e', bg: '#fffbeb', border: '#fde68a' },
  resuelto: { label: 'Resuelto', color: '#166534', bg: '#f0fdf4', border: '#bbf7d0' },
};

const STATUS_ORDER: StatusKey[] = ['nuevo', 'en_seguimiento', 'pendiente', 'resuelto'];

const suggestions = [
  '¿Cómo puedo organizar mis síntomas antes de la consulta?',
  '¿Qué debo anotar en un check-in?',
  '¿Cómo preparo un resumen para mi cita médica?',
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function StatusBadge({ status }: { status: StatusKey }) {
  const meta = STATUS_META[status] || STATUS_META.nuevo;
  return (
    <span className="status-pill" style={{ background: meta.bg, color: meta.color, borderColor: meta.border }}>
      {meta.label}
    </span>
  );
}

export default function ChatPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [tab, setTab] = useState<'chat' | 'crm'>('chat');
  const [status, setStatus] = useState<any>(null);

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeDetail, setActiveDetail] = useState<ConversationDetail | null>(null);

  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [filterStatus, setFilterStatus] = useState<string>('todos');
  const [search, setSearch] = useState('');

  const [crmForm, setCrmForm] = useState({ title: '', status: 'nuevo' as StatusKey, tag: '', notes: '' });
  const [crmSaved, setCrmSaved] = useState(false);

  const [prompt, setPrompt] = useState('');
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [savingCrm, setSavingCrm] = useState(false);
  const [error, setError] = useState('');

  const isAdmin = user?.role === 'admin';
  const isForeignConversation = Boolean(activeDetail && user && activeDetail.user_id !== user.id);

  function applyDetail(detail: ConversationDetail) {
    setActiveDetail(detail);
    setActiveId(detail.id);
    setCrmForm({
      title: detail.title,
      status: detail.status,
      tag: detail.tag || '',
      notes: detail.notes || '',
    });
  }

  async function loadConversations(): Promise<ConversationSummary[]> {
    setLoadingList(true);
    try {
      const rows: ConversationSummary[] = await apiFetch(`/api/crm/conversations?scope=${scope}`);
      setConversations(rows);
      return rows;
    } finally {
      setLoadingList(false);
    }
  }

  async function openConversation(id: string, switchToChat = false) {
    setError('');
    setLoadingDetail(true);
    try {
      const detail: ConversationDetail = await apiFetch(`/api/crm/conversations/${id}`);
      applyDetail(detail);
      setCrmSaved(false);
      if (switchToChat) setTab('chat');
    } catch (e: any) {
      setError(e.message || 'No se pudo abrir la conversación');
    } finally {
      setLoadingDetail(false);
    }
  }

  function startNewDraft() {
    setError('');
    setActiveId(null);
    setActiveDetail(null);
    setPrompt('');
    setCrmForm({ title: '', status: 'nuevo', tag: '', notes: '' });
    setCrmSaved(false);
    setTab('chat');
  }

  useEffect(() => {
    if (!getToken()) { router.replace('/login'); return; }
    const u = getUser();
    setUser(u);
    apiFetch('/api/llm/status').then(setStatus).catch(() => setStatus({ available: false }));
    apiFetch('/api/crm/conversations?scope=mine')
      .then((rows: ConversationSummary[]) => {
        setConversations(rows);
        if (rows.length > 0) return openConversation(rows[0].id);
        return undefined;
      })
      .catch((e: any) => setError(e.message || 'No se pudieron cargar las conversaciones'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  async function changeScope(nextScope: 'mine' | 'all') {
    setScope(nextScope);
    setActiveId(null);
    setActiveDetail(null);
    setError('');
    try {
      const rows: ConversationSummary[] = await apiFetch(`/api/crm/conversations?scope=${nextScope}`);
      setConversations(rows);
      if (rows.length > 0) await openConversation(rows[0].id);
    } catch (e: any) {
      setError(e.message || 'Error al filtrar conversaciones');
    }
  }

  async function send(text: string) {
    const q = text.trim();
    if (!q || sending) return;
    setError('');
    setPendingPrompt(q);
    setPrompt('');
    setSending(true);
    try {
      const data = await apiFetch('/api/llm/generate', {
        method: 'POST',
        body: JSON.stringify({
          prompt: q,
          max_new_tokens: 90,
          temperature: 0.8,
          conversation_id: activeId,
        }),
      });
      const convId = data.conversation_id as string;
      const detail: ConversationDetail = await apiFetch(`/api/crm/conversations/${convId}`);
      applyDetail(detail);
      await loadConversations();
    } catch (e: any) {
      setError(e.message || 'Error al generar la respuesta');
    } finally {
      setPendingPrompt(null);
      setSending(false);
    }
  }

  async function saveCrm(overrideStatus?: StatusKey) {
    if (!activeDetail) return;
    setSavingCrm(true);
    setError('');
    try {
      const payload = {
        title: crmForm.title.trim() || 'Nueva conversación',
        status: overrideStatus || crmForm.status,
        tag: crmForm.tag.trim() || null,
        notes: crmForm.notes,
      };
      const updated: ConversationDetail = await apiFetch(`/api/crm/conversations/${activeDetail.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      applyDetail(updated);
      const { messages: _messages, ...summary } = updated;
      setConversations((prev) => prev.map((c) => (c.id === summary.id ? summary : c)));
      setCrmSaved(true);
      setTimeout(() => setCrmSaved(false), 2500);
    } catch (e: any) {
      setError(e.message || 'No se pudo guardar la ficha CRM');
    } finally {
      setSavingCrm(false);
    }
  }

  async function quickChangeStatus(id: string, nextStatus: StatusKey) {
    setError('');
    try {
      const updated: ConversationDetail = await apiFetch(`/api/crm/conversations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, status: updated.status, updated_at: updated.updated_at } : c)));
      if (activeDetail?.id === id) {
        setActiveDetail(updated);
        setCrmForm((f) => ({ ...f, status: nextStatus }));
      }
    } catch (e: any) {
      setError(e.message || 'No se pudo actualizar el estado');
    }
  }

  async function removeConversation(id: string) {
    if (!window.confirm('¿Eliminar esta conversación y su historial de gestión? Esta acción no se puede deshacer.')) return;
    setError('');
    try {
      await apiFetch(`/api/crm/conversations/${id}`, { method: 'DELETE' });
      const rows = await loadConversations();
      if (activeId === id) {
        const remaining = rows.filter((c) => c.id !== id);
        if (remaining.length > 0) await openConversation(remaining[0].id);
        else startNewDraft();
      }
    } catch (e: any) {
      setError(e.message || 'No se pudo eliminar la conversación');
    }
  }

  const qLower = search.trim().toLowerCase();
  const filtered = conversations.filter((c) => {
    if (filterStatus !== 'todos' && c.status !== filterStatus) return false;
    if (!qLower) return true;
    return (
      c.title.toLowerCase().includes(qLower) ||
      (c.tag || '').toLowerCase().includes(qLower) ||
      (c.last_message || '').toLowerCase().includes(qLower) ||
      (c.user_email || '').toLowerCase().includes(qLower)
    );
  });

  const kpis = {
    total: conversations.length,
    nuevo: conversations.filter((c) => c.status === 'nuevo').length,
    en_seguimiento: conversations.filter((c) => c.status === 'en_seguimiento').length,
    pendiente: conversations.filter((c) => c.status === 'pendiente').length,
    resuelto: conversations.filter((c) => c.status === 'resuelto').length,
    blocked: conversations.reduce((acc, c) => acc + (c.blocked_count || 0), 0),
  };

  return (
    <div>
      <Nav />
      <div className="badge">Mini-LLM desde cero + CRM</div>
      <h1 style={{ marginBottom: 6 }}>Modelo de lenguaje y CRM de conversaciones</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Chatea con el mini-LLM propio y gestiona cada conversación en el CRM: estado del embudo, etiquetas y notas de seguimiento.
        No diagnostica ni receta; usa solo datos sintéticos de demostración.
      </p>

      {status && !status.available && (
        <div className="alert">
          <strong>El mini-LLM no tiene pesos cargados.</strong> Puedes gestionar las fichas del CRM, pero las respuestas del modelo fallarán hasta copiar los pesos y redesplegar en Render.
        </div>
      )}
      {error && <div className="alert">{error}</div>}

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'chat' ? 'active' : ''}`} onClick={() => setTab('chat')}>
          Chat y seguimiento
        </button>
        <button type="button" className={`tab-btn ${tab === 'crm' ? 'active' : ''}`} onClick={() => setTab('crm')}>
          Embudo CRM ({conversations.length})
        </button>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {isAdmin && (
            <div style={{ width: 250 }}>
              <select value={scope} onChange={(e) => changeScope(e.target.value as 'mine' | 'all')} aria-label="Alcance de conversaciones">
                <option value="mine">Mis conversaciones</option>
                <option value="all">Todas las conversaciones (admin)</option>
              </select>
            </div>
          )}
          <button type="button" className="btn" onClick={startNewDraft}>+ Nueva conversación</button>
        </div>
      </div>

      {tab === 'chat' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16, alignItems: 'start' }}>
          {/* Columna 1: bandeja de conversaciones */}
          <div className="card" style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Conversaciones</h3>
              <span className="small muted">{filtered.length} de {conversations.length}</span>
            </div>

            <div className="field">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por título, etiqueta o correo..."
                aria-label="Buscar conversación"
              />
            </div>
            <div className="field">
              <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} aria-label="Filtrar por estado">
                <option value="todos">Todos los estados</option>
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>{STATUS_META[s].label}</option>
                ))}
              </select>
            </div>

            {loadingList && <p className="small muted">Actualizando bandeja...</p>}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 520, overflowY: 'auto' }}>
              {!activeId && (
                <div className="conv-item active">
                  <strong>Nueva conversación (borrador)</strong>
                  <div className="small muted">Se guardará en el CRM al enviar el primer mensaje.</div>
                </div>
              )}
              {filtered.length === 0 && activeId ? (
                <p className="small muted" style={{ margin: 0 }}>No hay conversaciones que coincidan con el filtro.</p>
              ) : (
                filtered.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`conv-item ${activeId === c.id ? 'active' : ''}`}
                    onClick={() => openConversation(c.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start', marginBottom: 4 }}>
                      <strong style={{ fontSize: 14, lineHeight: 1.3 }}>{c.title}</strong>
                      <StatusBadge status={c.status} />
                    </div>
                    {c.last_message && (
                      <div className="small muted" style={{ marginBottom: 4 }}>{c.last_message}</div>
                    )}
                    <div className="small" style={{ display: 'flex', justifyContent: 'space-between', color: '#6b7280', flexWrap: 'wrap', gap: 4 }}>
                      <span>{c.tag ? `#${c.tag} · ` : ''}{formatDate(c.last_message_at || c.updated_at)}</span>
                      <span>{c.messages_count} msgs</span>
                    </div>
                    {scope === 'all' && c.user_email && (
                      <div className="small" style={{ color: '#1e40af', marginTop: 3 }}>{c.user_email}</div>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Columna 2: chat */}
          <div style={{ minWidth: 0 }}>
            <div className="card" style={{ minHeight: 360 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ margin: 0 }}>{activeDetail ? activeDetail.title : 'Nueva conversación'}</h3>
                {activeDetail && <StatusBadge status={activeDetail.status} />}
              </div>

              {isForeignConversation && (
                <div className="notice" style={{ padding: 10 }}>
                  Estás viendo la conversación de <strong>{activeDetail?.user_email}</strong> en modo lectura.
                  Puedes gestionar su ficha CRM desde el panel de la derecha.
                </div>
              )}

              {status?.available && !activeDetail && (
                <div className="notice" style={{ padding: 10 }}>Modelo cargado y listo. Elige una sugerencia o escribe abajo.</div>
              )}

              {loadingDetail ? (
                <p className="muted">Cargando historial...</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14, maxHeight: 480, overflowY: 'auto' }}>
                  {(!activeDetail || activeDetail.messages.length === 0) && !pendingPrompt && (
                    <p className="muted">Aún no hay mensajes. Escribe una pregunta para iniciar la conversación.</p>
                  )}

                  {(activeDetail?.messages || []).map((m) => (
                    <div
                      key={m.id}
                      style={{
                        alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                        maxWidth: '88%',
                        padding: '10px 14px',
                        borderRadius: 10,
                        background: m.role === 'user' ? '#ccfbf1' : (m.blocked ? '#fee2e2' : '#f3f4f6'),
                      }}
                    >
                      <div className="small muted" style={{ marginBottom: 4, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                        <span>{m.role === 'user' ? 'Usuario' : (m.blocked ? 'Guardrail de seguridad' : 'Mini-LLM')}</span>
                        <span>{formatDate(m.created_at)}</span>
                      </div>
                      <div style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>
                    </div>
                  ))}

                  {pendingPrompt && (
                    <>
                      <div style={{ alignSelf: 'flex-end', maxWidth: '88%', padding: '10px 14px', borderRadius: 10, background: '#ccfbf1' }}>
                        <div className="small muted" style={{ marginBottom: 4 }}>Tú</div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{pendingPrompt}</div>
                      </div>
                      <div className="small muted" style={{ alignSelf: 'flex-start', padding: '6px 10px' }}>El modelo está generando...</div>
                    </>
                  )}
                </div>
              )}

              {!isForeignConversation && (
                <>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {suggestions.map((s) => (
                      <button key={s} className="btn secondary" type="button" style={{ fontSize: 12, padding: '6px 10px' }} disabled={sending} onClick={() => send(s)}>
                        {s}
                      </button>
                    ))}
                  </div>

                  <form style={{ display: 'flex', gap: 8, alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); send(prompt); }}>
                    <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                      <input
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="Ej: ¿Cómo organizo mis síntomas para la consulta?"
                        maxLength={300}
                        aria-label="Tu pregunta"
                      />
                    </div>
                    <button className="btn" disabled={sending || !prompt.trim() || loadingDetail} type="submit">
                      {sending ? 'Enviando...' : 'Enviar'}
                    </button>
                  </form>
                </>
              )}
            </div>
            <p className="small muted" style={{ marginTop: 8, marginBottom: 0 }}>
              Información orientativa, no constituye diagnóstico ni reemplaza evaluación médica. Los mensajes se guardan en el CRM de demostración.
            </p>
          </div>

          {/* Columna 3: ficha CRM */}
          <div className="card" style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>Ficha CRM</h3>
              {crmSaved && <span className="small" style={{ color: '#166534', fontWeight: 600 }}>Guardado ✓</span>}
            </div>

            {!activeDetail ? (
              <p className="muted small" style={{ margin: 0 }}>
                Cuando envíes el primer mensaje o abras una conversación de la bandeja, aquí podrás gestionar su estado, etiqueta y notas de seguimiento.
              </p>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="crm-title">Título del contacto / caso</label>
                  <input
                    id="crm-title"
                    value={crmForm.title}
                    maxLength={120}
                    onChange={(e) => setCrmForm({ ...crmForm, title: e.target.value })}
                  />
                </div>

                <div className="field">
                  <label htmlFor="crm-status">Estado en el embudo</label>
                  <select
                    id="crm-status"
                    value={crmForm.status}
                    onChange={(e) => setCrmForm({ ...crmForm, status: e.target.value as StatusKey })}
                  >
                    {STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>{STATUS_META[s].label}</option>
                    ))}
                  </select>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
                    {STATUS_ORDER.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className="btn secondary"
                        style={{ fontSize: 11, padding: '4px 8px', background: crmForm.status === s ? STATUS_META[s].bg : undefined, color: STATUS_META[s].color }}
                        onClick={() => { setCrmForm({ ...crmForm, status: s }); quickChangeStatus(activeDetail.id, s); }}
                      >
                        {STATUS_META[s].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="crm-tag">Etiqueta</label>
                  <input
                    id="crm-tag"
                    value={crmForm.tag}
                    maxLength={40}
                    placeholder="Ej. consulta, seguimiento, privacidad"
                    onChange={(e) => setCrmForm({ ...crmForm, tag: e.target.value })}
                  />
                </div>

                <div className="field">
                  <label htmlFor="crm-notes">Notas de seguimiento</label>
                  <textarea
                    id="crm-notes"
                    rows={4}
                    value={crmForm.notes}
                    maxLength={1000}
                    placeholder="Notas de gestión para el seguimiento..."
                    onChange={(e) => setCrmForm({ ...crmForm, notes: e.target.value })}
                  />
                  <div className="small muted" style={{ marginTop: 4 }}>
                    Usa notas de gestión demo; no incluyas datos clínicos personales reales.
                  </div>
                </div>

                <div className="small muted" style={{ background: '#f8fafc', borderRadius: 8, padding: 10, marginBottom: 12 }}>
                  <div><strong>Propietario:</strong> {activeDetail.user_name || '-'} ({activeDetail.user_email || '-'})</div>
                  <div><strong>Mensajes:</strong> {activeDetail.messages_count} · <strong>Bloqueados por seguridad:</strong> {activeDetail.blocked_count}</div>
                  <div><strong>Actualizado:</strong> {formatDate(activeDetail.updated_at)}</div>
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="btn" disabled={savingCrm} onClick={() => saveCrm()}>
                    {savingCrm ? 'Guardando...' : 'Guardar ficha'}
                  </button>
                  <button
                    type="button"
                    className="btn secondary"
                    style={{ color: '#b91c1c' }}
                    onClick={() => removeConversation(activeDetail.id)}
                  >
                    Eliminar
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div>
          {/* KPIs del embudo */}
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', marginBottom: 16 }}>
            <div className="card" style={{ padding: 14 }}><div className="small muted">Total conversaciones</div><div style={{ fontSize: 26, fontWeight: 700 }}>{kpis.total}</div></div>
            <div className="card" style={{ padding: 14 }}><div className="small" style={{ color: STATUS_META.nuevo.color }}>Nuevas</div><div style={{ fontSize: 26, fontWeight: 700, color: STATUS_META.nuevo.color }}>{kpis.nuevo}</div></div>
            <div className="card" style={{ padding: 14 }}><div className="small" style={{ color: STATUS_META.en_seguimiento.color }}>En seguimiento</div><div style={{ fontSize: 26, fontWeight: 700, color: STATUS_META.en_seguimiento.color }}>{kpis.en_seguimiento}</div></div>
            <div className="card" style={{ padding: 14 }}><div className="small" style={{ color: STATUS_META.pendiente.color }}>Pendientes</div><div style={{ fontSize: 26, fontWeight: 700, color: STATUS_META.pendiente.color }}>{kpis.pendiente}</div></div>
            <div className="card" style={{ padding: 14 }}><div className="small" style={{ color: STATUS_META.resuelto.color }}>Resueltas</div><div style={{ fontSize: 26, fontWeight: 700, color: STATUS_META.resuelto.color }}>{kpis.resuelto}</div></div>
            <div className="card" style={{ padding: 14 }}><div className="small muted">Respuestas guardrail</div><div style={{ fontSize: 26, fontWeight: 700 }}>{kpis.blocked}</div></div>
          </div>

          <div className="card" style={{ marginBottom: 16, padding: 14 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <input
                style={{ flex: 2, minWidth: 200 }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar en el embudo por título, etiqueta o correo..."
                aria-label="Buscar en el embudo"
              />
              <button type="button" className="btn secondary" onClick={() => loadConversations().catch(() => undefined)} disabled={loadingList}>
                {loadingList ? 'Actualizando...' : 'Actualizar'}
              </button>
            </div>
          </div>

          {/* Tablero por estado */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, alignItems: 'start' }}>
            {STATUS_ORDER.map((st) => {
              const meta = STATUS_META[st];
              const cards = filtered.filter((c) => c.status === st);
              return (
                <div key={st} className="kanban-col">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <strong style={{ color: meta.color }}>{meta.label}</strong>
                    <span className="status-pill" style={{ background: meta.bg, color: meta.color, borderColor: meta.border }}>{cards.length}</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {cards.length === 0 && <p className="small muted" style={{ margin: 0 }}>Sin conversaciones.</p>}
                    {cards.map((c) => (
                      <div key={c.id} className="card" style={{ padding: 12, borderColor: meta.border }}>
                        <div style={{ fontWeight: 600, marginBottom: 6, lineHeight: 1.3 }}>{c.title}</div>
                        {c.last_message && <div className="small muted" style={{ marginBottom: 6 }}>{c.last_message}</div>}
                        {c.tag && <div className="small" style={{ color: '#155e75', marginBottom: 4 }}>#{c.tag}</div>}
                        {scope === 'all' && c.user_email && (
                          <div className="small" style={{ color: '#1e40af', marginBottom: 6 }}>{c.user_email}</div>
                        )}
                        <div className="small muted" style={{ marginBottom: 8 }}>Última actividad: {formatDate(c.updated_at)}</div>
                        <select
                          value={c.status}
                          onChange={(e) => quickChangeStatus(c.id, e.target.value as StatusKey)}
                          style={{ padding: '6px 8px', fontSize: 13, marginBottom: 8 }}
                          aria-label={`Cambiar estado de ${c.title}`}
                        >
                          {STATUS_ORDER.map((s) => (
                            <option key={s} value={s}>{STATUS_META[s].label}</option>
                          ))}
                        </select>
                        <button type="button" className="btn secondary" style={{ width: '100%', fontSize: 13, padding: '7px 10px' }} onClick={() => openConversation(c.id, true)}>
                          Abrir en chat
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
