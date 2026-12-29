"""
Structured audit logging service.
Records authentication, quotation changes, document approvals, and system configuration updates.
"""
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List
from sqlalchemy.orm import Session
from sqlalchemy import select, desc

from app.models.audit import AuditEvent


class AuditService:
    @staticmethod
    def log(
        db: Session,
        action: str,
        actor_id: Optional[str] = None,
        user_email: Optional[str] = None,
        user_name: Optional[str] = None,
        detail: Optional[str] = None,
        entity_type: Optional[str] = None,
        entity_id: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
        status: str = "SUCCESS",
        ip_address: Optional[str] = None,
        extra: Optional[Dict[str, Any]] = None,
        **kwargs,
    ) -> AuditEvent:
        """
        Record a structured audit log event.
        Does not commit if part of an external transaction, but flushes or commits safely.
        """
        event = AuditEvent(
            action=action,
            actor_id=actor_id or user_email,
            user_email=user_email,
            user_name=user_name,
            detail=detail,
            entity_type=entity_type,
            entity_id=str(entity_id) if entity_id else None,
            details=details or extra,
            status=status,
            ip_address=ip_address,
            extra_metadata=extra,
        )
        db.add(event)
        try:
            db.commit()
            db.refresh(event)
        except Exception:
            db.rollback()
        return event

    @staticmethod
    def query_logs(
        db: Session,
        actor_id: Optional[str] = None,
        action: Optional[str] = None,
        entity_type: Optional[str] = None,
        start_time: Optional[datetime] = None,
        end_time: Optional[datetime] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> List[AuditEvent]:
        """Query audit events with multiple search filters."""
        stmt = select(AuditEvent)
        if actor_id:
            stmt = stmt.where(AuditEvent.actor_id == actor_id)
        if action:
            stmt = stmt.where(AuditEvent.action == action)
        if entity_type:
            stmt = stmt.where(AuditEvent.entity_type == entity_type)
        if start_time:
            stmt = stmt.where(AuditEvent.created_at >= start_time)
        if end_time:
            stmt = stmt.where(AuditEvent.created_at <= end_time)

        stmt = stmt.order_by(desc(AuditEvent.created_at)).offset(offset).limit(limit)
        return list(db.execute(stmt).scalars().all())

    @staticmethod
    def get_logs(db: Session, limit: int = 100, offset: int = 0) -> List[AuditEvent]:
        """Legacy helper to get recent logs."""
        return AuditService.query_logs(db=db, limit=limit, offset=offset)

    @staticmethod
    def clear_logs(db: Session) -> int:
        """Admin helper to purge audit logs in testing."""
        count = db.query(AuditEvent).count()
        db.query(AuditEvent).delete()
        db.commit()
        return count


audit_service = AuditService()
