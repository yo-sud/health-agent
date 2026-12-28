"""CRM conversacional del mini-LLM: conversaciones, estados y notas de gestion."""
from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.db import get_db
from app.core.security import get_current_user
from app.models.models import Conversation, User
from app.services.conversations import (
    DEFAULT_TITLE,
    STATUSES,
    get_accessible_conversation,
    serialize_conversation,
)

router = APIRouter(prefix="/api/crm", tags=["crm"])

STATUS_PATTERN = "^(" + "|".join(STATUSES) + ")$"


class ConversationCreate(BaseModel):
    title: str = Field(default=DEFAULT_TITLE, min_length=1, max_length=120)
    status: str = Field(default="nuevo", pattern=STATUS_PATTERN)
    tag: Optional[str] = Field(default=None, max_length=40)
    notes: str = Field(default="", max_length=1000)


class ConversationUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=120)
    status: Optional[str] = Field(default=None, pattern=STATUS_PATTERN)
    tag: Optional[str] = Field(default=None, max_length=40)
    notes: Optional[str] = Field(default=None, max_length=1000)


def _clean_tag(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    clean = " ".join(value.strip().split())
    return clean or None


@router.get("/conversations")
def list_conversations(
    status_filter: Optional[str] = Query(default=None, alias="status", pattern=STATUS_PATTERN),
    scope: str = Query(default="mine", pattern="^(mine|all)$"),
    limit: int = Query(default=200, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    stmt = (
        select(Conversation)
        .options(selectinload(Conversation.messages), selectinload(Conversation.user))
        .order_by(Conversation.updated_at.desc().nullslast(), Conversation.created_at.desc())
        .limit(limit)
    )
    # Un usuario normal siempre ve solo sus conversaciones; admin puede ver todas.
    if not (current_user.role == "admin" and scope == "all"):
        stmt = stmt.where(Conversation.user_id == current_user.id)
    if status_filter:
        stmt = stmt.where(Conversation.status == status_filter)

    rows = db.execute(stmt).scalars().all()
    return [serialize_conversation(c) for c in rows]


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conv = Conversation(
        user_id=current_user.id,
        title=payload.title.strip() or DEFAULT_TITLE,
        status=payload.status,
        tag=_clean_tag(payload.tag),
        notes=payload.notes.strip(),
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    conv = get_accessible_conversation(db, conv.id, current_user, allow_admin=False)
    return serialize_conversation(conv, with_messages=True)


@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conv = get_accessible_conversation(db, conversation_id, current_user, allow_admin=True)
    return serialize_conversation(conv, with_messages=True)


@router.patch("/conversations/{conversation_id}")
def update_conversation(
    conversation_id: uuid.UUID,
    payload: ConversationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conv = get_accessible_conversation(db, conversation_id, current_user, allow_admin=True)
    changes = payload.model_dump(exclude_unset=True)

    if "title" in changes and changes["title"] is not None:
        conv.title = changes["title"].strip() or DEFAULT_TITLE
    if "status" in changes and changes["status"] is not None:
        conv.status = changes["status"]
    if "tag" in changes:
        conv.tag = _clean_tag(changes["tag"])
    if "notes" in changes and changes["notes"] is not None:
        conv.notes = changes["notes"]

    conv.updated_at = func.now()
    db.commit()
    conv = get_accessible_conversation(db, conv.id, current_user, allow_admin=True)
    return serialize_conversation(conv, with_messages=True)


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    conv = get_accessible_conversation(db, conversation_id, current_user, allow_admin=True)
    db.delete(conv)
    db.commit()
    return {"ok": True, "deleted_id": str(conversation_id)}
