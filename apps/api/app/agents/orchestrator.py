from app.agents.safety import evaluate_user_input

INTENTS = {
    "checkin": ["checkin", "malestar", "sintoma", "síntoma", "dolor", "registrar", "me siento"],
    "consulta": ["consulta", "cita", "medico", "médico", "resumen", "preparar"],
    "documento": ["documento", "pdf", "examen", "resultado", "laboratorio"],
    "recordatorio": ["recordatorio", "alarma", "calendario", "correo", "agendar"],
    "orientacion": ["especialista", "a quien ir", "a quién ir", "orientacion", "orientación"],
}


def route_intent(text: str) -> dict:
    safety = evaluate_user_input(text)
    t = (text or "").lower()
    intent = "otro"
    for name, keywords in INTENTS.items():
        if any(k in t for k in keywords):
            intent = name
            break
    return {
        "intent": intent,
        "agent": {
            "checkin": "checkin_agent",
            "consulta": "consult_prep_agent",
            "documento": "documents_agent",
            "recordatorio": "reminders_agent",
            "orientacion": "guidance_agent",
            "otro": "orchestrator",
        }[intent],
        "safety": {
            "is_urgent": safety.is_urgent,
            "red_flags": safety.red_flags,
            "message": safety.message,
            "disclaimer": safety.disclaimer,
        },
    }
