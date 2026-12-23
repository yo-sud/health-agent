# Mini-LLM desde cero y generación de dataset con Gemini

## Alcance

Modelo de lenguaje **entrenado desde cero** en este repositorio:

- **Sin modelos preentrenados ni APIs de LLM en runtime.**
- **Gemini solo se usa opcionalmente para generar datos de entrenamiento** (`GOOGLE_API_KEY` en Colab/local; nunca en producción ni en el repo).
- Entrenamiento: PyTorch en **Google Colab con GPU T4**.
- Inferencia en Render: **NumPy puro** con caché KV (`apps/api/app/core/mini_llm.py`), sin PyTorch en el plan gratuito.
- Tamaño: ~2–4 M parámetros; Genera frases cortas con estilo del dominio. **No diagnostica ni receta** y no tiene el conocimiento de un modelo comercial.

## Piezas del módulo `ml/`

| Archivo | Función |
| --- | --- |
| `config.py` | `MiniGPTConfig` (vocab, block_size, d_model, heads, capas, etc.) |
| `tokenizer.py` | BPE propio entrenado sobre el corpus (`tokenizer.json`) |
| `model.py` | Decoder-transformer propio en PyTorch + exportación `weights.npz` (float16) |
| `corpus.py` | Corpus sintético español de la app + carga de `--extra-corpus` |
| `train.py` | Bucle AdamW + warmup/cosine, perplejidad, muestra y exportación |
| `generate_dataset_gemini.py` | Generador de pares pregunta/respuesta para entrenamiento (Gemini) |
| `notebooks/entrenar_mini_llm.ipynb` | Notebook de Colab (GPU) para clonar, entrenar y descargar artefactos |

Servicio en la API:

| Archivo | Función |
| --- | --- |
| `apps/api/app/core/mini_llm.py` | Inferencia NumPy + descubrimiento de artefactos |
| `apps/api/app/routers/llm.py` | `/api/llm/status` y `/api/llm/generate`, recorte y guardrails |
| `apps/api/ml_artifacts/` | `config.json`, `tokenizer.json`, `weights.npz` desplegados |
| `apps/web/src/app/chat/page.tsx` | Pantalla **“Probar modelo”** |

## Flujo de entrenamiento (Google Colab)

1. Abrir https://colab.research.google.com/ y cargar `ml/notebooks/entrenar_mini_llm.ipynb`.
2. **Entorno → Configurar entorno de ejecución → Acelerador de hardware: T4 GPU**.
3. Clonar/actualizar el repo desde el notebook:
   ```python
   %cd /content
   !git clone https://github.com/yo-sud/health-agent.git   # solo la primera vez
   %cd /content/health-agent
   !git pull
   %cd ml
   ```
4. Entrenar (por defecto 8000 bloques / 4000 pasos / d_model 256 en `train.py`; el notebook permite ajustar `ARGS`):
   ```python
   !python train.py --corpus-blocks 8000 --max-steps 4000
   ```
   Resultado en `ml/artifacts/`: `config.json`, `tokenizer.json`, `weights.npz` (además de `corpus_preview.txt`, `sample.txt` y `metadata.json`).
5. **Descargar esos 3 archivos de la misma corrida** y copiarlos a `apps/api/ml_artifacts/` (reemplazando los 3 juntos).
6. `git add apps/api/ml_artifacts/ && git commit -m "Actualizar pesos del mini-LLM" && git push`.
7. **Redeploy en Render** (Deploy latest commit). Verificar `GET /api/llm/status` → `"available": true` y probar `/chat`.

> No mezcles artefactos de corridas distintas: el tokenizador, la configuración y los pesos deben corresponder al mismo entrenamiento.

## Dataset opcional con Gemini (solo entrenamiento)

Sirve para mejorar las respuestas del mini-LLM con más pares pregunta/respuesta del dominio. **No se usa para responder el chat.**

### 1) Configurar la API key en la sesión de Colab

```python
import os, getpass
os.environ["GOOGLE_API_KEY"] = getpass.getpass("Pega tu GOOGLE_API_KEY (oculta): ")
print("KEY configurada:", bool(os.environ.get("GOOGLE_API_KEY")))
```

- El argumento de `getpass.getpass(...)` es solo el mensaje: **no pegues la key ahí**.
- Nunca guardes la key en el notebook, en `.env` de producción ni en commits.
- Si sospechas que se expuso, revócala y genera otra en https://aistudio.google.com/.

### 2) Elegir un modelo disponible para tu key

Los nombres de modelos cambian y Some modelos antiguos ya no están disponibles para cuentas nuevas (`gemini-1.5-flash`, `gemini-2.5-flash` pueden dar 404). Lista los tuyos:

```python
import os, json, urllib.request
key = os.environ["GOOGLE_API_KEY"]
url = f"https://generativelanguage.googleapis.com/v1beta/models?key={key}"
data = json.loads(urllib.request.urlopen(url, timeout=60).read().decode())
for m in data.get("models", []):
    if "generateContent" in m.get("supportedGenerationMethods", []):
        print(m["name"])
```

Elige un modelo `flash` de la lista (por ejemplo `gemini-flash-latest`, `gemini-3.5-flash-lite` o el que suggesta el propio mensaje de error). Usa el nombre **sin** el prefijo `models/`.

### 3) Generar el dataset

```python
%cd /content/health-agent
!git pull
%cd ml
!rm -f data/qa_gemini.txt
!python generate_dataset_gemini.py --out data/qa_gemini.txt --n 40 --batches 4 --model gemini-flash-latest
```

- Flags pegados: `--out`, `--n`, `--batches`, `--model` (sin espacio tras `--`).
- El script divide por lotes, deduplica por pregunta y escribe `Pregunta: ...\nRespuesta: ...` compatible con el entrenamiento (también acepta `.jsonl`).
- Prompt integrado: respuestas breves en español, sin diagnósticos/tratamientos/recetas, con escalamiento ante señales de alarma. Revisa igualmente `data/qa_gemini.txt` antes de entrenar.

**Errores frecuentes:**

| Error | Causa | Solución |
| --- | --- | --- |
| `404 This model ... is no longer available to new users` | Modelo retirado para tu cuenta | Elegir otro de la lista del paso 2 |
| `400 unexpected model name format` | Se dejó `NOMBRE_DEL_MODELO` o se incluyó prefijo inválido | Usar un nombre real sin `models/` |
| `503 high demand` | Saturación temporal de Google | El script reintenta automáticamente; esperar 1–2 min o probar otro `flash` |
| `error en lote: '"pregunta"'` | Versión antigua del script | `!git pull` (corregido desde commit `2085b02`) |

### 4) Reentrenar incluyendo esos datos

```python
!python train.py --corpus-blocks 8000 --max-steps 4000 --extra-corpus data/qa_gemini.txt
```

`--extra-corpus` acepta `.txt` o `.jsonl` y se concatena al corpus sintético antes de entrenar el BPE y el transformer.

### 5) Publicar

Descarga `config.json`, `tokenizer.json`, `weights.npz` de `ml/artifacts/` (esta corrida) → copia a `apps/api/ml_artifacts/` → commit+push → **Redeploy en Render** → verifica `/api/llm/status` y `/chat`.

## Recorte y guardrails del chat

`apps/api/app/routers/llm.py`:
- Formatea `Pregunta: <prompt>\nRespuesta:` y genera con `max_new_tokens`, `temperature`, `top_k`.
- Recorta la salida al primer bloque (marcadores `pregunta:`, `respuesta:`, `registro de check-in:`, `resumen para consulta`, `check-in:`) para evitar que el modelo pequeño continúe con otra QA.
- Evalúa entrada y salida con `app/agents/safety.py`. En salida solo bloquea indicios reales de receta/dosis; no bloquea menciones educativas de señales de alarma ni el disclaimer “no diagnostica ni receta”.

## Límites y mejoras

- Modelo pequeño: puede repetir frases o añadir texto extra; el recorte y los guardrails limpian los casos más comunes.
- Para mejorar respuestas: más pares QA de calidad (incluyendo las preguntas exactas de la demo), más `--max-steps` y, si hace falta, ajustar `d_model`/`n_layers`.
- Ninguna clave ni modelo externo participa en la inferencia en producción.
