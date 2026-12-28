"""Generacion con el mini-LLM entrenado desde cero, con guardrails y persistencia CRM."""
from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agents.safety import DISCLAIMER, evaluate_user_input
from app.core.db import get_db
from app.core.mini_llm import find_artifacts_dir, get_model
from app.core.security import get_current_user
from app.models.models import User
from app.services.conversations import add_turn, get_or_create_for_turn

router = APIRouter(prefix="/api/llm", tags=["llm"])


class GenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=300)
    max_new_tokens: int = Field(80, ge=10, le=120)
    temperature: float = Field(0.8, ge=0.0, le=1.2)
    top_k: int = Field(40, ge=0, le=100)
    conversation_id: Optional[uuid.UUID] = None


@router.get("/status")
def llm_status():
    d = find_artifacts_dir()
    return {
        "available": d is not None,
        "model": "mini-gpt-desde-cero",
        "artifacts_dir": str(d) if d else None,
        "note": "Modelo de lenguaje pequeño entrenado desde cero; no diagnostica ni receta.",
    }


def _run_model_reply(payload: GenerateRequest) -> tuple[str, str, bool, list[str]]:
    """Devuelve (reply, source, blocked, red_flags) aplicando guardrails de entrada y salida."""
    safety = evaluate_user_input(payload.prompt)
    if safety.is_urgent:
        return safety.message, "guardrail", True, list(safety.red_flags or [])
    if safety.blocked_reason:
        return safety.message, "guardrail", True, []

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
    # mencionarlos de forma educativa (ej. listar señales de alarma).
    if out_safety.blocked_reason == "prescription_request":
        return (
            "Puedo ayudarte a organizar tus registros y preparar preguntas para tu consulta, "
            "pero no puedo ofrecer diagnósticos, tratamientos ni indicaciones de medicamentos."
        ), "guardrail_output", False, []

    return text, "mini-llm", False, []


@router.post("/generate")
def generate(
    payload: GenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    prompt = payload.prompt.strip()
    reply, source, blocked, red_flags = _run_model_reply(payload)

    conv = get_or_create_for_turn(db, payload.conversation_id, current_user, prompt)
    add_turn(db, conv, prompt, reply, blocked=blocked, source=source)
    db.commit()

    return {
        "reply": reply,
        "source": source,
        "blocked": blocked,
        "red_flags": red_flags,
        "disclaimer": DISCLAIMER,
        "conversation_id": str(conv.id),
        "conversation_status": conv.status,
    }
