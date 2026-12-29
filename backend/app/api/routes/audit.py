"""
Audit log query API routes (read-only).
"""
from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, require_permission
from app.models.user import User
from app.schemas.audit import AuditEventResponse
from app.services.audit_service import AuditService
from app.core.permissions import AppPermission

router = APIRouter(prefix="/audit", tags=["Audit Logs"])


@router.get("", response_model=List[AuditEventResponse])
def get_audit_logs(
    actor_id: Optional[str] = Query(None),
    action: Optional[str] = Query(None),
    entity_type: Optional[str] = Query(None),
    start_time: Optional[datetime] = Query(None),
    end_time: Optional[datetime] = Query(None),
    limit: int = Query(100, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.AUDIT_VIEW)),
):
    """
    Query system audit trail with actor, action, and entity filters.
    """
    events = AuditService.query_logs(
        db=db,
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        start_time=start_time,
        end_time=end_time,
        limit=limit,
        offset=offset,
    )

    return [
        AuditEventResponse(
            id=e.id,
            actor_id=e.actor_id,
            action=e.action,
            entity_type=e.entity_type,
            entity_id=e.entity_id,
            details=e.details,
            status=e.status,
            created_at=e.created_at,
        )
        for e in events
    ]
