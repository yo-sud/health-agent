"""Corpus sintetico en espanol para entrenar el mini-LLM (datos demo, sin informacion real de salud)."""
from __future__ import annotations

import random
from pathlib import Path

SYMPTOMS = [
    "dolor de cabeza", "fatiga", "molestias estomacales", "dolor de espalda",
    "congestion nasal", "mareo leve", "insomnio", "tension en los hombros",
    "nauseas leves", "sequedad de boca", "palpitaciones leves", "dolor muscular",
    "sensacion de cansancio", "estornudos frecuentes", "ardor leve", "calambres",
]
DURATIONS = [
    "desde hace un dia", "desde hace dos dias", "desde hace tres dias",
    "intermitente durante la semana", "por la manana", "por la tarde",
    "despues de caminar", "al final del dia", "de forma leve", "en los ultimos dias",
]
ASSOCIATED = [
    "sueño fragmentado", "poco apetito", "sed mas frecuente", "irritabilidad leve",
    "concentracion reducida", "sensacion de pesadez", "sin otros sintomas", "sudoracion leve",
]
CONTEXTS = [
    "tras una semana exigente", "despues de cambiar la rutina", "sin causa aparente",
    "coincidiendo con travies", "despues de dormir poco", "en dias de mucho trabajo",
    "al retomar la actividad fisica", "de forma gradual",
]
TOPICS = [
    "el registro de sintomas", "la rutina de sueño", "la hidratacion durante el dia",
    "la preparacion de la consulta medica", "el seguimiento de la intensidad",
    "las notas sobre el contexto", "la comunicacion con el profesional de salud",
    "la organizacion de antecedentes", "los habitos diarios", "el descanso",
]
QUESTIONS = [
    "¿Cuando comenzo el malestar?", "¿Que hace que mejore o empeore?",
    "¿Con que frecuencia aparece?", "¿Cambio la intensidad durante el dia?",
    "¿Hubo algun cambio reciente en la rutina?", "¿Que sintomas aparecen junto al principal?",
    "¿Como ha sido el sueno en los ultimos dias?", "¿Que preguntas quiero llevar a la consulta?",
]
SAFETY_MESSAGES = [
    "Si aparece dolor en el pecho o dificultad para respirar, busca atencion medica inmediata.",
    "Ante un desmayo o confusion subita, contacta los servicios de emergencia locales.",
    "Si tienes debilidad en un lado del cuerpo o habla dificultosa, busca ayuda urgente.",
    "Ante un sangrado abundante o una reaccion alergica grave, acude a urgencias.",
    "Esta herramienta no diagnostica ni receta; orienta y organiza informacion para la consulta.",
    "No sustituye la evaluacion de un profesional de la salud.",
    "No introduzcas datos reales de salud; utiliza informacion de demostracion.",
]
GUIDANCE = [
    "Anota la fecha y la intensidad para observar la evolucion con el tiempo.",
    "Describe el sintoma con tus palabras y sin interpretar su causa.",
    "Lleva un resumen breve a la consulta para aprovechar mejor el tiempo con el profesional.",
    "Mantén horarios regulares de descanso y anota como te sientes al despertar.",
    "Bebe agua de forma habitual durante el dia y registra si notas cambios.",
    "Evita automedicartee y consulta cualquier duda sobre medicamentos con un profesional.",
    "Registra el contexto: actividad fisica, descanso y cambios de rutina.",
    "Revisa la tendencia de los ultimos siete dias antes de tu cita medica.",
    "Prepara dos o tres preguntas concretas para llevar a la consulta.",
    "Si los sintomas se intensifican o persisten, consulta a un profesional de salud.",
]
OPENERS = [
    "Hola, ¿en que puedo ayudarte hoy?",
    "Puedo ayudarte a organizar tus registros y preparar un resumen para la consulta.",
    "Vamos a revisar como te has sentido en los ultimos dias.",
    "Empecemos por registrar como te sientes ahora mismo.",
    "Recuerda que este espacio es de apoyo y no sustituye una evaluacion medica.",
]


def _checkin_block(rng: random.Random) -> str:
    symptom = rng.choice(SYMPTOMS)
    intensity = rng.randint(1, 8)
    duration = rng.choice(DURATIONS)
    assoc = rng.choice(ASSOCIATED)
    ctx = rng.choice(CONTEXTS)
    sleep = rng.randint(3, 9)
    mood = rng.randint(3, 9)
    return (
        f"Check-in: {symptom}. Intensidad {intensity} de 10. Duracion: {duration}. "
        f"Sintomas asociados: {assoc}. Calidad del sueno: {sleep} de 10. Animo: {mood} de 10. "
        f"Contexto: {ctx}. Notas: registro de demostracion, sin datos reales de salud."
    )


def _summary_block(rng: random.Random) -> str:
    s1, s2 = rng.sample(SYMPTOMS, 2)
    days = rng.choice([3, 5, 7, 10, 14])
    avg = rng.randint(2, 7)
    q = rng.sample(QUESTIONS, 3)
    return (
        f"Resumen para consulta, periodo de {days} dias: se registraron {rng.randint(2, 8)} check-ins. "
        f"Malestares principales: {s1} y {s2}. Intensidad promedio: {avg} de 10. "
        f"Preguntas sugeridas para el profesional: {' '.join(q)} "
        "Este resumen es orientativo y no constituye diagnostico ni indicacion de tratamiento."
    )


def _qa_block(rng: random.Random) -> str:
    topic = rng.choice(TOPICS)
    guide = rng.choice(GUIDANCE)
    safety = rng.choice(SAFETY_MESSAGES)
    return (
        f"Pregunta: ¿Como puedo organizar {topic}?\n"
        f"Respuesta: {guide} {rng.choice(GUIDANCE)} {safety}\n"
    )


def generate_corpus(seed: int = 42, blocks: int = 6000) -> str:
    """Genera un corpus determinista y sintetico de ~500-700 KB."""
    rng = random.Random(seed)
    builders = [
        lambda: _checkin_block(rng),
        lambda: _checkin_block(rng),
        lambda: _summary_block(rng),
        lambda: _qa_block(rng),
        lambda: f"{rng.choice(OPENERS)} {rng.choice(GUIDANCE)} {rng.choice(SAFETY_MESSAGES)}",
        lambda: f"Recordatorio: {rng.choice(SAFETY_MESSAGES)} {rng.choice(GUIDANCE)}",
    ]
    parts = []
    for i in range(blocks):
        b = rng.choice(builders)()
        parts.append(b)
        if i % 4 == 3:
            parts.append("")
    return "\n".join(parts)


def load_extra_corpus(path: Path | str) -> str:
    """Permite sumar textos propios en .txt/.md (uno o varios archivos)."""
    p = Path(path)
    files = [p] if p.is_file() else sorted(p.rglob("*.txt")) + sorted(p.rglob("*.md"))
    return "\n\n".join(f.read_text(encoding="utf-8", errors="ignore") for f in files)
