from fastapi import APIRouter, Depends
from pydantic import BaseModel
from app.core.security import get_current_user
from app.models.models import User
from app.agents.orchestrator import route_intent

router = APIRouter(prefix="/api/agent", tags=["agent"])


class IntentRequest(BaseModel):
    message: str


@router.post("/route")
def route(payload: IntentRequest, current_user: User = Depends(get_current_user)):
    result = route_intent(payload.message)
    return {
        "user_id": str(current_user.id),
        **result,
    }
