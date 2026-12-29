"""
Health check and system diagnostics endpoints.
"""
import os
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.api.dependencies import get_db
from app.core.config import settings

router = APIRouter(tags=["Health & Diagnostics"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    """
    Check API service, database connectivity, and storage availability.
    """
    db_status = "unhealthy"
    try:
        db.execute(text("SELECT 1"))
        db_status = "healthy"
    except Exception as e:
        db_status = f"unhealthy: {str(e)}"

    storage_status = "accessible" if os.path.exists(settings.storage_dir) else "missing"

    return {
        "status": "healthy" if db_status == "healthy" else "degraded",
        "app_name": settings.app_name,
        "environment": settings.environment,
        "database": db_status,
        "storage": storage_status,
        "ocr_enabled": settings.enable_ocr,
    }
