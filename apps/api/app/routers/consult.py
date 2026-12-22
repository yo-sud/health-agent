from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from app.core.db import get_db
from app.core.security import get_current_user
from app.models.models import User, ConsultSummary
from app.models.schemas import ConsultSummaryOut
from app.agents.consult_prep_agent import build_consult_summary

router = APIRouter(prefix="/api/consult", tags=["consult"])


@router.post("/summary", response_model=ConsultSummaryOut)
def create_summary(days: int = Query(7, ge=1, le=30), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return build_consult_summary(db, current_user.id, days)


@router.get("/summaries", response_model=list[ConsultSummaryOut])
def list_summaries(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.execute(
        select(ConsultSummary).where(ConsultSummary.user_id == current_user.id).order_by(ConsultSummary.created_at.desc()).limit(20)
    ).scalars().all()
    return rows
