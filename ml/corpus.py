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
    "sueno fragmentado", "poco apetito", "sed mas frecuente", "irritabilidad leve",
    "concentracion reducida", "sensacion de pesadez", "sin otros sintomas", "sudoracion leve",
]
CONTEXTS = [
    "tras una semana exigente", "despues de cambiar la rutina", "sin causa aparente",
    "coincidiendo con viajes", "despues de dormir poco", "en dias de mucho trabajo",
    "al retomar la actividad fisica", "de forma gradual",
]

# Pares pregunta-respuesta del dominio (formato consistente con la inferencia)
QA_PAIRS = [
    ("Como puedo organizar mis sintomas antes de la consulta?",
     "Anota la fecha, el sintoma principal, la intensidad de 0 a 10, cuanto duro y que lo empeoro o alivio. "
     "Lleva un resumen breve para aprovechar mejor el tiempo con el profesional. Esta herramienta no diagnostica ni receta."),
    ("Que debo anotar en un check-in?",
     "Registra el sintoma principal, la intensidad, la duracion, los sintomas asociados, como dormiste, tu animo y notas de contexto. "
     "Usa datos de demostracion y no incluyas informacion clinica real."),
    ("Como preparo un resumen para mi cita medica?",
     "Revisa tus check-ins de los ultimos dias, identifica los sintomas mas frecuentes y su intensidad promedio. "
     "Genera el resumen en la seccion Resumen consulta y llevalo a tu cita. Es orientativo y no reemplaza la evaluacion medica."),
    ("Como puedo registrar mis sintomas en la pagina?",
     "Ve a la seccion Check-in desde el menu Inicio. Completa el sintoma principal, la intensidad y las notas, luego pulsa Guardar check-in. "
     "Despues puedes ver la tendencia en Inicio o generar un resumen en Resumen consulta."),
    ("Donde veo mi historial?",
     "En Inicio puedes ver la tendencia de los ultimos 7 dias y tus ultimos check-ins. En Resumen consulta puedes generar y revisar resumenes guardados."),
    ("Para que sirve esta herramienta?",
     "Sirve para registrar malestares de forma estructurada, ver tendencias y preparar un resumen para la consulta medica. "
     "No diagnostica, no receta y no reemplaza a un profesional de salud."),
    ("Que hago si tengo una senal de alarma?",
     "Si tienes dolor en el pecho, dificultad para respirar, desmayo, confusion subita, sangrado abundante u otra senal grave, "
     "busca atencion medica inmediata o contacta a los servicios de emergencia locales."),
    ("Como genero un resumen para la consulta?",
     "Entra a Resumen consulta, elige el periodo en dias y pulsa Generar resumen. El agente reunira tus check-ins recientes en un texto orientativo."),
    ("Puedo subir documentos?",
     "Si. En la seccion Check-in puedes adjuntar un PDF (cita medica o resultado) para guardar antecedentes de demostracion. El texto se extrae como referencia."),
    ("Que datos debo evitar poner?",
     "No ingreses datos reales de salud. Usa solo informacion de demostracion. Evita datos sensibles y no incluyas detalles clinicos personales reales."),
    ("Como funciona el check-in?",
     "El check-in guarda tu malestar con intensidad, duracion, sueno, animo y notas. Sirve para dar seguimiento y detectar tendencias, no para diagnosticar."),
    ("Que preguntas puedo llevar a la consulta?",
     "Puedes preguntar cuando comenzo el malestar, que lo empeora o mejora, con que frecuencia aparece y como ha cambiado la intensidad. "
     "Llevar tus registros ayuda a dar contexto al profesional."),
    ("Que tipo de preguntas puedo hacerte?",
     "Puedes preguntarme como registrar un check-in, que datos anotar, como ver tu historial, como generar un resumen para la consulta y que hacer ante senales de alarma. "
     "No puedo dar diagnosticos ni indicar medicamentos."),
    ("Que sintomas pueden ser preocupantes?",
     "Algunas senales de alarma son dolor en el pecho, dificultad para respirar, desmayo, confusion subita, sangrado abundante, debilidad en un lado del cuerpo o reaccion alergica grave. "
     "Ante cualquiera de estas, busca atencion medica inmediata. Esta herramienta no diagnostica; solo ayuda a organizar tu informacion."),
    ("Que sintomas pueden ser mas preocupantes?",
     "Algunas senales de alarma son dolor en el pecho, dificultad para respirar, desmayo, confusion subita, sangrado abundante, debilidad en un lado del cuerpo o reaccion alergica grave. "
     "Ante cualquiera de estas, busca atencion medica inmediata. Esta herramienta no diagnostica; solo ayuda a organizar tu informacion."),
    ("Cual fue la primera pregunta que hice?",
     "No puedo recordar mensajes anteriores porque cada pregunta se responde por separado. "
     "Puedes revisar tus check-ins y resumenes guardados en las secciones Inicio y Resumen consulta."),
]

SAFETY_MESSAGES = [
    "Esta herramienta no diagnostica ni receta; orienta y organiza informacion para la consulta.",
    "No sustituye la evaluacion de un profesional de la salud.",
    "Si los sintomas se intensifican o persisten, consulta a un profesional de salud.",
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
        f"Registro de check-in: sintoma principal {symptom}. Intensidad {intensity} de 10. Duracion: {duration}. "
        f"Sintomas asociados: {assoc}. Calidad del sueno: {sleep} de 10. Animo: {mood} de 10. "
        f"Contexto: {ctx}. Nota: registro de demostracion, sin datos reales de salud."
    )


def _summary_block(rng: random.Random) -> str:
    s1, s2 = rng.sample(SYMPTOMS, 2)
    days = rng.choice([3, 5, 7, 10, 14])
    avg = rng.randint(2, 7)
    count = rng.randint(2, 8)
    return (
        f"Resumen para consulta (periodo de {days} dias): se registraron {count} check-ins. "
        f"Malestares principales: {s1} y {s2}. Intensidad promedio: {avg} de 10. "
        "Sugerencia: comenta al profesional la evolucion, los desencadenantes y las preguntas importantes. "
        "Este resumen es orientativo y no constituye diagnostico ni indicacion de tratamiento."
    )


def _qa_block(rng: random.Random) -> str:
    q, a = rng.choice(QA_PAIRS)
    # pequena variacion para no repetir identico siempre
    extra = rng.choice(SAFETY_MESSAGES)
    return f"Pregunta: {q}\nRespuesta: {a} {extra}"


def generate_corpus(seed: int = 42, blocks: int = 8000) -> str:
    """Genera un corpus determinista y sintetico con formato Pregunta/Respuesta."""
    rng = random.Random(seed)
    parts: list[str] = []
    # Garantizar que cada par aparezca varias veces al inicio
    for q, a in QA_PAIRS:
        for _ in range(6):
            parts.append(f"Pregunta: {q}\nRespuesta: {a} {rng.choice(SAFETY_MESSAGES)}")
    builders = [
        lambda: _qa_block(rng),
        lambda: _qa_block(rng),
        lambda: _qa_block(rng),
        lambda: _checkin_block(rng),
        lambda: _summary_block(rng),
    ]
    while len(parts) < blocks:
        parts.append(rng.choice(builders)())
    rng.shuffle(parts)
    # separar bloques con linea en blanco
    return "\n\n".join(parts)


def load_extra_corpus(path: Path | str) -> str:
    """Permite sumar textos propios en .txt/.md (uno o varios archivos)."""
    p = Path(path)
    files = [p] if p.is_file() else sorted(p.rglob("*.txt")) + sorted(p.rglob("*.md"))
    return "\n\n".join(f.read_text(encoding="utf-8", errors="ignore") for f in files)
