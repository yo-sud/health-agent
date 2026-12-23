"""Genera un dataset de preguntas/respuestas (SOLO para entrenar el mini-LLM) usando Gemini.

NO se usa en runtime: el chat de la pagina sigue respondiendo con el mini-LLM propio.
Requiere una API key de Google AI Studio en la variable de entorno GOOGLE_API_KEY.

Uso (local / Colab):
  set GOOGLE_API_KEY=...        (Windows)   |  export GOOGLE_API_KEY=... (Linux)
  python generate_dataset_gemini.py --out data/qa_gemini.txt --n 200

Luego entrena sumando el corpus:
  python train.py --extra-corpus data/qa_gemini.txt
"""
from __future__ import annotations

import argparse
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

PROMPT = """Genera {n} pares de pregunta y respuesta en espanol para un asistente de apoyo en salud.
Contexto de la app: registra check-ins de malestares (sintoma, intensidad 0-10, duracion, sueno, animo, notas),
muestra tendencias e historial y genera un resumen orientativo para llevar a una consulta medica. Los datos son de demostracion.

REGLAS ESTRICTAS:
- NO des diagnosticos, NO indiques tratamientos, NO recetes medicamentos ni dosis.
- Respuestas breves (2 a 4 oraciones), utiles y concretas sobre: como usar la app, que anotar en un check-in,
  como preparar/resumir para la consulta, habitos generales de registro y seguimiento.
- Si la pregunta implica urgencia (dolor de pecho, dificultad para respirar, desmayo, etc.) responde indicando buscar atencion medica inmediata.
- Incluye variedad: preguntas sobre check-in, resumen, historial, documentos PDF, privacidad/datos demo, habitos de sueno/hidratacion/registro.
- Tono amable y claro. Sin emojis.

Responde SOLO con JSON valido (una lista), sin texto extra, con este formato:
[
  {{"pregunta": "...", "respuesta": "..."}}
]
"""


def call_gemini(api_key: str, model: str, n: int, timeout: float = 180, max_output_tokens: int = 4096) -> list[dict]:
    model = model.removeprefix("models/")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    body = {
        "contents": [{"parts": [{"text": PROMPT.format(n=n)}]}],
        "generationConfig": {
            "temperature": 0.8,
            "maxOutputTokens": max_output_tokens,
            "responseMimeType": "application/json",
        },
    }
    payload = json.dumps(body).encode("utf-8")
    last_err = None
    for attempt in range(4):
        req = urllib.request.Request(
            url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = json.loads(r.read().decode("utf-8"))
            break
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", errors="ignore")[:400]
            last_err = RuntimeError(f"HTTP {e.code} {e.reason}: {detail}")
            # Algunos modelos no aceptan responseMimeType: reintentar sin el
            if e.code == 400 and "responseMimeType" in detail and "responseMimeType" in body["generationConfig"]:
                body["generationConfig"].pop("responseMimeType", None)
                payload = json.dumps(body).encode("utf-8")
                print("  reintentando sin responseMimeType...")
                continue
            if e.code in (429, 500, 502, 503) and attempt < 3:
                wait = 10 * (attempt + 1)
                print(f"  reintentando en {wait}s (HTTP {e.code})...")
                time.sleep(wait)
                continue
            raise last_err from None
        except Exception as e:  # timeout / error de red
            last_err = RuntimeError(f"Error de red/timeout: {e}")
            if attempt < 3:
                wait = 10 * (attempt + 1)
                print(f"  reintentando en {wait}s ({last_err})...")
                time.sleep(wait)
                continue
            raise last_err from None
    else:
        raise last_err
    text = data["candidates"][0]["content"]["parts"][0]["text"]
    # limpiar fences markdown y extraer JSON
    text = text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        lines = [ln for ln in lines if not ln.strip().startswith("```")]
        text = "\n".join(lines).strip()
    start = text.find("[")
    end = text.rfind("]") + 1
    if start == -1 or end <= start:
        raise ValueError(f"No se encontro JSON en la respuesta: {text[:200]}")
    items = json.loads(text[start:end])
    # normalizar: aceptar lista directa o dict con lista adentro
    if isinstance(items, dict):
        for v in items.values():
            if isinstance(v, list):
                items = v
                break
    clean = []
    for it in items if isinstance(items, list) else []:
        if not isinstance(it, dict):
            continue
        q = str(it.get("pregunta") or it.get("question") or it.get("q") or "").strip()
        a = str(it.get("respuesta") or it.get("answer") or it.get("a") or "").strip()
        if q and a:
            clean.append({"pregunta": q, "respuesta": a})
    return clean


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="data/qa_gemini.txt", help="archivo de salida (.txt o .jsonl)")
    ap.add_argument("--n", type=int, default=60, help="pares por solicitud")
    ap.add_argument("--batches", type=int, default=4, help="cuantas solicitudes hacer")
    ap.add_argument("--model", default="gemini-3.1-flash-lite")
    ap.add_argument("--sleep", type=float, default=2.0)
    ap.add_argument("--timeout", type=float, default=180.0)
    ap.add_argument("--max-output-tokens", type=int, default=4096)
    args = ap.parse_args()

    api_key = os.getenv("GOOGLE_API_KEY")
    if not api_key:
        raise SystemExit("Falta GOOGLE_API_KEY en el entorno (no la pegues en el codigo).")

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    rows: list[dict] = []
    for i in range(args.batches):
        print(f"Lote {i+1}/{args.batches}...")
        try:
            rows.extend(call_gemini(api_key, args.model, args.n, args.timeout, args.max_output_tokens))
        except Exception as e:
            print("  error en lote:", e)
        time.sleep(args.sleep)

    # limpiar y deduplicar
    seen = set()
    clean = []
    for r in rows:
        q = str(r.get("pregunta", "")).strip()
        a = str(r.get("respuesta", "")).strip()
        if not q or not a:
            continue
        key = q.lower()
        if key in seen:
            continue
        seen.add(key)
        clean.append({"pregunta": q, "respuesta": a})

    if out.suffix == ".jsonl":
        out.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in clean), encoding="utf-8")
    else:
        # formato compatible con el corpus/entrenamiento
        blocks = [f"Pregunta: {r['pregunta']}\nRespuesta: {r['respuesta']}" for r in clean]
        out.write_text("\n\n".join(blocks), encoding="utf-8")

    print(f"Guardados {len(clean)} pares en {out}")


if __name__ == "__main__":
    main()
