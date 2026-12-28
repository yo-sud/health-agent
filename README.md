# Health Agent

Asistente web de **apoyo en salud (no diagnóstico)** para registrar malestares, revisar tendencias y preparar un resumen para la consulta médica. Incluye además un **mini-LLM entrenado desde cero** que responde preguntas breves del dominio en el chat.

> Demostración con datos sintéticos: no diagnostica, no receta y no sustituye la evaluación de un profesional de salud. Ante señales de alarma recomienda atención médica inmediata.

## En producción

| Servicio | URL |
| --- | --- |
| Web (Next.js en Vercel) | https://health-agent-beryl.vercel.app/ |
| API (FastAPI en Render) | https://health-agent-api.onrender.com |
| Health check | https://health-agent-api.onrender.com/health |
| Estado del mini-LLM | https://health-agent-api.onrender.com/api/llm/status |

**Cuentas demo** (creadas automáticamente al iniciar la API):

| Rol | Email | Contraseña |
| --- | --- | --- |
| `usuario` | `demo@healthagent.com` | `Demo1234!` |
| `admin` | `admin@healthagent.com` | `Demo1234!` |

En la pantalla de login también está el botón **“Entrar con cuenta demo”**.

## Qué incluye

- **Multiusuario**: registro/login con JWT; cada usuario solo ve sus propios datos (`user_id`).
- **Check-in**: síntoma principal, intensidad 0–10, duración, síntomas asociados, sueño, ánimo, notas y detección de señales de alarma.
- **Historial y tendencias**: últimos check-ins, intensidad promedio, máximo/mínimo y síntomas frecuentes.
- **Resumen para consulta**: generación a partir de los check-ins del periodo elegido + historial de resúmenes con vista completa.
- **Documentos PDF**: carga de PDF (máx. 5 MB, hasta 10 páginas) con extracción de texto y vista del texto extraído.
- **Guardrails**: bloqueo de pedidos de diagnóstico/receta y escalamiento ante señales de alarma o intensidad 9–10.
- **Mini-LLM propio**: tokenizador BPE + decoder-transformer entrenados desde cero en Colab, servidos en Render con NumPy puro (`/chat`, `/api/llm/*`).
- **CRM de conversaciones del mini-LLM** (`/chat`, `/api/crm/*`): guarda el historial de chat en Neon, ficha de gestión con estado del embudo (`nuevo`, `en_seguimiento`, `pendiente`, `resuelto`), etiquetas y notas, tablero tipo kanban con KPIs y buscador. Cada usuario gestiona solo sus conversaciones; el rol `admin` puede ver y gestionar todas (`scope=all`). Se crean automáticamente las tablas y datos demo sintéticos al arrancar la API.
- **Dataset opcional con Gemini**: usado **únicamente** para generar datos de entrenamiento del mini-LLM; nunca para responder el chat.

## Estructura

```text
health-agent/
  apps/
    api/                 # FastAPI (Render)
      app/
        main.py          # app, CORS, seed de usuarios demo, routers
        core/            # config, DB, JWT, inferencia NumPy del mini-LLM
        models/          # SQLAlchemy + Pydantic
        agents/          # check-in, resumen, orquestador, safety/guardrails
        routers/         # auth, checkins, consult, agent, documents, reminders, llm, crm
        services/        # lógica compartida (conversaciones y seguimiento CRM)
      ml_artifacts/      # config.json, tokenizer.json, weights.npz (misma corrida)
      requirements.txt
      .python-version    # 3.12.7
    web/                 # Next.js 14 (Vercel)
      src/app/           # login, dashboard, checkin, consulta, chat
      src/components/    # navegación
      src/lib/api.ts     # cliente HTTP con JWT
  ml/                    # Mini-LLM desde cero (entrenamiento en Colab)
    tokenizer.py, model.py, corpus.py, config.py, train.py
    generate_dataset_gemini.py
    notebooks/entrenar_mini_llm.ipynb
    artifacts/           # salida local/Colab del entrenamiento
  db/schema.sql          # esquema Postgres (Neon)
  docs/                  # documentación detallada
  .env.example
```

## Documentación

- **PDF descargable:** [`docs/Health-Agent-Documentacion.pdf`](docs/Health-Agent-Documentacion.pdf) (17 páginas, toda la documentación compilada). Para regenerarlo: `pip install fpdf2 && python docs/build_pdf.py`.
- [Guía de uso de la web](docs/USO.md)
- [Arquitectura y modelo de datos](docs/ARQUITECTURA.md)
- [Referencia de la API](docs/API.md)
- [Despliegue (Neon + Render + Vercel)](docs/DESPLIEGUE.md)
- [Mini-LLM desde cero y dataset con Gemini](docs/MINI_LLM_Y_GEMINI.md)
- [Guía corta del módulo `ml/`](ml/README.md)

## Despliegue rápido

1. **Neon**: crea el proyecto Postgres y ejecuta `db/schema.sql`.
2. **Render** (`Root Directory: apps/api`):
   - Build: `pip install -r requirements.txt`
   - Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Env: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS=https://health-agent-beryl.vercel.app,http://localhost:3000`, `APP_ENV=production`
3. **Vercel** (`Root Directory: apps/web`):
   - Env: `NEXT_PUBLIC_API_URL=https://health-agent-api.onrender.com` (sin `/` al final)

Detalles y verificación de CORS en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## Mini-LLM en dos líneas

Entrena en Colab GPU con `ml/notebooks/entrenar_mini_llm.ipynb` → descarga `config.json`, `tokenizer.json`, `weights.npz` de **la misma corrida** → reemplaza `apps/api/ml_artifacts/` → push → **Redeploy en Render**. Opcionalmente genera datos extra con `ml/generate_dataset_gemini.py` (Gemini solo para entrenar). Ver [docs/MINI_LLM_Y_GEMINI.md](docs/MINI_LLM_Y_GEMINI.md).

## Seguridad y alcance

- Usa **solo datos de demostración**, no información clínica real.
- El modelo es pequeño (~2–4 M parámetros) y generativo por predicción de siguiente token: puede ser repetitivo o impreciso.
- El chat es orientativo y aplica guardrails de entrada y salida; no emite diagnósticos, tratamientos ni dosis.
- La API key de Google (`GOOGLE_API_KEY`) se usa solo al generar datos de entrenamiento y **nunca** se guarda en el repositorio ni en variables de entorno de producción.
