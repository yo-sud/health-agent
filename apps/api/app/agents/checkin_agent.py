from sqlalchemy.orm import Session
from sqlalchemy import select
from datetime import datetime, timedelta, timezone
from collections import Counter
from app.models.models import Checkin
from app.models.schemas import CheckinCreate
from app.agents.safety import evaluate_checkin


def create_checkin(db: Session, user_id, payload: CheckinCreate) -> tuple[Checkin, dict | None, str]:
    safety = evaluate_checkin(payload.main_symptom, payload.notes, payload.intensity)
    checkin = Checkin(
        user_id=user_id,
        main_symptom=payload.main_symptom.strip(),
        intensity=payload.intensity,
        duration_text=payload.duration_text,
        associated_symptoms=payload.associated_symptoms,
        sleep_quality=payload.sleep_quality,
        mood=payload.mood,
        medication=payload.medication,
        notes=payload.notes,
        red_flags=safety.red_flags,
    )
    db.add(checkin)
    db.commit()
    db.refresh(checkin)

    alert = None
    if safety.is_urgent:
        alert = {
            "type": "urgent",
            "message": safety.message,
            "red_flags": safety.red_flags,
        }
    notice = "Registro guardado. " + safety.disclaimer
    if safety.is_urgent:
        notice = safety.message + " " + safety.disclaimer
    return checkin, alert, notice


def get_trend(db: Session, user_id, days: int = 7) -> dict:
    since = datetime.now(timezone.utc) - timedelta(days=days)
    rows = db.execute(
        select(Checkin).where(Checkin.user_id == user_id, Checkin.checkin_date >= since).order_by(Checkin.checkin_date.desc())
    ).scalars().all()
    intensities = [r.intensity for r in rows]
    symptoms = [r.main_symptom.strip().lower() for r in rows if r.main_symptom]
    common = [s for s, _ in Counter(symptoms).most_common(3)]
    return {
        "period_days": days,
        "count": len(rows),
        "avg_intensity": round(sum(intensities) / len(intensities), 2) if intensities else None,
        "max_intensity": max(intensities) if intensities else None,
        "min_intensity": min(intensities) if intensities else None,
        "common_symptoms": common,
        "latest_checkin": rows[0].checkin_date if rows else None,
    }
