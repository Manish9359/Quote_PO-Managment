"""
Administrator-configurable custom fields API routes.
"""
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.api.dependencies import get_db, require_permission
from app.models.configuration import CustomFieldDefinition
from app.models.user import User
from app.schemas.configuration import (
    CustomFieldDefinitionResponse,
    CustomFieldDefinitionCreate,
    CustomFieldDefinitionUpdate,
)
from app.services.audit_service import AuditService
from app.core.permissions import AppPermission

router = APIRouter(prefix="/admin/custom-fields", tags=["Custom Fields Management"])


@router.get("", response_model=List[CustomFieldDefinitionResponse])
def list_custom_fields(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.CUSTOM_FIELDS_MANAGE)),
):
    """List all custom field definitions."""
    records = db.execute(
        select(CustomFieldDefinition).order_by(CustomFieldDefinition.display_order.asc())
    ).scalars().all()

    return [
        CustomFieldDefinitionResponse(
            id=f.id,
            entity_type=f.entity_type,
            field_key=f.field_key,
            display_label=f.display_label,
            data_type=f.data_type,
            is_required=f.is_required,
            is_searchable=f.is_searchable,
            is_filterable=f.is_filterable,
            default_value=f.default_value,
            select_choices=f.select_choices,
            display_order=f.display_order,
            is_active=f.is_active,
            created_at=f.created_at,
        )
        for f in records
    ]


@router.post("", response_model=CustomFieldDefinitionResponse, status_code=status.HTTP_201_CREATED)
def create_custom_field(
    payload: CustomFieldDefinitionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.CUSTOM_FIELDS_MANAGE)),
):
    """Define a new custom attribute for quotations or specifications."""
    # Check duplicate field_key for entity_type
    existing = db.execute(
        select(CustomFieldDefinition).where(
            CustomFieldDefinition.entity_type == payload.entity_type,
            CustomFieldDefinition.field_key == payload.field_key,
        )
    ).scalars().first()
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"Field key '{payload.field_key}' already exists for entity '{payload.entity_type}'.",
        )

    field = CustomFieldDefinition(**payload.model_dump())
    db.add(field)
    db.commit()
    db.refresh(field)

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="CREATE_CUSTOM_FIELD",
        entity_type="CUSTOM_FIELD_DEFINITION",
        entity_id=field.id,
        details={"field_key": field.field_key, "entity_type": field.entity_type},
    )

    return CustomFieldDefinitionResponse(
        id=field.id,
        entity_type=field.entity_type,
        field_key=field.field_key,
        display_label=field.display_label,
        data_type=field.data_type,
        is_required=field.is_required,
        is_searchable=field.is_searchable,
        is_filterable=field.is_filterable,
        default_value=field.default_value,
        select_choices=field.select_choices,
        display_order=field.display_order,
        is_active=field.is_active,
        created_at=field.created_at,
    )


@router.patch("/{field_id}", response_model=CustomFieldDefinitionResponse)
def update_custom_field(
    field_id: str,
    payload: CustomFieldDefinitionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.CUSTOM_FIELDS_MANAGE)),
):
    """Update custom field parameters."""
    field = db.get(CustomFieldDefinition, field_id)
    if not field:
        raise HTTPException(status_code=404, detail="Custom field definition not found.")

    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(field, k, v)

    db.commit()
    db.refresh(field)

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="UPDATE_CUSTOM_FIELD",
        entity_type="CUSTOM_FIELD_DEFINITION",
        entity_id=field.id,
        details={"field_key": field.field_key},
    )

    return CustomFieldDefinitionResponse(
        id=field.id,
        entity_type=field.entity_type,
        field_key=field.field_key,
        display_label=field.display_label,
        data_type=field.data_type,
        is_required=field.is_required,
        is_searchable=field.is_searchable,
        is_filterable=field.is_filterable,
        default_value=field.default_value,
        select_choices=field.select_choices,
        display_order=field.display_order,
        is_active=field.is_active,
        created_at=field.created_at,
    )


@router.delete("/{field_id}")
def archive_custom_field(
    field_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.CUSTOM_FIELDS_MANAGE)),
):
    """Soft archive custom field."""
    field = db.get(CustomFieldDefinition, field_id)
    if not field:
        raise HTTPException(status_code=404, detail="Custom field definition not found.")

    field.is_active = False
    db.commit()

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="ARCHIVE_CUSTOM_FIELD",
        entity_type="CUSTOM_FIELD_DEFINITION",
        entity_id=field.id,
    )

    return {"message": "Custom field archived successfully."}
