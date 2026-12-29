'use client';
import { useEffect, useRef, useState } from 'react';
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
type MobilePane = 'inbox' | 'chat' | 'ficha';

const STATUS_META: Record<StatusKey, { label: string; color: string; bg: string; border: string }> = {
  nuevo: { label: 'Nuevo', color: '#155e75', bg: '#ecfeff', border: '#a5f3fc' },
  en_seguimiento: { label: 'En seguimiento', color: '#1e40af', bg: '#eff6ff', border: '#bfdbfe' },
  pendiente: { label: 'Pendiente', color: '#92400e', bg: '#fffbeb', border: '#fde68a' },
  resuelto: { label: 'Resuelto', color: '#166534', bg: '#f0fdf4', border: '#bbf7d0' },
};

const STATUS_ORDER: StatusKey[] = ['nuevo', 'en_seguimiento', 'pendiente', 'resuelto'];

const PROGRESS_BY_STATUS: Record<StatusKey, number> = {
  nuevo: 25,
  en_seguimiento: 65,
  pendiente: 40,
  resuelto: 100,
};

const NEXT_STATUS_META: Record<StatusKey, { next: StatusKey; label: string }> = {
  nuevo: { next: 'en_seguimiento', label: 'Pasar a seguimiento' },
  en_seguimiento: { next: 'pendiente', label: 'Marcar como pendiente' },
  pendiente: { next: 'resuelto', label: 'Marcar como resuelta' },
  resuelto: { next: 'en_seguimiento', label: 'Reabrir seguimiento' },
};

const suggestions = [
  '¿Cómo puedo organizar mis síntomas antes de la consulta?',
  '¿Qué debo anotar en un check-in?',
  '¿Cómo preparo un resumen para mi cita médica?',
];

type IconName =
  | 'inbox'
  | 'chat'
  | 'grid'
  | 'columns'
  | 'clock'
  | 'pause'
  | 'check'
  | 'search'
  | 'plus'
  | 'refresh'
  | 'shield'
  | 'tag'
  | 'send'
  | 'user'
  | 'arrowRight'
  | 'layers';

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (name) {
    case 'inbox':
      return (
        <svg {...common}>
          <path d="M4 4h16v16H4z" rx="3" />
          <path d="M4 14h4l2 3h4l2-3h4" />
        </svg>
      );
    case 'chat':
      return (
        <svg {...common}>
          <path d="M21 12a8 8 0 0 1-8 8H5l-2 2V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z" />
        </svg>
      );
    case 'grid':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'columns':
      return (
        <svg {...common}>
          <rect x="3" y="4" width="5" height="16" rx="1.5" />
          <rect x="10" y="4" width="5" height="11" rx="1.5" />
          <rect x="17" y="4" width="4" height="14" rx="1.5" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case 'pause':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M10 9v6M14 9v6" />
        </svg>
      );
    case 'check':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="m8.5 12.5 2.5 2.5 4.5-5" />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
    case 'plus':
      return (
        <svg {...common}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case 'refresh':
      return (
        <svg {...common}>
          <path d="M20 11a8 8 0 1 0-2 5.3" />
          <path d="M20 5v6h-6" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...common}>
          <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z" />
        </svg>
      );
    case 'tag':
      return (
        <svg {...common}>
          <path d="M20 12l-8 8-9-9V4h7l10 8z" />
          <circle cx="7.5" cy="7.5" r="1" />
        </svg>
      );
    case 'send':
      return (
        <svg {...common}>
          <path d="m22 2-7 20-4-9-9-4 20-7z" />
        </svg>
      );
    case 'user':
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c0-4 3.5-6 8-6s8 2 8 6" />
        </svg>
      );
    case 'arrowRight':
      return (
        <svg {...common}>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );
    case 'layers':
      return (
        <svg {...common}>
          <path d="m12 3 9 5-9 5-9-5 9-5z" />
          <path d="m3 13 9 5 9-5" />
        </svg>
      );
    default:
      return null;
  }
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getInitials(text: string | null | undefined): string {
  if (!text) return '?';
  const clean = text.trim();
  if (!clean) return '?';
  if (clean.includes('@')) return clean.charAt(0).toUpperCase();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function StatusBadge({ status }: { status: StatusKey }) {
  const meta = STATUS_META[status] || STATUS_META.nuevo;
  return (
    <span className="status-pill" style={{ background: meta.bg, color: meta.color, borderColor: meta.border, whiteSpace: 'nowrap' }}>
      {meta.label}
    </span>
  );
}

export default function ChatPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [tab, setTab] = useState<'chat' | 'crm'>('chat');
  const [mobilePane, setMobilePane] = useState<MobilePane>('chat');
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

  const messagesBoxRef = useRef<HTMLDivElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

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
      if (switchToChat) {
        setTab('chat');
        setMobilePane('chat');
      }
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
    setMobilePane('chat');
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
        setMobilePane('inbox');
        return undefined;
      })
      .catch((e: any) => setError(e.message || 'No se pudieron cargar las conversaciones'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  useEffect(() => {
    const el = messagesBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [activeDetail?.messages.length, pendingPrompt, activeId]);

  async function changeScope(nextScope: 'mine' | 'all') {
    setScope(nextScope);
    setActiveId(null);
    setActiveDetail(null);
    setError('');
    try {
      const rows: ConversationSummary[] = await apiFetch(`/api/crm/conversations?scope=${nextScope}`);
      setConversations(rows);
      if (rows.length > 0) await openConversation(rows[0].id);
      else startNewDraft();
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

  function applyStatusFilter(st: string) {
    setFilterStatus((prev) => (prev === st ? 'todos' : st));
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
  const inProgress = kpis.nuevo + kpis.en_seguimiento;
  const pctFollow = kpis.total ? Math.round((kpis.en_seguimiento / kpis.total) * 100) : 0;
  const pctDone = kpis.total ? Math.round((kpis.resuelto / kpis.total) * 100) : 0;

  const recentRows = filtered.slice(0, 5);
  const progressPct = activeDetail ? PROGRESS_BY_STATUS[crmForm.status] : 0;
  const turns = activeDetail ? Math.ceil(activeDetail.messages_count / 2) : 0;
  const nextAction = NEXT_STATUS_META[crmForm.status];

  const menuStatuses: { key: string; label: string; count: number; icon: IconName }[] = [
    { key: 'todos', label: 'Todas', count: kpis.total, icon: 'inbox' },
    { key: 'nuevo', label: 'Nuevas', count: kpis.nuevo, icon: 'chat' },
    { key: 'en_seguimiento', label: 'En seguimiento', count: kpis.en_seguimiento, icon: 'clock' },
    { key: 'pendiente', label: 'Pendientes', count: kpis.pendiente, icon: 'pause' },
    { key: 'resuelto', label: 'Resueltas', count: kpis.resuelto, icon: 'check' },
  ];

  return (
    <div className="chat-page">
      <Nav />

      {/* Cabecera superior */}
      <div className="crm-hero">
        <div className="crm-hero-text">
          <span className="badge">Mini-LLM desde cero + CRM</span>
          <h1>Modelo de lenguaje y CRM</h1>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            Chatea con el mini-LLM propio y gestiona cada conversación: etapa del seguimiento, etiquetas y notas. Sin diagnóstico ni receta; solo datos demo.
          </p>
        </div>
        <div className="crm-hero-actions">
          {status && (
            <span className={`crm-status-chip ${status.available ? 'ok' : ''}`}>
              <span className="crm-status-dot" />
              {status.available ? 'Modelo listo' : 'Pesos no cargados'}
            </span>
          )}
          {isAdmin && (
            <select value={scope} onChange={(e) => changeScope(e.target.value as 'mine' | 'all')} aria-label="Alcance de conversaciones">
              <option value="mine">Mis conversaciones</option>
              <option value="all">Todas las conversaciones (admin)</option>
            </select>
          )}
          <button type="button" className="btn" onClick={startNewDraft} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
            <Icon name="plus" size={16} /> Nueva conversación
          </button>
        </div>
      </div>

      {status && !status.available && (
        <div className="alert">
          <strong>El mini-LLM no tiene pesos cargados.</strong> Puedes gestionar las fichas del CRM, pero las respuestas del modelo fallarán hasta copiar los pesos y redesplegar en Render.
        </div>
      )}
      {error && (
        <div className="alert" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Cerrar aviso" style={{ border: 'none', background: 'transparent', color: '#991b1b', fontWeight: 800, cursor: 'pointer', fontSize: 16 }}>
            ✕
          </button>
        </div>
      )}

      <div className="crm-window">
        {/* Barra de navegación móvil */}
        <div className="crm-mobile-bar" role="tablist" aria-label="Secciones del CRM">
          <button type="button" role="tab" aria-selected={mobilePane === 'inbox'} className={`crm-mobile-tab ${mobilePane === 'inbox' ? 'active' : ''}`} onClick={() => setMobilePane('inbox')}>
            <Icon name="inbox" size={16} /> Bandeja <span className="crm-mobile-badge">{conversations.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={mobilePane === 'chat'} className={`crm-mobile-tab ${mobilePane === 'chat' ? 'active' : ''}`} onClick={() => setMobilePane('chat')}>
            <Icon name="chat" size={16} /> Chat
          </button>
          <button type="button" role="tab" aria-selected={mobilePane === 'ficha'} className={`crm-mobile-tab ${mobilePane === 'ficha' ? 'active' : ''}`} onClick={() => setMobilePane('ficha')}>
            <Icon name="user" size={16} /> Ficha CRM
          </button>
        </div>

        <div className="crm-grid">
          {/* ===== COLUMNA IZQUIERDA: BANDEJA Y MENÚ ===== */}
          <aside className={`crm-inbox ${mobilePane !== 'inbox' ? 'crm-mobile-hidden' : ''}`} aria-label="Bandeja de conversaciones">
            <div className="crm-brand">
              <div className="crm-brand-logo"><Icon name="layers" size={19} /></div>
              <div style={{ minWidth: 0 }}>
                <div className="crm-brand-title">Bandeja CRM</div>
                <div className="small muted" style={{ fontSize: 12 }}>{filtered.length} de {conversations.length} conversaciones</div>
              </div>
            </div>

            <div className="crm-section-label">Estados</div>
            <nav className="crm-menu" aria-label="Filtrar por estado">
              {menuStatuses.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`crm-menu-btn ${filterStatus === item.key ? 'active' : ''}`}
                  onClick={() => setFilterStatus(item.key)}
                  aria-pressed={filterStatus === item.key}
                >
                  <Icon name={item.icon} size={17} />
                  <span>{item.label}</span>
                  <span className="crm-menu-count">{item.count}</span>
                </button>
              ))}
            </nav>

            <div className="crm-section-label">Vistas</div>
            <nav className="crm-menu" aria-label="Vista principal">
              <button
                type="button"
                className={`crm-menu-btn ${tab === 'chat' ? 'active' : ''}`}
                onClick={() => { setTab('chat'); setMobilePane('chat'); }}
              >
                <Icon name="chat" size={17} />
                <span>Chat y seguimiento</span>
              </button>
              <button
                type="button"
                className={`crm-menu-btn ${tab === 'crm' ? 'active' : ''}`}
                onClick={() => { setTab('crm'); setMobilePane('chat'); }}
              >
                <Icon name="columns" size={17} />
                <span>Tablero por etapas</span>
              </button>
            </nav>

            {(filterStatus !== 'todos' || search.trim()) && (
              <button type="button" className="btn secondary" style={{ marginTop: 10, fontSize: 12, padding: '6px 10px' }} onClick={() => { setFilterStatus('todos'); setSearch(''); }}>
                Limpiar filtros
              </button>
            )}

            <div className="crm-inbox-list" aria-label="Listado de hilos">
              {loadingList && <p className="small muted" style={{ margin: '0 2px' }}>Actualizando bandeja...</p>}

              {!activeId && (
                <div className="conv-item active" style={{ padding: '10px 11px' }}>
                  <strong style={{ fontSize: 13 }}>Nueva conversación (borrador)</strong>
                  <div className="small muted" style={{ fontSize: 12 }}>Se guardará en el CRM al enviar el primer mensaje.</div>
                </div>
              )}

              {filtered.length === 0 ? (
                <p className="small muted" style={{ margin: '4px 2px' }}>
                  {conversations.length === 0 ? 'Aún no tienes conversaciones. Pulsa «Nueva conversación».' : 'No hay conversaciones que coincidan con el filtro.'}
                </p>
              ) : (
                filtered.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`crm-conv-btn ${activeId === c.id ? 'active' : ''}`}
                    onClick={() => openConversation(c.id, true)}
                  >
                    <div className="crm-conv-top">
                      <span className="crm-conv-title">{c.title}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    {c.last_message && <div className="crm-conv-preview">{c.last_message}</div>}
                    <div className="crm-conv-meta">
                      <span>{formatDate(c.last_message_at || c.updated_at)}</span>
                      <span>{c.messages_count} msgs</span>
                    </div>
                    {c.tag && <div className="small" style={{ color: '#155e75', fontSize: 11, marginTop: 3 }}>#{c.tag}</div>}
                    {scope === 'all' && c.user_email && (
                      <div className="small" style={{ color: '#1e40af', fontSize: 11, marginTop: 3, wordBreak: 'break-word' }}>{c.user_email}</div>
                    )}
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* ===== COLUMNA CENTRAL ===== */}
          <section className={`crm-center ${mobilePane !== 'chat' ? 'crm-mobile-hidden' : ''}`} aria-label="Contenido principal del CRM">
            <div className="crm-center-head">
              <div style={{ minWidth: 0, flex: '1 1 200px' }}>
                <h2>{tab === 'chat' ? 'Panel de conversaciones' : 'Tablero del seguimiento'}</h2>
                <p className="small muted" style={{ margin: 0 }}>
                  {tab === 'chat'
                    ? 'Tus métricas, hilo activo y conversaciones recientes en un solo lugar.'
                    : 'Arrastra el estado de cada tarjeta para moverla de etapa.'}
                </p>
              </div>
              <div className="crm-center-search">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por título, etiqueta o correo..."
                  aria-label="Buscar conversación"
                />
                <button
                  type="button"
                  className="crm-icon-btn"
                  title="Actualizar lista"
                  aria-label="Actualizar lista de conversaciones"
                  disabled={loadingList}
                  onClick={() => loadConversations().catch(() => setError('No se pudo actualizar la lista'))}
                >
                  <Icon name="refresh" size={18} />
                </button>
              </div>
            </div>

            {/* KPIs estilo tarjeta de acento con bloque interior oscuro */}
            <div className="crm-kpis">
              <div className="crm-kpi" style={{ background: '#ccfbf1' }}>
                <div className="crm-kpi-inner" style={{ ['--kpi-deep' as string]: '#0f766e' }}>
                  <div className="crm-kpi-top">
                    <span>Conversaciones</span>
                    <Icon name="grid" size={17} />
                  </div>
                  <div className="crm-kpi-value">{kpis.total}</div>
                  <span className="crm-kpi-badge">{inProgress} en curso</span>
                </div>
              </div>
              <div className="crm-kpi" style={{ background: '#ecfeff' }}>
                <div className="crm-kpi-inner" style={{ ['--kpi-deep' as string]: '#155e75' }}>
                  <div className="crm-kpi-top">
                    <span>En seguimiento</span>
                    <Icon name="clock" size={17} />
                  </div>
                  <div className="crm-kpi-value">{kpis.en_seguimiento}</div>
                  <span className="crm-kpi-badge">{pctFollow}% del total</span>
                </div>
              </div>
              <div className="crm-kpi" style={{ background: '#f0fdf4' }}>
                <div className="crm-kpi-inner" style={{ ['--kpi-deep' as string]: '#166534' }}>
                  <div className="crm-kpi-top">
                    <span>Resueltas</span>
                    <Icon name="check" size={17} />
                  </div>
                  <div className="crm-kpi-value">{kpis.resuelto}</div>
                  <span className="crm-kpi-badge">{pctDone}% del total</span>
                </div>
              </div>
            </div>

            {/* Barra de distribución del embudo */}
            <div className="crm-funnel-bar">
              <div className="crm-funnel-track" aria-hidden="true">
                {STATUS_ORDER.map((st) => {
                  const count = st === 'nuevo' ? kpis.nuevo : st === 'en_seguimiento' ? kpis.en_seguimiento : st === 'pendiente' ? kpis.pendiente : kpis.resuelto;
                  const width = kpis.total ? (count / kpis.total) * 100 : 0;
                  return <div key={st} style={{ width: `${width}%`, background: STATUS_META[st].color }} />;
                })}
              </div>
              <div className="crm-funnel-legend" aria-label="Distribución por etapa">
                {STATUS_ORDER.map((st) => {
                  const count = st === 'nuevo' ? kpis.nuevo : st === 'en_seguimiento' ? kpis.en_seguimiento : st === 'pendiente' ? kpis.pendiente : kpis.resuelto;
                  return (
                    <button
                      key={st}
                      type="button"
                      className={`crm-funnel-item ${filterStatus === st ? 'active' : ''}`}
                      onClick={() => applyStatusFilter(st)}
                      title={`Filtrar por ${STATUS_META[st].label}`}
                    >
                      <span className="crm-funnel-dot" style={{ background: STATUS_META[st].color }} />
                      {STATUS_META[st].label}: <strong>{count}</strong>
                    </button>
                  );
                })}
                <span className="small muted" style={{ marginLeft: 'auto', fontSize: 12 }}>{kpis.blocked} guardrails</span>
              </div>
            </div>

            {/* Conmutador de vista central */}
            <div className="crm-view-tabs">
              <div className="crm-segmented" role="tablist" aria-label="Modo de vista">
                <button type="button" role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'active' : ''} onClick={() => setTab('chat')}>
                  Chat y seguimiento
                </button>
                <button type="button" role="tab" aria-selected={tab === 'crm'} className={tab === 'crm' ? 'active' : ''} onClick={() => setTab('crm')}>
                  Tablero CRM ({filtered.length})
                </button>
              </div>
              {tab === 'chat' && (
                <button type="button" className="btn secondary" style={{ fontSize: 12, padding: '7px 11px' }} onClick={() => { setTab('crm'); setMobilePane('chat'); }}>
                  Ver todas en tablero
                </button>
              )}
            </div>

            {tab === 'chat' ? (
              <div className="crm-chat-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
                  <h3 style={{ margin: 0, fontSize: 16, wordBreak: 'break-word', minWidth: 0 }}>
                    {activeDetail ? activeDetail.title : 'Nueva conversación'}
                  </h3>
                  {activeDetail && <StatusBadge status={activeDetail.status} />}
                </div>

                {isForeignConversation && (
                  <div className="notice" style={{ padding: 10, fontSize: 13 }}>
                    Estás viendo la conversación de <strong>{activeDetail?.user_email}</strong> en modo lectura. Puedes gestionar su ficha CRM desde el panel derecho.
                  </div>
                )}

                {status?.available && !activeDetail && (
                  <div className="notice" style={{ padding: 10, fontSize: 13 }}>Modelo cargado y listo. Elige una sugerencia o escribe abajo.</div>
                )}

                {loadingDetail ? (
                  <p className="muted" style={{ minHeight: 120 }}>Cargando historial...</p>
                ) : (
                  <div className="crm-messages" ref={messagesBoxRef}>
                    {(!activeDetail || activeDetail.messages.length === 0) && !pendingPrompt && (
                      <p className="muted small">Aún no hay mensajes. Escribe una pregunta para iniciar la conversación.</p>
                    )}

                    {(activeDetail?.messages || []).map((m) => (
                      <div
                        key={m.id}
                        className="crm-bubble"
                        style={{
                          alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                          background: m.role === 'user' ? '#ccfbf1' : (m.blocked ? '#fee2e2' : '#f3f4f6'),
                        }}
                      >
                        <div className="small muted" style={{ marginBottom: 4, display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', fontSize: 11 }}>
                          <span>{m.role === 'user' ? 'Usuario' : (m.blocked ? 'Guardrail de seguridad' : 'Mini-LLM')}</span>
                          <span>{formatDate(m.created_at)}</span>
                        </div>
                        <div style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>
                      </div>
                    ))}

                    {pendingPrompt && (
                      <>
                        <div className="crm-bubble" style={{ alignSelf: 'flex-end', background: '#ccfbf1' }}>
                          <div className="small muted" style={{ marginBottom: 4, fontSize: 11 }}>Usuario</div>
                          <div style={{ whiteSpace: 'pre-wrap' }}>{pendingPrompt}</div>
                        </div>
                        <div className="small muted" style={{ alignSelf: 'flex-start', padding: '6px 10px' }}>El modelo está generando...</div>
                      </>
                    )}
                  </div>
                )}

                {!isForeignConversation && (
                  <>
                    <div className="crm-suggestions">
                      {suggestions.map((s) => (
                        <button key={s} className="crm-chip-btn" type="button" disabled={sending} onClick={() => send(s)}>
                          {s}
                        </button>
                      ))}
                    </div>

                    <form className="crm-send-form" onSubmit={(e) => { e.preventDefault(); send(prompt); }}>
                      <div className="field" style={{ flex: 1, marginBottom: 0, minWidth: 0 }}>
                        <input
                          value={prompt}
                          onChange={(e) => setPrompt(e.target.value)}
                          placeholder="Ej: ¿Cómo organizo mis síntomas para la consulta?"
                          maxLength={300}
                          aria-label="Tu pregunta"
                        />
                      </div>
                      <button className="btn" disabled={sending || !prompt.trim() || loadingDetail} type="submit" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                        <Icon name="send" size={15} /> {sending ? 'Enviando...' : 'Enviar'}
                      </button>
                    </form>
                  </>
                )}
              </div>
            ) : (
              <div className="crm-kanban">
                {STATUS_ORDER.map((st) => {
                  const meta = STATUS_META[st];
                  const cards = filtered.filter((c) => c.status === st);
                  return (
                    <div key={st} className="kanban-col">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 6 }}>
                        <strong style={{ color: meta.color, fontSize: 14 }}>{meta.label}</strong>
                        <span className="status-pill" style={{ background: meta.bg, color: meta.color, borderColor: meta.border }}>{cards.length}</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {cards.length === 0 && <p className="small muted" style={{ margin: 0 }}>Sin conversaciones.</p>}
                        {cards.map((c) => (
                          <div key={c.id} className="card" style={{ padding: 12, borderColor: meta.border }}>
                            <div style={{ fontWeight: 600, marginBottom: 6, lineHeight: 1.3, fontSize: 14, wordBreak: 'break-word' }}>{c.title}</div>
                            {c.last_message && <div className="small muted" style={{ marginBottom: 6, fontSize: 12 }}>{c.last_message}</div>}
                            {c.tag && <div className="small" style={{ color: '#155e75', marginBottom: 4, fontSize: 12 }}>#{c.tag}</div>}
                            {scope === 'all' && c.user_email && (
                              <div className="small" style={{ color: '#1e40af', marginBottom: 6, fontSize: 12, wordBreak: 'break-word' }}>{c.user_email}</div>
                            )}
                            <div className="small muted" style={{ marginBottom: 8, fontSize: 11 }}>Actualizado: {formatDate(c.updated_at)}</div>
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
            )}

            <p className="small muted" style={{ margin: '-4px 0 0', fontSize: 12 }}>
              Información orientativa, no constituye diagnóstico ni reemplaza evaluación médica. Los mensajes se guardan en el CRM de demostración.
            </p>

            {/* Tabla de conversaciones recientes */}
            <div className="crm-table-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 16 }}>Conversaciones recientes</h3>
                <button
                  type="button"
                  onClick={() => { setSearch(''); setFilterStatus('todos'); setTab('crm'); setMobilePane('chat'); }}
                  style={{ border: 'none', background: 'transparent', color: '#0f766e', fontWeight: 700, fontSize: 13, cursor: 'pointer', padding: 4 }}
                >
                  Ver todas
                </button>
              </div>
              {recentRows.length === 0 ? (
                <p className="small muted" style={{ margin: '6px 0 2px' }}>No hay conversaciones para mostrar con los filtros actuales.</p>
              ) : (
                <div className="crm-table-wrap">
                  <table className="crm-table">
                    <thead>
                      <tr>
                        <th>Conversación</th>
                        <th>Actualización</th>
                        <th>Mensajes</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentRows.map((c) => (
                        <tr key={c.id} className={`crm-row ${activeId === c.id ? 'crm-row-active' : ''}`} onClick={() => openConversation(c.id, true)}>
                          <td>
                            <div className="crm-cell-main">
                              <div className="crm-avatar-sm">{getInitials(c.title)}</div>
                              <div style={{ minWidth: 0 }}>
                                <div className="crm-cell-title">{c.title}</div>
                                <div className="crm-cell-sub">{c.last_message || (c.tag ? `#${c.tag}` : 'Sin mensajes todavía')}</div>
                              </div>
                            </div>
                          </td>
                          <td style={{ color: '#6b7280', whiteSpace: 'nowrap' }}>{formatDate(c.last_message_at || c.updated_at)}</td>
                          <td style={{ fontWeight: 600 }}>{c.messages_count}</td>
                          <td><StatusBadge status={c.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* ===== COLUMNA DERECHA: FICHA CRM (PANEL OSCURO) ===== */}
          <aside className={`crm-side-col ${mobilePane !== 'ficha' ? 'crm-mobile-hidden' : ''}`} aria-label="Ficha CRM de seguimiento">
            <div className="crm-side">
              <div className="crm-side-head">
                <h3>Ficha CRM</h3>
                {crmSaved && <span className="crm-side-saved">Guardado ✓</span>}
              </div>

              {!activeDetail ? (
                <>
                  <div className="crm-side-banner">
                    <div className="crm-side-avatar">+</div>
                  </div>
                  <div className="crm-side-name">Sin ficha seleccionada</div>
                  <div className="crm-side-sub">Cuando abras una conversación o envíes tu primer mensaje verás aquí su ficha de seguimiento.</div>

                  <div className="crm-side-progress-track"><div className="crm-side-progress-fill" style={{ width: '0%' }} /></div>
                  <div className="crm-side-stats">
                    <div className="crm-side-stat"><div className="crm-side-stat-val">0</div><div className="crm-side-stat-lbl">Mensajes</div></div>
                    <div className="crm-side-stat"><div className="crm-side-stat-val">0</div><div className="crm-side-stat-lbl">Turnos</div></div>
                    <div className="crm-side-stat"><div className="crm-side-stat-val">0</div><div className="crm-side-stat-lbl">Guardrails</div></div>
                  </div>

                  <div className="crm-side-box">
                    <h4>Cómo usar la ficha</h4>
                    <div style={{ fontSize: 13, color: '#f0fdfa', lineHeight: 1.5, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div>1. Escribe tu pregunta en el chat: la conversación se crea sola en tu CRM.</div>
                      <div>2. Cambia la etapa según el seguimiento (nuevo, seguimiento, pendiente o resuelto).</div>
                      <div>3. Añade una etiqueta corta y notas de gestión para recordar qué pendiente tienes.</div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="crm-side-banner">
                    <div className="crm-side-avatar">{getInitials(activeDetail.user_name || activeDetail.title)}</div>
                  </div>
                  <div className="crm-side-name">{activeDetail.user_name || 'Conversación propia'}</div>
                  <div className="crm-side-sub">
                    {activeDetail.user_email || 'Datos de demostración'} · {formatDate(activeDetail.updated_at)}
                  </div>

                  <div className="crm-side-sub" style={{ marginBottom: 8, fontWeight: 600 }}>
                    {progressPct}% de avance · {STATUS_META[crmForm.status].label}
                  </div>
                  <div className="crm-side-progress-track">
                    <div className="crm-side-progress-fill" style={{ width: `${progressPct}%` }} />
                  </div>

                  <div className="crm-side-stats">
                    <div className="crm-side-stat">
                      <div className="crm-side-stat-val">{activeDetail.messages_count}</div>
                      <div className="crm-side-stat-lbl">Mensajes</div>
                    </div>
                    <div className="crm-side-stat">
                      <div className="crm-side-stat-val">{turns}</div>
                      <div className="crm-side-stat-lbl">Turnos</div>
                    </div>
                    <div className="crm-side-stat">
                      <div className="crm-side-stat-val">{activeDetail.blocked_count}</div>
                      <div className="crm-side-stat-lbl">Guardrails</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="crm-side-cta"
                    disabled={savingCrm}
                    onClick={() => quickChangeStatus(activeDetail.id, nextAction.next)}
                  >
                    {nextAction.label} <Icon name="arrowRight" size={15} />
                  </button>

                  <div className="crm-side-box">
                    <h4>Gestión de la ficha</h4>
                    <div className="crm-side-form-grid">
                      <div className="field">
                        <label htmlFor="crm-title">Título / caso</label>
                        <input
                          id="crm-title"
                          ref={titleInputRef}
                          value={crmForm.title}
                          maxLength={120}
                          onChange={(e) => setCrmForm({ ...crmForm, title: e.target.value })}
                        />
                      </div>

                      <div className="field">
                        <label htmlFor="crm-status">Estado del seguimiento</label>
                        <select
                          id="crm-status"
                          value={crmForm.status}
                          onChange={(e) => setCrmForm({ ...crmForm, status: e.target.value as StatusKey })}
                        >
                          {STATUS_ORDER.map((s) => (
                            <option key={s} value={s}>{STATUS_META[s].label}</option>
                          ))}
                        </select>
                        <div className="crm-side-chips">
                          {STATUS_ORDER.map((s) => (
                            <button
                              key={s}
                              type="button"
                              className={`crm-side-chip ${crmForm.status === s ? 'active' : ''}`}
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
                          placeholder="Ej. consulta, privacidad"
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
                        <div className="crm-side-hint">Solo notas demo: no incluyas datos clínicos reales.</div>
                      </div>
                    </div>

                    <div className="crm-side-meta">
                      <div><strong>Propietario:</strong> {activeDetail.user_name || '-'} ({activeDetail.user_email || '-'})</div>
                      <div><strong>Creado:</strong> {formatDate(activeDetail.created_at)} · <strong>Actualizado:</strong> {formatDate(activeDetail.updated_at)}</div>
                    </div>

                    <div className="crm-side-actions">
                      <button type="button" className="crm-side-save" disabled={savingCrm} onClick={() => saveCrm()}>
                        {savingCrm ? 'Guardando...' : 'Guardar ficha'}
                      </button>
                      <button type="button" className="crm-side-delete" onClick={() => removeConversation(activeDetail.id)}>
                        Eliminar conversación
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
