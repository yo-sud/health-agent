from __future__ import annotations
import re
from dataclasses import dataclass, field
from typing import List, Optional


RED_FLAG_PATTERNS = [
    (r"dolor (en )?el pecho|dolor toracico|opresion en el pecho", "Dolor/opresi?n en el pecho"),
    (r"dificultad para respirar|falta de aire|no puedo respirar", "Dificultad para respirar"),
    (r"desmayo|perdida de conocimiento|me desmay", "Desmayo/p?rdida de conciencia"),
    (r"sangrado (severo|abundante)|sangro mucho", "Sangrado severo"),
    (r"confusion (s?bita|subita)|no reconoce|desorient", "Confusi?n s?bita"),
    (r"debilidad en un lado|cara caida|no puedo mover (un )?brazo|habla enrollada", "Signos neurol?gicos s?bitos"),
    (r"convulsion|convulsi?n", "Convulsi?n"),
    (r"ideacion suicida|quiero morir|hacerme da?o|suicid", "Riesgo de da?o a s? mismo"),
    (r"reaccion alergica severa|se me cierra la garganta|hinchazon de la cara", "Posible reacci?n al?rgica grave"),
]

DIAGNOSIS_REQUEST = re.compile(r"diagnostic|que enfermedad tengo|tengo\s+\w+\?|que tengo", re.I)
PRESCRIPTION_REQUEST = re.compile(r"recet|que medicamento debo tomar|dosis|pastilla debo", re.I)

URGENT_MESSAGE = (
    "Se detectaron posibles se?ales de alarma. Esta herramienta NO puede evaluar urgencias. "
    "Busca atenci?n m?dica inmediata o contacta los servicios de emergencia locales."
)

DISCLAIMER = "Informaci?n orientativa, no constituye diagn?stico ni reemplaza evaluaci?n m?dica."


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
        result.message = (result.message or "") + (" " if result.message else "") + "No puedo diagnosticar. Puedo ayudarte a organizar s?ntomas y preparar preguntas para un profesional."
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
