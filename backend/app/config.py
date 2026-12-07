import os
import secrets
from pathlib import Path


def _list(v: str) -> list[str]:
    return [x.strip() for x in v.split(",") if x.strip()]


class Settings:
    def __init__(self):
        e = os.environ.get
        self.database_url = e("DATABASE_URL", "sqlite:///./data/frequencies.db")
        if self.database_url.startswith("postgres://"):
            self.database_url = self.database_url.replace("postgres://", "postgresql://", 1)
        if self.database_url.startswith("postgresql://"):
            self.database_url = self.database_url.replace("postgresql://", "postgresql+psycopg://", 1)
        self.jwt_secret = e("JWT_SECRET") or secrets.token_urlsafe(32)
        self.jwt_days = int(e("JWT_DAYS", "30"))
        self.public_url = e("PUBLIC_URL", "http://localhost:8000").rstrip("/")
        self.cors_origins = _list(e("CORS_ORIGINS", "*"))
        self.admin_emails = [x.lower() for x in _list(e("ADMIN_EMAILS", ""))]
        self.upload_dir = Path(e("UPLOAD_DIR", "./data/uploads"))
        self.max_upload_mb = int(e("MAX_UPLOAD_MB", "25"))
        self.user_quota_mb = int(e("USER_QUOTA_MB", "500"))
        self.google_client_id = e("GOOGLE_CLIENT_ID", "")
        self.smtp_host = e("SMTP_HOST", "")
        self.smtp_port = int(e("SMTP_PORT", "587"))
        self.smtp_user = e("SMTP_USER", "")
        self.smtp_password = e("SMTP_PASSWORD", "")
        self.smtp_from = e("SMTP_FROM", self.smtp_user)
        self.catalogue_provider = e("CATALOGUE_PROVIDER", "ytmusic")
        self.catalogue_language = e("CATALOGUE_LANGUAGE", "en")
        self.catalogue_location = e("CATALOGUE_LOCATION", "IN")
        self.rate_limit_per_min = int(e("RATE_LIMIT_PER_MIN", "120"))
        self.static_dir = Path(e("STATIC_DIR", str(Path(__file__).resolve().parent.parent / "static")))

    @property
    def email_enabled(self) -> bool:
        return bool(self.smtp_host and self.smtp_from)


settings = Settings()
