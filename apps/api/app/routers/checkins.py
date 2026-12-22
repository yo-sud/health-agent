from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from app.core.db import get_db
from app.core.security import get_current_user
from app.models.models import User, Checkin
from app.models.schemas import CheckinCreate, CheckinOut, CheckinResponse, TrendSummary
from app.agents.checkin_agent import create_checkin, get_trend

router = APIRouter(prefix="/api/checkins", tags=["checkins"])


@router.post("", response_model=CheckinResponse)
def create(payload: CheckinCreate, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    checkin, alert, notice = create_checkin(db, current_user.id, payload)
    return CheckinResponse(checkin=checkin, alert=alert, notice=notice)


@router.get("", response_model=list[CheckinOut])
def list_checkins(limit: int = Query(20, ge=1, le=100), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    rows = db.execute(
        select(Checkin).where(Checkin.user_id == current_user.id).order_by(Checkin.checkin_date.desc()).limit(limit)
    ).scalars().all()
    return rows


@router.get("/trend", response_model=TrendSummary)
def trend(days: int = Query(7, ge=1, le=90), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    return get_trend(db, current_user.id, days)
