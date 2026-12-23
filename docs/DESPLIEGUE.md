# Despliegue: Neon + Render + Vercel

Costo objetivo: $0 (planes gratuitos). Repositorio: `https://github.com/yo-sud/health-agent.git`, rama `main`.

## 1. Neon (Postgres)

1. Crea un proyecto Postgres en https://neon.tech.
2. Copia la cadena `DATABASE_URL` (incluye `?sslmode=require`).
3. Abre el SQL Editor de Neon y ejecuta todo `db/schema.sql`.

Verifica que existan las tablas `users`, `checkins`, `consult_summaries`, `documents`, `reminders`.

## 2. Render (API FastAPI)

En https://render.com → **New → Web Service** desde el repositorio:

| Campo | Valor |
| --- | --- |
| Root Directory | `apps/api` |
| Runtime | Python 3 (`apps/api/.python-version` fija `3.12.7`) |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |

Variables de entorno:

```text
DATABASE_URL=<cadena de Neon>
JWT_SECRET=<cadena larga aleatoria>
CORS_ORIGINS=https://health-agent-beryl.vercel.app,http://localhost:3000
APP_ENV=production
```

`ML_ARTIFACTS_DIR` es opcional; por defecto se cargan los pesos desde `apps/api/ml_artifacts/` incluidos en el repo.

Al arrancar, la API siembra los usuarios demo (`demo@healthagent.com`, `admin@healthagent.com`, contraseña `Demo1234!`).

## 3. Vercel (Web Next.js)

En https://vercel.com → **Add New → Project** desde el mismo repositorio:

| Campo | Valor |
| --- | --- |
| Root Directory | `apps/web` |
| Framework Preset | Next.js |

Variable de entorno:

```text
NEXT_PUBLIC_API_URL=https://health-agent-api.onrender.com
```

> Sin `/` al final. Esta variable se hornea en el build: si cambias la URL de la API, haz **Redeploy** en Vercel.

## 4. CORS

La API permite `CORS_ORIGINS` y el patrón `https://health-agent(?:-[a-z0-9-]+)?\.vercel\.app` (producción + previews del proyecto). Comprobación de preflight:

```bash
curl -i -X OPTIONS https://health-agent-api.onrender.com/api/checkins \
  -H "Origin: https://health-agent-beryl.vercel.app" \
  -H "Access-Control-Request-Method: POST"
```

Debe devolver `200 OK` con `Access-Control-Allow-Origin`.

## 5. Verificación end-to-end

1. `GET /health` → `{"status":"ok",...}`.
2. `GET /api/llm/status` → `"available": true` (si subiste los artefactos).
3. Web: abrir la URL estable https://health-agent-beryl.vercel.app/ (no la de preview).
4. Login con **Entrar con cuenta demo** → check-in → inicio (tendencia) → resumen de consulta (**Ver**) → subir PDF y ver texto extraído → **Probar modelo**.

## 6. Redeploys por tipo de cambio

| Cambio | Dónde redeployar |
| --- | --- |
| Código de API, guardrails o pesos en `apps/api/ml_artifacts/` | **Render** (Deploy latest commit) |
| Código de web o `NEXT_PUBLIC_API_URL` | **Vercel** |
| Esquema de BD | Ejecutar `db/schema.sql` en Neon |

Tras actualizar pesos del mini-LLM, verifica `/api/llm/status` y prueba `/chat`. Si Render sigue en un commit anterior, verifica en los logs la línea `Checking out commit <hash>` contra `git log --oneline -1`.

## Desarrollo local

```bash
# API
cd apps/api
python -m venv .venv
.venv\Scripts\activate        # Windows | source .venv/bin/activate (Linux/Mac)
pip install -r requirements.txt
copy .env.example .env        # ajustar DATABASE_URL y JWT_SECRET
uvicorn app.main:app --reload --port 8000

# Web
cd apps/web
npm install
copy .env.example .env.local  # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```
