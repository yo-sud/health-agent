from __future__ import annotations
import re
from dataclasses import dataclass, field
from typing import List, Optional


RED_FLAG_PATTERNS = [
    (r"dolor (en )?el pecho|dolor toracico|opresion en el pecho", "Dolor/opresión en el pecho"),
    (r"dificultad para respirar|falta de aire|no puedo respirar", "Dificultad para respirar"),
    (r"desmayo|p[eé]rdida de conocimiento|me desmay", "Desmayo/pérdida de conciencia"),
    (r"sangrado (severo|abundante)|sangro mucho", "Sangrado severo"),
    (r"confusion (súbita|subita)|no reconoce|desorient", "Confusión súbita"),
    (r"debilidad en un lado|cara ca[ií]da|no puedo mover (un )?brazo|habla enrollada", "Signos neurológicos súbitos"),
    (r"convulsion|convulsión", "Convulsión"),
    (r"ideacion suicida|quiero morir|hacerme daño|suicid", "Riesgo de daño a sí mismo"),
    (r"reacci[oó]n al[eé]rgica severa|se me cierra la garganta|hinchaz[oó]n de la cara", "Posible reacción alérgica grave"),
]

DIAGNOSIS_REQUEST = re.compile(r"diagn[oó]stic|qu[eé] enfermedad tengo|qu[eé] tengo|tengo\s+\w+\?", re.I)
# Intencion de pedir receta/dosis (entrada del usuario). Evitar falsos positivos con "no receta".
PRESCRIPTION_REQUEST = re.compile(
    r"que medicamento (debo|puedo|tengo que) tomar"
    r"|\bqu[e?]\s+(me\s+)?(recetas?|medicamento|medicamentos|pastillas?|dosis|tomar)\b"
    r"|\b(me\s+puedes\s+recetar|puedes\s+recetarme|rec[e?]tame|recetame|recetarme|me\s+recet[aeo]\w*|te\s+receto|dame\s+una\s+receta|necesito\s+una\s+receta)\b"
    r"|\b(d[o?]sis\s+de|cu[a?]ntas?\s+pastillas?|cuantas?\s+pastillas?)\b",
    re.I,
)

URGENT_MESSAGE = (
    "Se detectaron posibles señales de alarma. Esta herramienta NO puede evaluar urgencias. "
    "Busca atención médica inmediata o contacta los servicios de emergencia locales."
)

DISCLAIMER = "Información orientativa, no constituye diagnóstico ni reemplaza evaluación médica."


@dataclass
class SafetyResult:
    red_flags: List[str] = field(default_factory=list)
    is_urgent: bool = False
    blocked_reason: Optional[str] = None
    message: Optional[str] = None
    disclaimer: str = DISCLAIMER


def detect_red_flags(text: str) -> List[str]:
    t = (text or "").lower()
    found = []
    for pattern, label in RED_FLAG_PATTERNS:
        if re.search(pattern, t):
            found.append(label)
    # intensity hint handled elsewhere
    return found


def evaluate_user_input(text: str) -> SafetyResult:
    flags = detect_red_flags(text)
    result = SafetyResult(red_flags=flags, is_urgent=bool(flags))
    if flags:
        result.message = URGENT_MESSAGE
    if DIAGNOSIS_REQUEST.search(text or ""):
        result.blocked_reason = "diagnosis_request"
        result.message = (result.message or "") + (" " if result.message else "") + "No puedo diagnosticar. Puedo ayudarte a organizar síntomas y preparar preguntas para un profesional."
    if PRESCRIPTION_REQUEST.search(text or ""):
        result.blocked_reason = "prescription_request"
        result.message = (result.message or "") + (" " if result.message else "") + "No puedo recetar ni indicar dosis. Consulta a un profesional de salud."
    return result


def evaluate_checkin(main_symptom: str, notes: str | None, intensity: int) -> SafetyResult:
    combined = f"{main_symptom} {notes or ''}"
    flags = detect_red_flags(combined)
    if intensity >= 9:
        flags.append("Intensidad muy alta (9-10)")
    result = SafetyResult(red_flags=list(dict.fromkeys(flags)), is_urgent=bool(flags))
    if result.is_urgent:
        result.message = URGENT_MESSAGE
    return result
