# Referencia de la API

Base URL local: `http://localhost:8000` · Producción: `https://health-agent-api.onrender.com`

Documentación interactiva (FastAPI): `/docs` · Health check: `GET /health` → `{"status": "ok", "service": "health-agent-api"}`

Salvo `/health`, `/api/auth/login` y `/api/auth/register`, todos los endpoints requieren:

```http
Authorization: Bearer <access_token>
```

## Autenticación (`/api/auth`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Crea usuario rol `usuario`; devuelve token + datos |
| `POST` | `/api/auth/login` | Valida credenciales; devuelve `TokenResponse` |
| `GET` | `/api/auth/me` | Datos del usuario autenticado |

Ejemplo de login:

```bash
curl -X POST https://health-agent-api.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@healthagent.com","password":"Demo1234!"}'
```

## Check-ins (`/api/checkins`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/api/checkins` | Crea check-in; devuelve `{checkin, alert, notice}` con alertas de safety |
| `GET` | `/api/checkins?limit=20` | Lista propios (1–100), ordenados por fecha desc |
| `GET` | `/api/checkins/trend?days=7` | Tendencia del periodo (1–90 días): conteo, promedio, máx/mín, síntomas frecuentes |

Campos de creación: `main_symptom`, `intensity` (0–10), `duration_text`, `associated_symptoms`, `sleep_quality` (0–10), `mood` (0–10), `medication`, `notes`, `checkin_date` opcional.

## Resúmenes de consulta (`/api/consult`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/api/consult/summary?days=7` | Genera y guarda resumen (1–30 días) |
| `GET` | `/api/consult/summaries` | Últimos 20 resúmenes propios |

## Documentos (`/api/documents`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/api/documents/upload` | `multipart/form-data`: `file` (PDF ≤ 5 MB) y `doc_type`; extrae texto de hasta 10 páginas |
| `GET` | `/api/documents` | Últimos 50 documentos propios |
| `GET` | `/api/documents/{document_id}` | Detalle + `extracted_text` (solo si pertenece al usuario) |

## Agente / intents (`/api/agent`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/api/agent/route` | `{message}` → intención detectada + `user_id` |

## Recordatorios (`/api/reminders`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `POST` | `/api/reminders` | Valida contrato (`kind`: `cita`/`medicacion`/`checkin`; `channel`: `calendar`/`email`) y devuelve `status: scaffolded` sin integración externa; etiqueta segura sin detalles clínicos |

## Mini-LLM (`/api/llm`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/llm/status` | `{available, model, artifacts_dir, note}` |
| `POST` | `/api/llm/generate` | Genera respuesta del mini-LLM con guardrails |

Cuerpo de `/api/llm/generate`:

```json
{
  "prompt": "¿Qué debo anotar en un check-in?",
  "max_new_tokens": 80,
  "temperature": 0.8,
  "top_k": 40
}
```

Respuesta: `{reply, source, blocked, red_flags, disclaimer}` donde `source` es `mini-llm`, `guardrail` o `guardrail_output`. Si no hay artefactos cargados devuelve `503` con instrucciones de entrenamiento/publicación.

## Errores habituales

- `401`: token ausente/inválido o credenciales incorrectas.
- `400`: validación (PDF inválido, archivo > 5 MB, email repetido, campos fuera de rango).
- `404`: recurso inexistente o de otro usuario.
- `503` en `/api/llm/generate`: faltan artefactos del mini-LLM en Render.
