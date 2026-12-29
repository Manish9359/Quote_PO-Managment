from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel


class AuditEventResponse(BaseModel):
    id: str
    actor_id: Optional[str] = None
    action: str
    entity_type: Optional[str] = None
    entity_id: Optional[str] = None
    details: Optional[Dict[str, Any]] = None
    status: str = "SUCCESS"
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# Legacy schemas
class AuditRecordSchema(BaseModel):
    id: str
    userEmail: Optional[str] = None
    userName: Optional[str] = None
    action: str
    detail: Optional[str] = None
    timestamp: str
    projectName: Optional[str] = None
    ipAddress: Optional[str] = None


class AuditListResponse(BaseModel):
    rows: List[AuditRecordSchema]
    total: int


class LogActivityRequest(BaseModel):
    action: str
    detail: Optional[str] = None
    instrument: Optional[Any] = None
    selectedQuotation: Optional[Any] = None
    referenceFile: Optional[str] = None
