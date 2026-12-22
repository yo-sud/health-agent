from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from datetime import datetime
from app.core.security import get_current_user
from app.models.models import User

router = APIRouter(prefix="/api/reminders", tags=["reminders"])


class ReminderRequest(BaseModel):
    kind: str = Field(pattern="^(cita|medicacion|checkin)$")
    scheduled_at: datetime
    timezone: str = "America/Bogota"
    channel: str = Field(pattern="^(calendar|email)$")


@router.post("")
def create_reminder(payload: ReminderRequest, current_user: User = Depends(get_current_user)):
    # MVP scaffold: no external Google/Gmail integration yet.
    # This demonstrates the agent contract and safe label policy.
    return {
        "status": "scaffolded",
        "message": "Recordatorio validado. Integración Google Calendar/Gmail pendiente de configurar credenciales.",
        "safe_label": "Recordatorio de salud",
        "kind": payload.kind,
        "scheduled_at": payload.scheduled_at,
        "timezone": payload.timezone,
        "channel": payload.channel,
        "note": "Por privacidad, no se incluyen detalles clínicos en el título/mensaje externo.",
    }
