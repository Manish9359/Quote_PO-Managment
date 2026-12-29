"""
Technical specifications API routes for engineering analysis.
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select, func

from app.api.dependencies import get_db, require_permission
from app.models.quotation import TechnicalSpecification, Quotation
from app.models.user import User
from app.schemas.specification import SpecificationResponse, SpecificationUpdateRequest
from app.services.audit_service import AuditService
from app.core.permissions import AppPermission
from app.core.exceptions import NotFoundError

router = APIRouter(prefix="/specifications", tags=["Technical Specifications"])


@router.get("", response_model=List[SpecificationResponse])
def list_specifications(
    tag_number: Optional[str] = Query(None),
    service_description: Optional[str] = Query(None),
    quotation_id: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.SPECS_VIEW)),
):
    """List technical specifications with engineering filter criteria."""
    stmt = select(TechnicalSpecification)

    if quotation_id:
        stmt = stmt.where(TechnicalSpecification.quotation_id == quotation_id)
    if tag_number:
        stmt = stmt.where(
            func.lower(TechnicalSpecification.tag_number).like(f"%{tag_number.strip().lower()}%")
        )
    if service_description:
        stmt = stmt.where(
            func.lower(TechnicalSpecification.service_description).like(f"%{service_description.strip().lower()}%")
        )

    stmt = stmt.limit(limit)
    records = db.execute(stmt).scalars().all()

    return [
        SpecificationResponse(
            id=s.id,
            quotation_id=s.quotation_id,
            tag_number=s.tag_number,
            service_description=s.service_description,
            line_size=s.line_size,
            pressure_rating=s.pressure_rating,
            body_material=s.body_material,
            trim_material=s.trim_material,
            end_connection=s.end_connection,
            actuator_type=s.actuator_type,
            positioner_type=s.positioner_type,
            flow_coefficient_cv=s.flow_coefficient_cv,
            design_standard=s.design_standard,
            fluid_state=s.fluid_state,
            operating_temp_min=s.operating_temp_min,
            operating_temp_max=s.operating_temp_max,
            operating_pressure=s.operating_pressure,
            created_at=s.created_at,
        )
        for s in records
    ]


@router.get("/{spec_id}", response_model=SpecificationResponse)
def get_specification(
    spec_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.SPECS_VIEW)),
):
    """Retrieve full engineering specification by ID."""
    spec = db.get(TechnicalSpecification, spec_id)
    if not spec:
        raise HTTPException(status_code=404, detail="Specification record not found.")

    return SpecificationResponse(
        id=spec.id,
        quotation_id=spec.quotation_id,
        tag_number=spec.tag_number,
        service_description=spec.service_description,
        line_size=spec.line_size,
        pressure_rating=spec.pressure_rating,
        body_material=spec.body_material,
        trim_material=spec.trim_material,
        end_connection=spec.end_connection,
        actuator_type=spec.actuator_type,
        positioner_type=spec.positioner_type,
        flow_coefficient_cv=spec.flow_coefficient_cv,
        design_standard=spec.design_standard,
        fluid_state=spec.fluid_state,
        operating_temp_min=spec.operating_temp_min,
        operating_temp_max=spec.operating_temp_max,
        operating_pressure=spec.operating_pressure,
        created_at=spec.created_at,
    )


@router.patch("/{spec_id}", response_model=SpecificationResponse)
def update_specification(
    spec_id: str,
    payload: SpecificationUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.SPECS_EDIT)),
):
    """Update technical specification parameters with audit recording."""
    spec = db.get(TechnicalSpecification, spec_id)
    if not spec:
        raise HTTPException(status_code=404, detail="Specification record not found.")

    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(spec, k, v)

    db.commit()
    db.refresh(spec)

    AuditService.log(
        db=db,
        actor_id=current_user.id,
        action="UPDATE_SPECIFICATION",
        entity_type="SPECIFICATION",
        entity_id=spec.id,
        details={"updated_fields": list(payload.model_dump(exclude_unset=True).keys())},
    )

    return get_specification(spec_id, db, current_user)
