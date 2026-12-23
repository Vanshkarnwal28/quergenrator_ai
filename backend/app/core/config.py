from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "GraphQuery AI"
    APP_ENV: str = "development"
    API_PREFIX: str = "/api"

    # Security — override in production via environment variables
    SECRET_KEY: str = "dev-only-change-me-graphquery-ai-secret-key-min-32-bytes"
    CREDENTIAL_ENCRYPTION_KEY: str = ""
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 12

    # Metadata DB (PostgreSQL in production, SQLite locally)
    DATABASE_URL: str = f"sqlite:///{BACKEND_DIR / 'data' / 'graphquery.db'}"

    # CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173"

    # Rate limiting (requests per window per IP/user)
    RATE_LIMIT_REQUESTS: int = 120
    RATE_LIMIT_WINDOW_SECONDS: int = 60

    # Query execution safety defaults
    DEFAULT_QUERY_TIMEOUT_SECONDS: float = 10.0
    DEFAULT_RESULT_LIMIT: int = 200
    MAX_UPLOAD_MB: int = 25

    # FLAN-T5-Base Text2Cypher LoRA configuration
    FLAN_T5_BASE_MODEL: str = "google/flan-t5-base"
    FLAN_T5_ADAPTER_PATH: str = ""
    FLAN_T5_HF_REPO: str = ""
    FLAN_T5_NUM_BEAMS: int = 4
    FLAN_T5_MAX_INPUT_LEN: int = 768
    FLAN_T5_MAX_TARGET_LEN: int = 128

    # Optional Qwen2.5-7B-Instruct QLoRA (ToolRouter) configuration
    QWEN_BASE_MODEL: str = "unsloth/Qwen2.5-7B-Instruct-bnb-4bit"
    QWEN_ADAPTER_PATH: str = ""
    QWEN_HF_REPO: str = ""
    QWEN_TOOL_DATASET_REPO: str = "Yashcodes07/toolrouter-mcp-calls-v2"

    # Private Hugging Face Hub token (never sent to frontend)
    HF_TOKEN: str = ""

    # Research assets directory
    RESEARCH_PAPER_PDF: str = str(ROOT_DIR / "research_assets" / "paper" / "FINAL_RESEARCH_PAPER.pdf")
    UPLOAD_STORAGE_DIR: str = str(BACKEND_DIR / "data" / "uploads")

    # Auto-load ML models on startup (disabled by default for fast startup)
    AUTO_LOAD_MODELS: bool = False

    # Optional SMTP settings for password reset emails
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "no-reply@graphquery.ai"
    SMTP_USE_TLS: bool = True
    FRONTEND_URL: str = "http://localhost:5173"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    os.makedirs(settings.UPLOAD_STORAGE_DIR, exist_ok=True)
    db_path = Path(settings.DATABASE_URL.replace("sqlite:///", ""))
    if settings.DATABASE_URL.startswith("sqlite:///"):
        db_path.parent.mkdir(parents=True, exist_ok=True)
    return settings
