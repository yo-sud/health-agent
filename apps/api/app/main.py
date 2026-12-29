from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, inspect, select, text
from app.core.config import settings
from app.core.db import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models.models import ChatMessage, Conversation, User
from app.routers import auth, checkins, consult, agent, documents, reminders, llm, crm

app = FastAPI(title="Health Agent API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    # Permite el dominio de produccion y previews de Vercel de este proyecto.
    allow_origin_regex=r"https://health-agent(?:-[a-z0-9-]+)?\.vercel\.app",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


def ensure_crm_tables() -> None:
    """Crea las tablas del CRM si faltan, sin tocar el resto del esquema de Neon."""
    try:
        Base.metadata.create_all(
            bind=engine,
            tables=[Conversation.__table__, ChatMessage.__table__],
            checkfirst=True,
        )
    except Exception as exc:  # pragma: no cover
        print(f"ADVERTENCIA: no se pudieron verificar/crear las tablas del CRM: {exc}")


def ensure_auth_columns() -> None:
    """Asegura la columna auth0_sub en users de forma idempotente (Postgres/Neon y SQLite), sin borrar datos."""
    try:
        inspector = inspect(engine)
        if "users" not in inspector.get_table_names():
            User.__table__.create(bind=engine, checkfirst=True)
            return
        cols = {c["name"] for c in inspect(engine).get_columns("users")}
        if "auth0_sub" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE users ADD COLUMN auth0_sub VARCHAR(255)"))
        with engine.begin() as conn:
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_auth0_sub ON users (auth0_sub)"))
    except Exception as exc:  # pragma: no cover
        print(f"ADVERTENCIA: no se pudo verificar la columna auth0_sub en users: {exc}")


def seed_demo_crm(db, demo_user: User) -> None:
    """Siembra conversaciones de ejemplo (datos sintéticos) solo si el usuario demo no tiene ninguna."""
    count = db.execute(
        select(func.count(Conversation.id)).where(Conversation.user_id == demo_user.id)
    ).scalar_one()
    if count > 0:
        return

    now = datetime.now(timezone.utc)
    examples = [
        {
            "title": "Demo CRM: organizar preguntas para consulta",
            "status": "nuevo",
            "tag": "consulta",
            "notes": "Contacto de demostración. Enviar recordatorio de cómo preparar el resumen.",
            "q": "¿Cómo preparo un resumen para mi cita médica?",
            "a": "Puedes reunir tus check-ins recientes y anotar tus preguntas principales para comentarlas en la consulta.",
        },
        {
            "title": "Demo CRM: seguimiento de check-ins",
            "status": "en_seguimiento",
            "tag": "seguimiento",
            "notes": "Revisar esta semana que complete sus registros de demostración.",
            "q": "¿Qué debo anotar en un check-in?",
            "a": "Anota cómo te sientes, la intensidad de 0 a 10, horas de sueño y notas breves para llevar un registro ordenado.",
        },
        {
            "title": "Demo CRM: duda sobre privacidad resuelta",
            "status": "resuelto",
            "tag": "privacidad",
            "notes": "Caso cerrado en demo: se explicó que solo se usan datos sintéticos.",
            "q": "¿Este chat reemplaza a un médico?",
            "a": "No, este asistente solo organiza información de apoyo y no ofrece diagnósticos ni recetas médicas.",
        },
    ]
    for item in examples:
        conv = Conversation(
            user_id=demo_user.id,
            title=item["title"],
            status=item["status"],
            tag=item["tag"],
            notes=item["notes"],
            created_at=now,
            updated_at=now,
        )
        db.add(conv)
        db.flush()
        db.add(ChatMessage(conversation_id=conv.id, role="user", content=item["q"], source="usuario", created_at=now))
        db.add(ChatMessage(conversation_id=conv.id, role="assistant", content=item["a"], source="mini-llm", created_at=now))
    db.commit()


@app.on_event("startup")
def seed_demo_users():
    # Crea usuarios demo si faltan (entorno de prueba) y prepara el CRM.
    ensure_auth_columns()
    ensure_crm_tables()

    db = SessionLocal()
    try:
        demos = [
            ("demo@healthagent.com", "Usuario Demo", "Demo1234!", "usuario"),
            ("admin@healthagent.com", "Admin Demo", "Demo1234!", "admin"),
        ]
        for email, name, pwd, role in demos:
            exists = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
            if not exists:
                user = User(email=email, full_name=name, password_hash=hash_password(pwd), role=role)
                db.add(user)
                db.flush()
            else:
                user = exists
            if email == "demo@healthagent.com":
                seed_demo_crm(db, user)
        db.commit()
    finally:
        db.close()


@app.get("/health")
def health():
    return {"status": "ok", "service": "health-agent-api"}


app.include_router(auth.router)
app.include_router(checkins.router)
app.include_router(consult.router)
app.include_router(agent.router)
app.include_router(documents.router)
app.include_router(reminders.router)
app.include_router(llm.router)
app.include_router(crm.router)
