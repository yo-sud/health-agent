# Arquitectura y modelo de datos

## Componentes

```text
Navegador (Vercel / Next.js)
   │  JWT en Authorization: Bearer <token>
   ▼
API (Render / FastAPI) ──► Neon (Postgres)
   │
   ├─ Guardrails (app/agents/safety.py)
   ├─ Agentes de dominio (check-in, resumen, orquestador)
   └─ Mini-LLM propio (NumPy puro, apps/api/ml_artifacts/)
```

- **Frontend (`apps/web`)**: Next.js 14 + React 18 + TypeScript. Cliente HTTP en `src/lib/api.ts`; sesión en `localStorage`.
- **Backend (`apps/api`)**: FastAPI + SQLAlchemy + psycopg (PostgreSQL) + PyPDF + NumPy. Python fijado a `3.12.7` en `.python-version`.
- **Base de datos (`db/schema.sql`)**: Postgres en Neon, con `pgcrypto` para `gen_random_uuid()`.
- **Mini-LLM (`ml/` → `apps/api/ml_artifacts/`)**: entrenamiento en PyTorch/Colab, inferencia en NumPy sin PyTorch en Render.

## Aislamiento de datos

Todas las consultas de check-ins, resúmenes y documentos filtran por `user_id` del token JWT (`get_current_user`). El seed de usuarios demo se ejecuta en el arranque de la API y no sobrescribe usuarios existentes.

Autenticación: contraseñas hasheadas con `pbkdf2_sha256`; tokens JWT HS256 (`JWT_SECRET`, expiración por defecto 1440 min).

## Tablas (`db/schema.sql`)

| Tabla | Campos clave | Propósito |
| --- | --- | --- |
| `users` | `id`, `email` (único), `full_name`, `password_hash`, `role` (`usuario`/`admin`) | Cuentas y roles |
| `checkins` | `user_id`, `checkin_date`, `main_symptom`, `intensity` (0–10), `duration_text`, `associated_symptoms`, `sleep_quality`, `mood`, `medication`, `notes`, `red_flags[]` | Registros de check-in y alertas detectadas |
| `consult_summaries` | `user_id`, `period_days`, `summary_text`, `created_at` | Resúmenes generados para la consulta |
| `documents` | `user_id`, `filename`, `doc_type`, `document_date`, `extracted_text`, `status` | PDFs cargados y texto extraído |
| `reminders` | `user_id`, `kind`, `scheduled_at`, `timezone`, `channel`, `safe_label` | Contrato de recordatorios (scaffold, sin integración externa) |
| `chat_conversations` | `user_id`, `title`, `status`, `tag`, `notes`, `created_at`, `updated_at` | Fichas del CRM del mini-LLM (`nuevo`, `en_seguimiento`, `pendiente`, `resuelto`) |
| `chat_messages` | `conversation_id`, `role`, `content`, `blocked`, `source`, `created_at` | Historial de mensajes del usuario y respuestas del mini-LLM / guardrails |

Índices: `idx_checkins_user_date (user_id, checkin_date desc)`, `idx_chat_conversations_user_updated (user_id, updated_at desc)` y `idx_chat_messages_conversation_created (conversation_id, created_at)`. Además, `create_all(checkfirst=True)` en el arranque de la API crea `chat_conversations` y `chat_messages` si aún no existen en Neon.

## CRM del mini-LLM

- En la interfaz `/chat` («Modelo y CRM») hay dos vistas: **Chat y seguimiento** (bandeja con buscador/filtros + chat con historial persistido + ficha CRM editable) y **Embudo CRM** (KPIs y tablero por estado).
- Cada llamada a `/api/llm/generate` persiste el par pregunta/respuesta (también cuando responde el guardrail) en la conversación indicada o en una recién creada.
- Aislamiento: `usuario` solo accede a sus conversaciones; `admin` accede a todas para gestión CRM (`/api/crm`), pero no escribe en el hilo de otro usuario.

## Guardrails (`apps/api/app/agents/safety.py`)

- `RED_FLAG_PATTERNS`: detecta señales de alarma y devuelve `is_urgent=True` con `URGENT_MESSAGE`.
- `evaluate_checkin`: añade alerta si `intensity >= 9`.
- `DIAGNOSIS_REQUEST` / `PRESCRIPTION_REQUEST`: bloquean pedidos de diagnóstico o receta/dosis del usuario.
- `DISCLAIMER`: se devuelve en las respuestas del agente y del mini-LLM.

En `/api/llm/generate`:
1. Se evalúa la **entrada** del usuario (urgencia, diagnóstico, receta).
2. Se genera con el mini-LLM con formato `Pregunta: ...\nRespuesta:`.
3. Se **recorta al primer bloque** para evitar continuaciones espurias del modelo pequeño.
4. A la **salida** solo se bloquea un pedido real de receta/dosis: no se bloquean menciones educativas de señales de alarma ni el disclaimer “no diagnostica ni receta” (evita falsos positivos).

## CORS

`app/main.py` combina:
- `CORS_ORIGINS` (lista separada por comas, configurada en Render).
- Expresión regular `https://health-agent(?:-[a-z0-9-]+)?\.vercel\.app` para el dominio de producción y previews del proyecto.

No se usa `*` en producción.

## Rutas de artefactos del mini-LLM

`app/core/mini_llm.py` busca `config.json`, `tokenizer.json` y `weights.npz` en:
1. `ML_ARTIFACTS_DIR` (si se define),
2. `apps/api/ml_artifacts/` (desplegado con el repo),
3. `ml/artifacts/` (desarrollo local / Colab).

Los tres archivos **deben pertenecer a la misma corrida de entrenamiento** (el tokenizador, la configuración y los pesos van juntos).
