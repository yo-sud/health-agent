import hashlib
import json
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.db import get_db
from app.models.models import User

# pbkdf2_sha256 evita problemas de compatibilidad passlib/bcrypt en deploys
pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")
bearer = HTTPBearer()

# Marcador de password para cuentas creadas vía Auth0: nunca es un hash válido,
# por lo que no pueden iniciar sesión con contraseña local salvo que la establezcan aparte.
AUTH0_PASSWORD_PLACEHOLDER = "!auth0"

_JWKS_TTL_SECONDS = 300
_USERINFO_TTL_SECONDS = 60
_jwks_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_userinfo_cache: dict[str, tuple[float, dict[str, Any]]] = {}


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    if not password_hash or password_hash.startswith("!"):
        return False
    try:
        return pwd_context.verify(password, password_hash)
    except ValueError:
        return False


def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.jwt_expire_minutes)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def _fetch_json(url: str, headers: dict[str, str] | None = None, timeout: float = 5.0) -> dict[str, Any]:
    req = urllib.request.Request(url, headers=headers or {}, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw)
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="No se pudo contactar con el proveedor de autenticación (Auth0)",
        )


def _get_jwks(force_refresh: bool = False) -> dict[str, Any]:
    url = settings.auth0_jwks_url
    if not url:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Auth0 no está configurado en el servidor")
    now = time.time()
    cached = _jwks_cache.get(url)
    if not force_refresh and cached and (now - cached[0]) < _JWKS_TTL_SECONDS:
        return cached[1]
    data = _fetch_json(url)
    if not isinstance(data.get("keys"), list):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="JWKS de Auth0 inválido")
    _jwks_cache[url] = (now, data)
    return data


def _find_key_in_jwks(jwks: dict[str, Any], kid: str | None) -> dict[str, Any] | None:
    keys = [k for k in jwks.get("keys", []) if isinstance(k, dict)]
    if kid:
        for k in keys:
            if k.get("kid") == kid:
                return k
        return None
    rsa_keys = [k for k in keys if k.get("kty") == "RSA"]
    if len(rsa_keys) == 1:
        return rsa_keys[0]
    return keys[0] if len(keys) == 1 else None


def decode_auth0_token(token: str) -> dict[str, Any]:
    try:
        header = jwt.get_unverified_header(token)
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")

    kid = header.get("kid")
    key = _find_key_in_jwks(_get_jwks(), kid)
    if key is None:
        # Rotación de claves en Auth0: forzar recarga del JWKS una vez.
        key = _find_key_in_jwks(_get_jwks(force_refresh=True), kid)
    if key is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Clave de firma de Auth0 desconocida")

    try:
        return jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            audience=settings.auth0_audience,
            issuer=settings.auth0_issuer_url,
            options={"verify_aud": True, "verify_iss": True, "verify_exp": True},
        )
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token de Auth0 inválido o expirado")


def fetch_auth0_userinfo(token: str) -> dict[str, Any]:
    cache_key = hashlib.sha256(token.encode("utf-8")).hexdigest()
    now = time.time()
    cached = _userinfo_cache.get(cache_key)
    if cached and (now - cached[0]) < _USERINFO_TTL_SECONDS:
        return cached[1]
    url = f"{settings.auth0_base_url}/userinfo"
    data = _fetch_json(url, headers={"Authorization": f"Bearer {token}"})
    _userinfo_cache[cache_key] = (now, data)
    return data


def _extract_roles(payload: dict[str, Any]) -> list[str]:
    raw = payload.get(settings.auth0_roles_claim)
    if raw is None:
        raw = payload.get("roles")
    if isinstance(raw, str):
        return [raw.strip().lower()]
    if isinstance(raw, list):
        return [str(r).strip().lower() for r in raw if r is not None]
    return []


def _resolve_auth0_user(token: str, db: Session) -> User:
    payload = decode_auth0_token(token)
    sub = str(payload.get("sub") or "").strip()
    if not sub or len(sub) > 255:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token de Auth0 sin subject válido")

    email = str(payload.get("email") or "").strip().lower()
    full_name = str(payload.get("name") or payload.get("nickname") or "").strip()
    email_verified = payload.get("email_verified")

    # Los access tokens de Auth0 no siempre incluyen email/name: se obtienen de /userinfo (OIDC estándar).
    if not email:
        info = fetch_auth0_userinfo(token)
        if str(info.get("sub") or "") != sub:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Subject inconsistente en Auth0 /userinfo")
        email = str(info.get("email") or "").strip().lower()
        if not full_name:
            full_name = str(info.get("name") or info.get("nickname") or "").strip()
        if email_verified is None:
            email_verified = info.get("email_verified")

    if not email or "@" not in email:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Auth0 no proporcionó email; incluye los scopes 'openid profile email'",
        )

    roles = _extract_roles(payload)
    clean_name = (full_name or email.split("@")[0] or "Usuario Auth0")[:120]

    # 1) Usuario ya vinculado por subject de Auth0
    user = db.execute(select(User).where(User.auth0_sub == sub)).scalar_one_or_none()
    if user:
        changed = False
        if full_name and user.full_name != clean_name:
            user.full_name = clean_name
            changed = True
        if user.email != email and not db.execute(select(User).where(User.email == email)).scalar_one_or_none():
            user.email = email
            changed = True
        if changed:
            db.commit()
        return user

    # 2) Usuario local existente con el mismo email: vincular una sola vez de forma segura
    existing = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing:
        if existing.auth0_sub and existing.auth0_sub != sub:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Este email ya está vinculado a otra identidad de Auth0")
        if email_verified is False:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Verifica tu email en Auth0 antes de vincular una cuenta existente")
        existing.auth0_sub = sub
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            linked = db.execute(select(User).where(User.auth0_sub == sub)).scalar_one_or_none()
            if linked:
                return linked
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="No se pudo vincular la cuenta de Auth0")
        db.refresh(existing)
        return existing

    # 3) Alta automática del usuario Auth0 en la tabla users de Health Agent
    new_user = User(
        email=email,
        full_name=clean_name,
        password_hash=AUTH0_PASSWORD_PLACEHOLDER,
        role="admin" if "admin" in roles else "usuario",
        auth0_sub=sub,
    )
    db.add(new_user)
    try:
        db.commit()
        db.refresh(new_user)
        return new_user
    except IntegrityError:
        # Dos peticiones concurrentes en el primer login pueden crear el usuario a la vez.
        db.rollback()
        again = db.execute(select(User).where(User.auth0_sub == sub)).scalar_one_or_none()
        if not again:
            again = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
        if again:
            if not again.auth0_sub:
                again.auth0_sub = sub
                db.commit()
            return again
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="No se pudo registrar el usuario de Auth0")


def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    token = creds.credentials
    try:
        header = jwt.get_unverified_header(token)
        alg = header.get("alg")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")

    if alg == "RS256":
        if not settings.auth0_enabled:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Auth0 no está configurado en el servidor")
        return _resolve_auth0_user(token, db)

    if alg != settings.jwt_algorithm:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Algoritmo de firma no permitido")

    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
    try:
        uid = uuid.UUID(str(user_id))
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token inválido")
    user = db.query(User).filter(User.id == uid).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Usuario no encontrado")
    return user
