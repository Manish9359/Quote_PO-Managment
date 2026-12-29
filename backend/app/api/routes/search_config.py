"""
Search configuration and saved searches API routes.
"""
from typing import List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.api.dependencies import get_db, require_permission, get_current_active_user
from app.models.configuration import SearchFilterDefinition, SavedSearch
from app.models.user import User
from app.schemas.configuration import (
    SearchFilterDefinitionResponse,
    SearchFilterDefinitionCreate,
    SavedSearchResponse,
    SavedSearchCreate,
)
from app.services.audit_service import AuditService
from app.core.permissions import AppPermission

router = APIRouter(prefix="/search", tags=["Search Configuration"])


@router.get("/configuration", response_model=List[SearchFilterDefinitionResponse])
def get_search_configuration(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.QUOTATIONS_SEARCH)),
):
    """Retrieve administrator-configured search filter definitions and allowed operators."""
    records = db.execute(
        select(SearchFilterDefinition)
        .where(SearchFilterDefinition.is_active.is_(True))
        .order_by(SearchFilterDefinition.display_order.asc())
    ).scalars().all()

    return [
        SearchFilterDefinitionResponse(
            id=f.id,
            field_name=f.field_name,
            display_label=f.display_label,
            filter_type=f.filter_type,
            allowed_operators=f.allowed_operators or [],
            default_operator=f.default_operator,
            options=f.options,
            display_order=f.display_order,
            is_active=f.is_active,
        )
        for f in records
    ]


@router.post("/configuration", status_code=status.HTTP_201_CREATED)
def create_search_filter(
    payload: SearchFilterDefinitionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.SEARCH_CONFIG_MANAGE)),
):
    """Add a new search filter definition (administrator only)."""
    filter_def = SearchFilterDefinition(**payload.model_dump())
    db.add(filter_def)
    db.commit()
    db.refresh(filter_def)

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="CREATE_SEARCH_FILTER",
        entity_type="SEARCH_FILTER",
        entity_id=filter_def.id,
        details={"field_name": filter_def.field_name},
    )

    return {"message": "Filter definition created.", "id": filter_def.id}


@router.get("/saved-searches", response_model=List[SavedSearchResponse])
def list_saved_searches(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """List saved searches accessible to the user (personal or shared)."""
    stmt = select(SavedSearch).where(
        (SavedSearch.user_id == current_user.id) | (SavedSearch.is_shared.is_(True))
    )
    records = db.execute(stmt).scalars().all()

    return [
        SavedSearchResponse(
            id=s.id,
            name=s.name,
            filters=s.filters,
            columns=s.columns,
            is_shared=s.is_shared,
            created_at=s.created_at,
        )
        for s in records
    ]


@router.post("/saved-searches", response_model=SavedSearchResponse, status_code=status.HTTP_201_CREATED)
def create_saved_search(
    payload: SavedSearchCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Save search criteria for quick access."""
    saved = SavedSearch(
        user_id=current_user.id,
        name=payload.name,
        filters=payload.filters,
        columns=payload.columns,
        is_shared=payload.is_shared,
    )
    db.add(saved)
    db.commit()
    db.refresh(saved)

    return SavedSearchResponse(
        id=saved.id,
        name=saved.name,
        filters=saved.filters,
        columns=saved.columns,
        is_shared=saved.is_shared,
        created_at=saved.created_at,
    )


@router.delete("/saved-searches/{search_id}")
def delete_saved_search(
    search_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """Delete a saved search (owner or admin only)."""
    saved = db.get(SavedSearch, search_id)
    if not saved:
        raise HTTPException(status_code=404, detail="Saved search not found.")

    if saved.user_id != current_user.id and not current_user.is_superuser:
        raise HTTPException(status_code=403, detail="Not authorized to delete this saved search.")

    db.delete(saved)
    db.commit()
    return {"message": "Saved search deleted."}
