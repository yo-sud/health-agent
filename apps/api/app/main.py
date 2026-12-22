from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from app.core.config import settings
from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models.models import User
from app.routers import auth, checkins, consult, agent, documents, reminders, llm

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


@app.on_event("startup")
def seed_demo_users():
    # Crea usuarios demo si faltan (entorno de prueba).
    db = SessionLocal()
    try:
        demos = [
            ("demo@healthagent.com", "Usuario Demo", "Demo1234!", "usuario"),
            ("admin@healthagent.com", "Admin Demo", "Demo1234!", "admin"),
        ]
        for email, name, pwd, role in demos:
            exists = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
            if not exists:
                db.add(User(email=email, full_name=name, password_hash=hash_password(pwd), role=role))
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
