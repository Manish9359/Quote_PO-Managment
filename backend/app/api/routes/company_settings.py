"""
Company settings and branding configuration endpoints.
Includes safe public endpoint for login/pre-auth styling and secure admin endpoints.
"""
from typing import Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.api.dependencies import get_db, require_permission
from app.models.configuration import SystemSetting
from app.models.user import User
from app.schemas.configuration import PublicConfigResponse, CompanySettingsUpdate
from app.services.audit_service import AuditService
from app.core.permissions import AppPermission
from app.core.config import settings

router = APIRouter(tags=["Company Settings & Branding"])


@router.get("/public-config", response_model=PublicConfigResponse)
def get_public_config(db: Session = Depends(get_db)):
    """
    Publicly accessible configuration containing branding, title, and theme tokens
    needed before user authentication.
    """
    settings_records = db.execute(
        select(SystemSetting).where(
            SystemSetting.category.in_(["branding", "general"]),
            SystemSetting.is_public.is_(True),
        )
    ).scalars().all()

    config_map = {s.key: s.value for s in settings_records}

    return PublicConfigResponse(
        company_name=config_map.get("company_name", settings.company_name),
        app_title=config_map.get("app_title", settings.app_name),
        logo_url=config_map.get("logo_url"),
        favicon_url=config_map.get("favicon_url"),
        brand_color=config_map.get("brand_color", "#3B82F6"),
        default_theme=config_map.get("default_theme", "light"),
        currency_default=config_map.get("currency_default", "INR"),
    )


@router.get("/admin/company-settings")
def get_company_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.BRANDING_MANAGE)),
):
    """Retrieve full company and branding settings (administrator only)."""
    settings_records = db.execute(select(SystemSetting)).scalars().all()
    return {s.key: s.value for s in settings_records}


@router.put("/admin/company-settings")
def update_company_settings(
    payload: Dict[str, Any],
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.BRANDING_MANAGE)),
):
    """Update company settings and theme configuration (administrator only)."""
    for key, val in payload.items():
        stmt = select(SystemSetting).where(SystemSetting.key == key)
        record = db.execute(stmt).scalars().first()
        if record:
            record.value = val
        else:
            category = "branding" if "logo" in key or "color" in key or "theme" in key else "general"
            is_pub = key in ["company_name", "app_title", "logo_url", "brand_color", "default_theme"]
            new_setting = SystemSetting(
                key=key,
                value=val,
                category=category,
                is_public=is_pub,
            )
            db.add(new_setting)

    db.commit()

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="UPDATE_COMPANY_SETTINGS",
        entity_type="SYSTEM_SETTING",
        entity_id="company_settings",
        details={"keys_updated": list(payload.keys())},
    )

    return {"message": "Company settings updated successfully."}
