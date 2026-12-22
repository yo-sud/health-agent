from sqlalchemy.orm import Session
from sqlalchemy import select
from datetime import datetime, timedelta, timezone
from app.models.models import Checkin, ConsultSummary
from app.agents.safety import DISCLAIMER


def build_consult_summary(db: Session, user_id, days: int = 7) -> ConsultSummary:
    since = datetime.now(timezone.utc) - timedelta(days=days)
    rows = db.execute(
        select(Checkin).where(Checkin.user_id == user_id, Checkin.checkin_date >= since).order_by(Checkin.checkin_date.asc())
    ).scalars().all()

    if not rows:
        text = (
            f"Resumen para consulta (últimos {days} días)\n"
            "1. Motivo de consulta: no informado\n"
            "2. Evolución: no hay check-ins registrados en el periodo.\n"
            "3. Síntomas: no informado\n"
            "4. Medicación/antecedentes reportados: no informado\n"
            "5. Cambios relevantes: no informado\n"
            "6. Preguntas para el profesional:\n- ¿Qué evaluación recomienda según estos síntomas?\n- ¿Qué señales debo vigilar?\n\n"
            f"Aviso: {DISCLAIMER}"
        )
    else:
        intensities = [r.intensity for r in rows]
        symptoms = ", ".join(sorted({r.main_symptom for r in rows}))
        meds = ", ".join(sorted({(r.medication or '').strip() for r in rows if (r.medication or '').strip()})) or "no informado"
        first = rows[0]
        last = rows[-1]
        red_flags = sorted({f for r in rows for f in (r.red_flags or [])})
        timeline = []
        for r in rows[-10:]:
            d = r.checkin_date.strftime('%Y-%m-%d %H:%M')
            timeline.append(f"- {d}: {r.main_symptom} (intensidad {r.intensity}/10)" + (f", duración: {r.duration_text}" if r.duration_text else ""))
        questions = [
            "¿Qué podría estar causando estos síntomas y qué evaluación sugiere?",
            "¿Hay señales de alarma a las que deba estar atento?",
            "¿Qué cambios de hábitos o seguimiento recomienda?",
        ]
        if red_flags:
            questions.insert(0, "Se registraron señales de alarma en el periodo; ¿requiere evaluación prioritaria?")

        text = (
            f"Resumen para consulta (últimos {days} días)\n"
            f"1. Motivo de consulta: {last.main_symptom} (último registro)\n"
            f"2. Inicio y evolución (línea de tiempo):\n" + "\n".join(timeline) + "\n"
            f"3. Síntomas reportados: {symptoms}. Intensidad promedio: {sum(intensities)/len(intensities):.1f}/10 (máx {max(intensities)}/10, mín {min(intensities)}/10).\n"
            f"4. Medicación reportada: {meds}. Antecedentes relevantes: no informado (completar en consulta).\n"
            f"5. Cambios relevantes: primer registro {first.checkin_date.strftime('%Y-%m-%d')} intensidad {first.intensity}/10; último {last.checkin_date.strftime('%Y-%m-%d')} intensidad {last.intensity}/10.\n"
            + (f"   Señales de alerta registradas: {', '.join(red_flags)}.\n" if red_flags else "")
            + "6. Preguntas para el profesional:\n- " + "\n- ".join(questions) + "\n\n"
            f"Aviso: {DISCLAIMER}"
        )

    summary = ConsultSummary(user_id=user_id, period_days=days, summary_text=text)
    db.add(summary)
    db.commit()
    db.refresh(summary)
    return summary
