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
  "top_k": 40,
  "conversation_id": null
}
```

`conversation_id` es opcional (UUID): si no se envía o es `null`, se crea una conversación nueva en el CRM; si se envía, el turno se añade a esa conversación propia del usuario. El guardrail también se guarda en el historial de la ficha.

Respuesta: `{reply, source, blocked, red_flags, disclaimer, conversation_id, conversation_status}` donde `source` es `mini-llm`, `guardrail` o `guardrail_output`. Si no hay artefactos cargados devuelve `503` con instrucciones de entrenamiento/publicación.

## CRM conversacional (`/api/crm`)

Gestiona las conversaciones del mini-LLM en Neon (tablas `chat_conversations` y `chat_messages`, creadas automáticamente al iniciar la API). Usa solo datos demo sintéticos.

Estados del embudo (`status`): `nuevo`, `en_seguimiento`, `pendiente`, `resuelto`.

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/crm/conversations?status=&scope=mine&limit=200` | Lista resúmenes con `messages_count`, `blocked_count`, `last_message`, `tag`, `status`, etc. `status` filtra por etapa. `scope=all` solo surte efecto si el usuario tiene rol `admin` |
| `POST` | `/api/crm/conversations` | Crea conversación propia (`title`, `status`, `tag`, `notes`) → `201` |
| `GET` | `/api/crm/conversations/{conversation_id}` | Detalle con el arreglo `messages` ordenado cronológicamente |
| `PATCH` | `/api/crm/conversations/{conversation_id}` | Actualiza parcialmente `title`, `status`, `tag` (`null` la limpia) o `notes` (máx. 1000 caracteres) |
| `DELETE` | `/api/crm/conversations/{conversation_id}` | Elimina la conversación y sus mensajes → `{ok, deleted_id}` |

Reglas de acceso:
- Un usuario con rol `usuario` solo ve y gestiona sus conversaciones (`user_id` del JWT). Intentar leer, editar, borrar o escribir en el LLM dentro de una conversación ajena devuelve `403` (`404` si el ID no existe).
- Un usuario con rol `admin` puede listar todas con `scope=all`, ver detalles, actualizar la ficha CRM y eliminar conversaciones, pero solo escribe mensajes al mini-LLM en sus propias conversaciones.
- Al enviar un mensaje nuevo en una conversación en estado `pendiente` o `resuelto`, pasa automáticamente a `en_seguimiento`.

## Errores habituales

- `401`: token ausente/inválido o credenciales incorrectas.
- `400`: validación (PDF inválido, archivo > 5 MB, email repetido, campos fuera de rango).
- `404`: recurso inexistente o de otro usuario.
- `503` en `/api/llm/generate`: faltan artefactos del mini-LLM en Render.
