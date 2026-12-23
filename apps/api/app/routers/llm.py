"""Generacion con el mini-LLM entrenado desde cero, con los mismos guardrails del agente."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agents.safety import DISCLAIMER, evaluate_user_input
from app.core.db import get_db
from app.core.mini_llm import find_artifacts_dir, get_model
from app.core.security import get_current_user
from app.models.models import User

router = APIRouter(prefix="/api/llm", tags=["llm"])


class GenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=300)
    max_new_tokens: int = Field(80, ge=10, le=120)
    temperature: float = Field(0.8, ge=0.0, le=1.2)
    top_k: int = Field(40, ge=0, le=100)


@router.get("/status")
def llm_status():
    d = find_artifacts_dir()
    return {
        "available": d is not None,
        "model": "mini-gpt-desde-cero",
        "artifacts_dir": str(d) if d else None,
        "note": "Modelo de lenguaje pequeño entrenado desde cero; no diagnostica ni receta.",
    }


@router.post("/generate")
def generate(
    payload: GenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    safety = evaluate_user_input(payload.prompt)
    if safety.is_urgent:
        return {
            "reply": safety.message,
            "source": "guardrail",
            "blocked": True,
            "red_flags": safety.red_flags,
            "disclaimer": DISCLAIMER,
        }
    if safety.blocked_reason:
        return {
            "reply": safety.message,
            "source": "guardrail",
            "blocked": True,
            "red_flags": [],
            "disclaimer": DISCLAIMER,
        }

    model = get_model()
    if model is None:
        raise HTTPException(
            status_code=503,
            detail="El mini-LLM aún no tiene pesos. Entrena en Google Colab y copia config.json, tokenizer.json y weights.npz a apps/api/ml_artifacts/.",
        )

    prompt = payload.prompt.strip()
    formatted = prompt if prompt.startswith("Pregunta:") else f"Pregunta: {prompt}\nRespuesta:"
    try:
        text = model.generate(
            formatted,
            max_new_tokens=payload.max_new_tokens,
            temperature=payload.temperature,
            top_k=payload.top_k,
        ).strip()
    except Exception as exc:  # pragma: no cover - fallo de inferencia no debe tumbar el API
        raise HTTPException(status_code=500, detail=f"Error al generar: {exc}")

    # El modelo pequeño puede continuar generando otro bloque; recortamos al primero.
    lower = text.lower()
    cut = len(text)
    for marker in [
        "\npregunta:", " pregunta:", "¿pregunta:", "\npregunta ",
        "\nrespuesta:", " respuesta:",
        "\nregistro de check-in:", " registro de check-in:",
        "\nresumen para consulta", " resumen para consulta",
        "\ncheck-in:", " check-in:",
    ]:
        idx = lower.find(marker)
        if idx > 20:
            cut = min(cut, idx)
    text = text[:cut].strip()

    out_safety = evaluate_user_input(text)
    # En salida solo bloqueamos indicaciones reales de receta/dosis.
    # No bloqueamos por "diagnóstico" ni por red flags: el modelo pequeño puede
    # mencionarlos de forma educativa (ej. listar señales de alarma) y eso generaba
    # falsos positivos que reemplazaban respuestas válidas.
    if out_safety.blocked_reason == "prescription_request":
        text = (
            "Puedo ayudarte a organizar tus registros y preparar preguntas para tu consulta, "
            "pero no puedo ofrecer diagnósticos, tratamientos ni indicaciones de medicamentos."
        )
        source = "guardrail_output"
    else:
        source = "mini-llm"

    return {
        "reply": text,
        "source": source,
        "blocked": False,
        "red_flags": [],
        "disclaimer": DISCLAIMER,
    }
