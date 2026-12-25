"""Typed runtime configuration (SAD §11.14, §23.10; DB §15.2).

All settings come from environment variables (or a .env file). Invalid or missing
required values stop the process before it serves traffic.

Import it everywhere as:
    from app.core.config import settings

Adding a variable: add the field here, a line in /.env.example, and a row in SAD §23.10.
"""

from functools import lru_cache
from typing import Literal

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

MIN_SECRET_LENGTH = 32  # HS256 needs a key of at least 256 bits (RFC 7518 §3.2)


class Settings(BaseSettings):
    """Every environment variable the backend reads. Field name == variable name, lower-cased."""

    # Looks for .env in the current folder and in the repository root (two levels up from apps/api).
    model_config = SettingsConfigDict(env_file=(".env", "../../.env"), extra="ignore")

    # --- General ---
    env: Literal["local", "ci", "staging", "production"] = "local"
    log_level: str = "INFO"
    app_version: str = "0.1.0"

    # --- PostgreSQL ---
    database_url: str = "postgresql+asyncpg://workly_app:change-me-app@localhost:5432/workly"
    # Owner role, used only by Alembic. Falls back to database_url when empty.
    database_migrate_url: str = ""
    db_pool_size: int = 5
    db_max_overflow: int = 5
    db_pool_timeout_seconds: int = 30
    db_pool_recycle_seconds: int = 1800
    db_pool_use_lifo: bool = True

    # --- MongoDB ---
    mongo_uri: str = "mongodb://localhost:27017/workly"
    mongo_migrate_uri: str = ""
    mongo_db: str = "workly"

    # --- Auth ---
    jwt_signing_key: SecretStr = SecretStr("change-me")
    jwt_key_id: str = "k1"
    jwt_previous_keys: str = ""
    access_token_ttl_seconds: int = 900
    refresh_absolute_days: int = 30
    refresh_idle_days: int = 7
    otp_provider: Literal["mock", "android_gateway", "whatsapp", "wati", "msg91", "twilio"] = "mock"
    # "android_gateway": SMS through a phone running "SMS Gateway for Android" in Local Server mode.
    otp_gateway_url: str = "http://127.0.0.1:8080"  # phone IP on Wi-Fi, or adb-forwarded port over USB
    otp_gateway_user: str = "sms"
    otp_gateway_password: SecretStr = SecretStr("")
    # "whatsapp": Meta WhatsApp Cloud API. The OTP template must have one body variable for the code.
    whatsapp_access_token: SecretStr = SecretStr("")
    whatsapp_phone_number_id: str = ""
    whatsapp_api_base: str = "https://graph.facebook.com"
    whatsapp_api_version: str = "v21.0"
    whatsapp_otp_template_name: str = "workly_otp"
    whatsapp_otp_template_language: str = "en_US"
    whatsapp_otp_template_language_hi: str = "hi"
    whatsapp_timeout_seconds: float = 10.0
    # "wati": WATI WhatsApp API. The parameter name must match the template's exact variable name.
    wati_api_key: SecretStr = SecretStr("")
    wati_base_url: str = ""
    wati_otp_template_name: str = "workly_otp"
    wati_broadcast_name: str = "workly_otp"
    wati_otp_parameter_name: str = "code"
    wati_channel_number: str = ""
    wati_timeout_seconds: float = 10.0
    # Email sign-in codes go out over SMTP. Empty SMTP_HOST = email sign-in only writes the code to
    # the log, which is allowed outside production only.
    smtp_host: str = ""
    smtp_port: int = 587  # 587 = STARTTLS, 465 = TLS from the first byte
    smtp_user: str = ""
    smtp_password: SecretStr = SecretStr("")
    smtp_from: str = "Workly <no-reply@localhost>"
    smtp_timeout_seconds: float = 10.0
    otp_mock_echo: bool = False  # return the OTP in the API response (local only)
    otp_pepper: SecretStr = SecretStr("change-me")
    phone_pepper: SecretStr = SecretStr("change-me")
    analytics_pepper: SecretStr = SecretStr("change-me")
    otp_ttl_seconds: int = 300
    otp_max_attempts: int = 5
    otp_resend_cooldown_seconds: int = 30
    # Secure flag on auth cookies. Browsers accept Secure cookies on http://localhost, so true
    # works for local development too; set false only for plain-HTTP hosts other than localhost.
    cookie_secure: bool = True
    recent_auth_seconds: int = 600  # step-up window for sensitive actions (API §4.6)

    # --- Media ---
    # "supabase" in the MVP (Supabase Storage, private bucket); "local" for tests and offline work.
    media_store: Literal["supabase", "minio", "local"] = "supabase"
    media_s3_endpoint: str = "http://localhost:9000"
    media_s3_bucket: str = "workly-media"
    media_s3_access_key: str = ""
    media_s3_secret_key: SecretStr = SecretStr("")
    media_public_base: str = "https://workly.localhost/media"
    # Supabase project (Storage REST API). The service-role key is server-only: never send it to a browser.
    supabase_url: str = ""
    supabase_service_role_key: SecretStr = SecretStr("")
    supabase_bucket: str = "workly-media"

    # --- Voice ---
    stt_provider: str = "faster_whisper"
    whisper_model: str = "small"
    whisper_compute_type: str = "int8"
    whisper_model_dir: str = "/models"
    voice_extractor: Literal["rules", "llm", "failing"] = "rules"
    voice_max_seconds: int = 90
    llm_api_base: str = ""
    llm_api_key: SecretStr = SecretStr("")
    llm_model: str = ""

    # --- Marketplace rules ---
    instant_dispatch_batch: int = 5
    instant_response_window_min: int = 10
    instant_radius_widen_factor: float = 1.5
    instant_job_ttl_min: int = 120
    available_now_default_hours: int = 4
    review_window_days: int = 7
    completion_auto_confirm_hours: int = 72
    deletion_grace_days: int = 14
    demo_reset_enabled: bool = True

    # --- Observability ---
    sentry_dsn: str = ""

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @property
    def jwt_verification_keys(self) -> dict[str, str]:
        """Every key that may verify an access token, by key id: the current one and the retired ones.

        JWT_PREVIOUS_KEYS is a comma-separated list of `kid:secret`. Keep a retired key there for
        one access-token lifetime (15 min) after a rotation, so nobody is signed out by it.
        """
        keys = {}
        for pair in filter(None, (p.strip() for p in self.jwt_previous_keys.split(","))):
            kid, _, secret = pair.partition(":")
            if not kid or not secret:
                raise ValueError("JWT_PREVIOUS_KEYS must look like kid:secret,kid:secret")
            keys[kid] = secret
        keys[self.jwt_key_id] = self.jwt_signing_key.get_secret_value()
        return keys

    @property
    def effective_migrate_url(self) -> str:
        """Alembic connection string: the owner role if configured, else the app role."""
        return self.database_migrate_url or self.database_url

    @property
    def effective_mongo_migrate_uri(self) -> str:
        return self.mongo_migrate_uri or self.mongo_uri

    @model_validator(mode="after")
    def forbid_unsafe_production(self) -> "Settings":
        """Refuse to start production with demo-only shortcuts switched on (AUTH-009, SAD §11.14)."""
        _ = self.jwt_verification_keys  # a malformed JWT_PREVIOUS_KEYS must stop the start, not a request
        if self.otp_provider == "whatsapp":
            missing = [
                name
                for name, value in {
                    "WHATSAPP_ACCESS_TOKEN": self.whatsapp_access_token.get_secret_value(),
                    "WHATSAPP_PHONE_NUMBER_ID": self.whatsapp_phone_number_id,
                    "WHATSAPP_OTP_TEMPLATE_NAME": self.whatsapp_otp_template_name,
                }.items()
                if not value
            ]
            if missing:
                raise ValueError(f"WhatsApp OTP requires {', '.join(missing)}")
        if self.otp_provider == "wati":
            missing = [
                name
                for name, value in {
                    "WATI_API_KEY": self.wati_api_key.get_secret_value(),
                    "WATI_BASE_URL": self.wati_base_url,
                    "WATI_OTP_TEMPLATE_NAME": self.wati_otp_template_name,
                }.items()
                if not value
            ]
            if missing:
                raise ValueError(f"WATI OTP requires {', '.join(missing)}")
        if self.env == "production":
            if self.otp_provider in ("mock", "android_gateway") or self.otp_mock_echo:
                raise ValueError("Mock and phone-gateway OTP are forbidden in production")
            if self.demo_reset_enabled:
                raise ValueError("DEMO_RESET_ENABLED must be false in production")
            if not self.cookie_secure:
                raise ValueError("COOKIE_SECURE must be true in production")
            for name, secret in {
                "JWT_SIGNING_KEY": self.jwt_signing_key,
                "OTP_PEPPER": self.otp_pepper,
                "PHONE_PEPPER": self.phone_pepper,
                "ANALYTICS_PEPPER": self.analytics_pepper,
            }.items():
                value = secret.get_secret_value()
                if value.startswith("change-me") or len(value) < MIN_SECRET_LENGTH:
                    raise ValueError(
                        f"{name} must be a random secret of at least {MIN_SECRET_LENGTH} characters in production"
                    )
        return self


@lru_cache
def get_settings() -> Settings:
    """Build Settings once per process (cached)."""
    return Settings()


settings = get_settings()
