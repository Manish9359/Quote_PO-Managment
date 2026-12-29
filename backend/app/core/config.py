import json
import os
import secrets
import shutil
import sys
from pathlib import Path
from typing import List, Optional, Dict, Any
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent
RUNTIME_CONFIG_PATH = BASE_DIR / "qin_config.json"


def load_runtime_config() -> Dict[str, Any]:
    """Load persisted runtime configuration from qin_config.json (no .env required)."""
    if RUNTIME_CONFIG_PATH.is_file():
        try:
            data = json.loads(RUNTIME_CONFIG_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {}


def save_runtime_config(updates: Dict[str, Any]) -> Dict[str, Any]:
    """Merge and atomically persist runtime configuration to qin_config.json."""
    current = load_runtime_config()
    current.update(updates)
    if not current.get("secret_key"):
        current["secret_key"] = secrets.token_urlsafe(48)
    RUNTIME_CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = RUNTIME_CONFIG_PATH.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(current, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp_path.replace(RUNTIME_CONFIG_PATH)
    return current


def clear_runtime_config() -> None:
    """Remove qin_config.json to return the application to fresh unconfigured state."""
    if RUNTIME_CONFIG_PATH.is_file():
        RUNTIME_CONFIG_PATH.unlink()


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Quotation Intelligence System"
    APP_VERSION: str = "2.0.0"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"
    PORT: int = 3010
    HOST: str = "0.0.0.0"

    # Security
    SECRET_KEY: str = "qin-enterprise-secure-production-secret-key-32-chars-min"
    SESSION_COOKIE_NAME: str = "qin_session"
    SESSION_EXPIRE_MINUTES: int = 1440
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"
    ALGORITHM: str = "HS256"

    # Database (sqlite | json | postgresql)
    DB_TYPE: str = "sqlite"
    DATABASE_URL: str = Field(
        default=f"sqlite:///{(BASE_DIR / 'qin.db').as_posix()}",
        description="PostgreSQL, SQLite, or JSON-backed connection string",
    )
    JSON_DB_PATH: str = str((BASE_DIR / "data" / "qin_json_db.json").as_posix())

    # Storage
    STORAGE_ROOT: str = str(BASE_DIR / "storage")
    UPLOAD_MAX_FILE_SIZE_MB: int = 100
    MAX_PAGE_COUNT: int = 500

    # OCR & Document Extraction
    TESSERACT_CMD: str = Field(
        default_factory=lambda: (
            shutil.which("tesseract")
            or ("C:/Program Files/Tesseract-OCR/tesseract.exe" if sys.platform == "win32" else "/usr/bin/tesseract")
        )
    )
    TESSERACT_LANG: str = "eng"
    OCR_CONFIDENCE_THRESHOLD: float = 75.0
    AUTO_APPROVE_CONFIDENCE: float = 95.0
    ENABLE_OCR: bool = True

    # Multi-Engine Intelligent PDF Extraction Platform
    PDF_EXTRACTION_DEFAULT_MODE: str = "auto_consensus"
    PDF_EXTRACTION_ENABLE_PYMUPDF: bool = True
    PDF_EXTRACTION_ENABLE_PADDLEOCR: bool = True
    PDF_EXTRACTION_ENABLE_DOCLING: bool = True
    PDF_EXTRACTION_ENABLE_HYBRID: bool = True
    PDF_EXTRACTION_ENABLE_TESSERACT: bool = True
    PDF_EXTRACTION_QUALITY_THRESHOLD: float = 75.0
    PDF_EXTRACTION_MAX_RETRIES: int = 2
    PDF_EXTRACTION_TIMEOUT: int = 180
    PDF_EXTRACTION_PAGE_BATCH_SIZE: int = 5

    # AI-Powered Semantic Extraction & Validation Platform
    AI_SEMANTIC_ENABLED: bool = True
    SEMANTIC_REVIEW_THRESHOLD: float = 0.85
    LLM_PROVIDER: str = "local"  # local (fast & private zero-cost semantic engine), ollama, gemini, openai, none
    LLM_API_KEY: Optional[str] = None
    LLM_BASE_URL: str = "http://localhost:11434/v1"
    LLM_MODEL: str = "gemini-1.5-flash"

    # Branding Defaults
    COMPANY_NAME: str = "Quotation Intelligence System"

    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://localhost:3010",
        "http://192.168.1.5:5173",
    ]

    # Legacy JSON data directory for migration
    LEGACY_DATA_DIR: str = str(BASE_DIR / "data")

    # Lowercase property accessors for seamless convenience
    @property
    def app_name(self) -> str:
        return self.APP_NAME

    @property
    def app_version(self) -> str:
        return self.APP_VERSION

    @property
    def environment(self) -> str:
        return self.APP_ENV

    @property
    def company_name(self) -> str:
        return self.COMPANY_NAME

    @property
    def storage_dir(self) -> str:
        return self.STORAGE_ROOT

    @property
    def max_file_size_mb(self) -> int:
        return self.UPLOAD_MAX_FILE_SIZE_MB

    @property
    def max_pages_per_pdf(self) -> int:
        return self.MAX_PAGE_COUNT

    @property
    def enable_ocr(self) -> bool:
        return self.ENABLE_OCR

    @property
    def cors_origins_list(self) -> List[str]:
        return self.CORS_ORIGINS

    @property
    def storage_path(self) -> Path:
        p = Path(self.STORAGE_ROOT)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def is_sqlite(self) -> bool:
        return self.DB_TYPE == "sqlite" or self.DATABASE_URL.startswith("sqlite")

    @property
    def is_json_db(self) -> bool:
        return self.DB_TYPE == "json"

    @property
    def is_db_configured(self) -> bool:
        cfg = load_runtime_config()
        return bool(cfg.get("configured", False))

    def sync_from_runtime_config(self) -> None:
        """Apply persisted qin_config.json values to settings in-memory."""
        cfg = load_runtime_config()
        if cfg.get("secret_key"):
            self.SECRET_KEY = str(cfg["secret_key"])
        if cfg.get("db_type"):
            self.DB_TYPE = str(cfg["db_type"]).lower()
        if cfg.get("database_url"):
            self.DATABASE_URL = str(cfg["database_url"])
        if cfg.get("json_db_path"):
            self.JSON_DB_PATH = str(cfg["json_db_path"])

    @property
    def pdf_default_mode(self) -> str:
        return self.PDF_EXTRACTION_DEFAULT_MODE

    @property
    def pdf_quality_threshold(self) -> float:
        return self.PDF_EXTRACTION_QUALITY_THRESHOLD


settings = Settings()
settings.sync_from_runtime_config()
