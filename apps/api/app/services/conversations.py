"""Logica compartida del CRM conversacional del mini-LLM (solo datos demo)."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.models import ChatMessage, Conversation, User

STATUSES = ("nuevo", "en_seguimiento", "pendiente", "resuelto")
DEFAULT_TITLE = "Nueva conversación"


def make_title_from_prompt(prompt: str) -> str:
    clean = " ".join(prompt.strip().split())
    if not clean:
        return DEFAULT_TITLE
    return clean if len(clean) <= 60 else clean[:57].rstrip() + "..."


def get_accessible_conversation(
    db: Session,
    conversation_id: uuid.UUID,
    current_user: User,
    *,
    allow_admin: bool = True,
) -> Conversation:
    """Devuelve la conversación si pertenece al usuario (o es admin); si no, 404/403."""
    conv = db.execute(
        select(Conversation)
        .options(selectinload(Conversation.messages), selectinload(Conversation.user))
        .where(Conversation.id == conversation_id)
    ).scalar_one_or_none()

    if conv is None:
        raise HTTPException(status_code=404, detail="Conversación no encontrada")

    is_owner = conv.user_id == current_user.id
    if not is_owner and not (allow_admin and current_user.role == "admin"):
        raise HTTPException(status_code=403, detail="No tienes acceso a esta conversación")

    return conv


def serialize_message(msg: ChatMessage) -> dict:
    return {
        "id": str(msg.id),
        "role": msg.role,
        "content": msg.content,
        "blocked": bool(msg.blocked),
        "source": msg.source,
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
    }


def serialize_conversation(conv: Conversation, with_messages: bool = False) -> dict:
    msgs = sorted(conv.messages, key=lambda m: m.created_at or datetime.min.replace(tzinfo=timezone.utc))
    last_msg = msgs[-1] if msgs else None
    preview = None
    if last_msg is not None:
        flat = " ".join(last_msg.content.split())
        preview = flat if len(flat) <= 120 else flat[:117] + "..."

    data = {
        "id": str(conv.id),
        "user_id": str(conv.user_id),
        "user_email": conv.user.email if conv.user else None,
        "user_name": conv.user.full_name if conv.user else None,
        "title": conv.title,
        "status": conv.status if conv.status in STATUSES else "nuevo",
        "tag": conv.tag,
        "notes": conv.notes or "",
        "created_at": conv.created_at.isoformat() if conv.created_at else None,
        "updated_at": conv.updated_at.isoformat() if conv.updated_at else None,
        "messages_count": len(msgs),
        "blocked_count": sum(1 for m in msgs if m.blocked),
        "last_message": preview,
        "last_message_at": last_msg.created_at.isoformat() if (last_msg and last_msg.created_at) else None,
    }
    if with_messages:
        data["messages"] = [serialize_message(m) for m in msgs]
    return data


def add_turn(
    db: Session,
    conv: Conversation,
    prompt: str,
    reply: str,
    *,
    blocked: bool,
    source: str,
) -> None:
    """Guarda el par pregunta/respuesta y actualiza metadatos de seguimiento."""
    now = datetime.now(timezone.utc)
    db.add(ChatMessage(conversation_id=conv.id, role="user", content=prompt, blocked=False, source="usuario", created_at=now))
    db.add(
        ChatMessage(
            conversation_id=conv.id,
            role="assistant",
            content=reply,
            blocked=blocked,
            source=source,
            created_at=now,
        )
    )

    if not conv.title or conv.title == DEFAULT_TITLE:
        conv.title = make_title_from_prompt(prompt)
    # Si estaba pendiente o resuelta y vuelve a escribirse, pasa a seguimiento activo.
    if conv.status in ("pendiente", "resuelto"):
        conv.status = "en_seguimiento"
    conv.updated_at = now


def get_or_create_for_turn(
    db: Session,
    conversation_id: Optional[uuid.UUID],
    current_user: User,
    prompt: str,
) -> Conversation:
    if conversation_id is not None:
        # Escribir mensajes al mini-LLM solo en conversaciones propias.
        conv = get_accessible_conversation(db, conversation_id, current_user, allow_admin=False)
        return conv

    conv = Conversation(
        user_id=current_user.id,
        title=make_title_from_prompt(prompt),
        status="nuevo",
        tag=None,
        notes="",
    )
    db.add(conv)
    db.flush()
    return conv
