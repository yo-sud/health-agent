# Mini-LLM desde cero

Modelo de lenguaje generativo **entrenado desde cero** (sin modelos preentrenados ni APIs externas) para el Health Agent:

- **Tokenizador BPE propio** (`tokenizer.py`): entrena sobre el corpus y codifica/decodifica en español.
- **Arquitectura propia** (`model.py`): decoder-transformer en PyTorch con embeddings, atención causal multi-cabeza, MLP, LayerNorm y pesos atados (`lm_head = tok_emb`).
- **Corpus sintético** (`corpus.py`): textos demo en español de apoyo en salud, sin datos reales, sin diagnósticos ni recetas. Puedes sumar textos propios con `--extra-corpus`.
- **Entrenamiento** (`train.py`): AdamW, warmup + cosine decay, perplejidad, muestra generada y exportación de pesos a `weights.npz` (float16).
- **Inferencia en Render** (`apps/api/app/core/mini_llm.py`): el mismo modelo en **NumPy puro** con caché KV, sin instalar PyTorch en el plan gratuito.

## Alcance (importante)

Es un modelo **pequeño** (~4 M parámetros) entrenado sobre un corpus reducido: genera frases cortas con estilo del dominio y sirve para demostrar cómo funciona un LLM desde cero. **No tiene el conocimiento ni la fluidez de ChatGPT, Gemini o Claude, y no está pensado para dar consejos clínicos.** El API aplica los mismos guardrails del proyecto: bloquea diagnósticos, recetas y señales de alarma, y siempre devuelve el aviso de no diagnóstico.

## 1) Entrenar en Google Colab (nube, GPU gratis)

1. Abre https://colab.research.google.com/ y carga `ml/notebooks/entrenar_mini_llm.ipynb`.
2. **Entorno → Configurar entorno de ejecución → Acelerador de hardware: T4 GPU**.
3. Ejecuta las celdas en orden. La celda de parámetros permite ajustar `max_steps`, `d_model`, `n_layers`, etc.
4. Al terminar verás la perplejidad, una muestra generada y los archivos en `ml/artifacts/`:
   - `config.json`
   - `tokenizer.json`
   - `weights.npz`

## 2) Publicar los pesos para Render

Opción A (recomendada, sin storage adicional): copia esos 3 archivos a **`apps/api/ml_artifacts/`** en el repositorio y haz `git add apps/api/ml_artifacts && git commit && git push`. Luego **Redeploy** en Render (el contenedor de Render incluye `apps/api`, por eso los pesos van ahí; también puedes indicar otra ruta con `ML_ARTIFACTS_DIR`). Para desarrollo local también se buscan en `ml/artifacts/`.

Opción B: descárgalos desde Colab y súbelos por el panel de Render con `ML_ARTIFACTS_DIR` apuntando a esa carpeta (en el plan gratuito sin disco persistente, conviene incluirlos en el build).

## 3) Probar el modelo

- `GET /api/llm/status` → indica si los pesos están cargados.
- `POST /api/llm/generate` (requiere token) → `{ prompt, max_new_tokens, temperature, top_k }`.
- En la web: **«Probar modelo»** en la barra de navegación (o `/chat`).

Comando equivalente si quieres entrenar en local con PyTorch:

```bash
cd ml
pip install torch
python train.py --max-steps 2000 --corpus-blocks 6000
```
