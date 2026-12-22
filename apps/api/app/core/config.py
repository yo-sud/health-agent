from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440
    cors_origins: str = "http://localhost:3000"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip().rstrip('/') for o in self.cors_origins.split(',') if o.strip()]

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
