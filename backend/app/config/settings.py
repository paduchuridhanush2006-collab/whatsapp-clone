"""Application configuration, loaded strictly from environment variables.

No secrets are ever hardcoded here. Values provided via env are read at import
time on Vercel (injected by the platform) and locally via backend/.env or the
shell environment.
"""

import os
from typing import List, Tuple


def _split_csv(value: str) -> Tuple[str, ...]:
    return tuple(item.strip() for item in value.split(",") if item.strip())


class BaseConfig:
    """Shared configuration."""

    APP_NAME = "Cipher API"
    APP_VERSION = "0.1.0"
    # Surfaced by /api/health so clients can show which build phase is live.
    BUILD_PHASE = 5

    JSON_SORT_KEYS = False

    # --- CORS -------------------------------------------------------------
    # Strict allow-list of origins. Entries ending with '*' use prefix
    # matching (useful for Vercel deployment URLs of one specific project).
    ALLOWED_ORIGINS: Tuple[str, ...] = _split_csv(
        os.environ.get(
            "ALLOWED_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        )
    )

    # --- Supabase (Phase 5) ---------------------------------------------
    # The API verifies Supabase-issued JWTs; it never stores or receives
    # passwords. SUPABASE_JWT_SECRET must come from the project's API settings.
    SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
    SUPABASE_JWT_SECRET = os.environ.get("SUPABASE_JWT_SECRET", "")

    # PostgreSQL connection string (Supabase pooled connection string in
    # production). Queries run as the VERIFIED user via SET LOCAL ROLE
    # authenticated — Row Level Security is the authorization boundary.
    # When empty, data endpoints answer 503 and /api/health reports it.
    DATABASE_URL = os.environ.get("DATABASE_URL", "")

    # Rate limiting (in-memory sliding window; see middleware/rate_limit.py).
    MAX_CONTENT_LENGTH = 64 * 1024  # request bodies are tiny JSON envelopes

    # Vercel terminates TLS and forwards X-Forwarded-Proto.
    PREFERRED_URL_SCHEME = "https"


class DevelopmentConfig(BaseConfig):
    DEBUG = True


class ProductionConfig(BaseConfig):
    DEBUG = False


def get_config():
    """Return the config class for the current APP_ENV."""
    env = os.environ.get("APP_ENV", "development").lower()
    if env in ("production", "prod"):
        return ProductionConfig
    return DevelopmentConfig
