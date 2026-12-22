from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime, date
from uuid import UUID


class RegisterRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str


class UserOut(BaseModel):
    id: UUID
    email: str = Field(min_length=5, max_length=254)
    full_name: str
    role: str

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class CheckinCreate(BaseModel):
    main_symptom: str = Field(min_length=2, max_length=200)
    intensity: int = Field(ge=0, le=10)
    duration_text: Optional[str] = None
    associated_symptoms: Optional[str] = None
    sleep_quality: Optional[int] = Field(default=None, ge=0, le=10)
    mood: Optional[int] = Field(default=None, ge=0, le=10)
    medication: Optional[str] = None
    notes: Optional[str] = None


class CheckinOut(BaseModel):
    id: UUID
    checkin_date: datetime
    main_symptom: str
    intensity: int
    duration_text: Optional[str]
    associated_symptoms: Optional[str]
    sleep_quality: Optional[int]
    mood: Optional[int]
    medication: Optional[str]
    notes: Optional[str]
    red_flags: List[str]

    class Config:
        from_attributes = True


class CheckinResponse(BaseModel):
    checkin: CheckinOut
    alert: Optional[dict] = None
    notice: str


class TrendSummary(BaseModel):
    period_days: int
    count: int
    avg_intensity: Optional[float]
    max_intensity: Optional[int]
    min_intensity: Optional[int]
    common_symptoms: List[str]
    latest_checkin: Optional[datetime]


class ConsultSummaryOut(BaseModel):
    id: UUID
    period_days: int
    summary_text: str
    created_at: datetime

    class Config:
        from_attributes = True


class DocumentOut(BaseModel):
    id: UUID
    filename: str
    doc_type: Optional[str]
    document_date: Optional[date]
    status: str
    extracted_text: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True
