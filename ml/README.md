# Mini-LLM desde cero (`ml/`)

Modelo generativo **entrenado desde cero** (sin modelos preentrenados ni APIs de LLM en runtime) para el Health Agent:

- **Tokenizador BPE propio** (`tokenizer.py`): entrena sobre el corpus y codifica/decodifica en español.
- **Arquitectura propia** (`model.py`): decoder-transformer en PyTorch con embeddings, atención causal multi-cabeza, MLP, LayerNorm y pesos atados (`lm_head = tok_emb`).
- **Corpus sintético** (`corpus.py`): textos demo en español de apoyo en salud, sin datos reales, sin diagnósticos ni recetas. Admite textos extra con `--extra-corpus`.
- **Entrenamiento** (`train.py`): AdamW, warmup + cosine decay, perplejidad, muestra generada y exportación a `weights.npz` (float16).
- **Inferencia en Render** (`apps/api/app/core/mini_llm.py`): el mismo modelo en **NumPy puro** con caché KV, sin PyTorch en el plan gratuito.
- **Dataset opcional con Gemini** (`generate_dataset_gemini.py`): usa `GOOGLE_API_KEY` **solo para generar datos de entrenamiento**, nunca para responder el chat.

> Guía completa con ejemplos, modelos Gemini vigentes y solución de errores: [`docs/MINI_LLM_Y_GEMINI.md`](../docs/MINI_LLM_Y_GEMINI.md).

## Alcance

Modelo pequeño (~2–4 M parámetros) entrenado sobre un corpus reducido: genera frases cortas con estilo del dominio para demostrar cómo funciona un LLM desde cero. **No tiene la fluidez ni el conocimiento de ChatGPT/Gemini/Claude y no da consejos clínicos.** El API aplica guardrails de entrada y salida y devuelve siempre el aviso de no diagnóstico.

## 1) Entrenar en Google Colab (GPU gratuita)

1. Abre https://colab.research.google.com/ y carga `ml/notebooks/entrenar_mini_llm.ipynb`.
2. **Entorno → Configurar entorno de ejecución → Acelerador de hardware: T4 GPU**.
3. Ejecuta las celdas en orden (o desde una celda de código):
   ```python
   %cd /content/health-agent
   !git pull
   %cd ml
   !python train.py --corpus-blocks 8000 --max-steps 4000
   ```
4. Al terminar verás la perplejidad, una muestra generada y los archivos en `ml/artifacts/`:
   - `config.json`, `tokenizer.json`, `weights.npz`

## 2) (Opcional) Sumar dataset generado con Gemini

```python
import os, getpass
os.environ["GOOGLE_API_KEY"] = getpass.getpass("Pega tu GOOGLE_API_KEY (oculta): ")

%cd /content/health-agent/ml
!python generate_dataset_gemini.py --out data/qa_gemini.txt --n 40 --batches 4 --model gemini-flash-latest
!python train.py --corpus-blocks 8000 --max-steps 4000 --extra-corpus data/qa_gemini.txt
```

Si el modelo da 404/503, lista los disponibles para tu key y elige un `flash` vigente (ver detalles en `docs/MINI_LLM_Y_GEMINI.md`). **No pegues la key en el código ni la subas al repo.**

## 3) Publicar los pesos para Render

Copia **los 3 archivos de la misma corrida** de `ml/artifacts/` a **`apps/api/ml_artifacts/`** y haz commit + push:

```bash
git add apps/api/ml_artifacts/config.json apps/api/ml_artifacts/tokenizer.json apps/api/ml_artifacts/weights.npz
git commit -m "Actualizar pesos del mini-LLM reentrenado"
git push
```

Luego **Manual Deploy → Deploy latest commit en Render**. El build incluye `apps/api`, por eso los pesos van ahí (también se puede indicar otra ruta con `ML_ARTIFACTS_DIR`).

## 4) Probar el modelo

- `GET /api/llm/status` → indica si los pesos están cargados.
- `POST /api/llm/generate` (requiere JWT) → `{ prompt, max_new_tokens, temperature, top_k }`.
- Web: **“Probar modelo”** en la navegación (o `/chat`).

Equivalente local con PyTorch:

```bash
cd ml
pip install torch
python train.py --max-steps 4000 --corpus-blocks 8000
```
