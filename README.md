# Health Agent
MVP desplegable de un agente de apoyo en salud (no diagnóstico), orientado a demostrar capacidades de agentes en un escenario realista.

## Alcance
- Multiusuario con login (roles: `usuario`, `admin`).
- Datos demo/sintéticos (no datos reales de salud).
- Check-in de malestares + historial/tendencia.
- Resumen para preparación de consulta.
- Guardrails: no diagnóstico/no receta + detección de señales de alarma.
- Listo para desplegar en **Vercel (front)** + **Render (API)** + **Neon (Postgres)**.

## Estructura
```text
health-agent/
  apps/
    api/   # FastAPI
    web/   # Next.js
  ml/      # Mini-LLM entrenado desde cero (Colab -> Render)
  db/
    schema.sql
  .env.example
```

## Despliegue

### 1) Base de datos (Neon)
1. Crea un proyecto Postgres en Neon.
2. Copia la `DATABASE_URL`.
3. Ejecuta `db/schema.sql` en el SQL editor de Neon (o con psql).

### 2) Backend (Render)
- Tipo: Web Service
- Root Directory: `apps/api`
- Build Command: `pip install -r requirements.txt`
- Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Env vars:
  - `DATABASE_URL` = cadena de Neon
  - `JWT_SECRET` = una clave larga aleatoria
  - `CORS_ORIGINS` = `https://TU-APP.vercel.app,http://localhost:3000`
  - `APP_ENV` = `production`

### 3) Frontend (Vercel)
- Root Directory: `apps/web`
- Framework: Next.js
- Env var:
  - `NEXT_PUBLIC_API_URL` = `https://TU-API.onrender.com`

## CORS (importante)
El navegador llama de Vercel -> Render (orígenes distintos). Configura `CORS_ORIGINS` en Render con el dominio exacto de Vercel.
No uses `*` en producción. Verifica preflight:

```bash
curl -i -X OPTIONS https://TU-API.onrender.com/api/checkins \
  -H "Origin: https://TU-APP.vercel.app" \
  -H "Access-Control-Request-Method: POST"
```

## Desarrollo local
### API
```bash
cd apps/api
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env  # ajustar valores
uvicorn app.main:app --reload --port 8000
```

### Web
```bash
cd apps/web
npm install
copy .env.example .env.local
npm run dev
```

## Mini-LLM desde cero (opcional)
El módulo `ml/` contiene un modelo de lenguaje pequeño entrenado desde cero (tokenizador BPE + decoder-transformer propio) en **Google Colab con GPU gratuita**, exportado a `weights.npz` y servido en Render con **NumPy puro** (`/api/llm/generate`, pantalla `/chat`).

- Ver guía completa: `ml/README.md` y el notebook `ml/notebooks/entrenar_mini_llm.ipynb`.
- Sin pesos cargados, el API sigue funcionando normalmente y `/api/llm/status` lo indica.
- Alcance: demostración educativa de un LLM propio; no reemplaza a modelos comerciales ni emite juicios clínicos.

## Nota de seguridad (salud)
- Usa datos demo/sintéticos (no datos reales de salud).
- No diagnostica ni receta.
- Ante señales de alarma, recomienda atención médica urgente.
- No incluir detalles clínicos sensibles en correos o títulos de calendario.
