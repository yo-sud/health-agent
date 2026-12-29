from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440
    cors_origins: str = "http://localhost:3000"

    # Auth0 (opcional: si DOMAIN y AUDIENCE están vacíos, solo se aceptan JWT internos)
    auth0_domain: str = ""
    auth0_audience: str = ""
    auth0_roles_claim: str = "https://health-agent/roles"
    auth0_issuer: str = ""

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip().rstrip('/') for o in self.cors_origins.split(',') if o.strip()]

    @property
    def auth0_enabled(self) -> bool:
        return bool(self.auth0_domain.strip() and self.auth0_audience.strip())

    @property
    def auth0_base_url(self) -> str:
        """URL base del tenant Auth0 sin barra final, con esquema https:// por defecto."""
        raw = self.auth0_domain.strip().rstrip('/')
        if not raw:
            return ""
        if not raw.startswith(("http://", "https://")):
            raw = "https://" + raw
        return raw

    @property
    def auth0_issuer_url(self) -> str:
        """Issuer OIDC de Auth0 (termina en '/')."""
        if self.auth0_issuer.strip():
            return self.auth0_issuer.strip().rstrip('/') + '/'
        base = self.auth0_base_url
        return (base + '/') if base else ""

    @property
    def auth0_jwks_url(self) -> str:
        return f"{self.auth0_base_url}/.well-known/jwks.json" if self.auth0_base_url else ""

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
