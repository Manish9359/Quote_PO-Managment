from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class CartItemSchema(BaseModel):
    id: str
    record: Dict[str, Any]
    quantity: int = 1
    unitPrice: float
    totalPrice: float
    tagNo: Optional[str] = None
    customMarkupPct: Optional[float] = 0.0


class ExportRequest(BaseModel):
    format: str = Field(default="xlsx", description="xlsx, csv, pdf, print")
    items: List[CartItemSchema]
    projectName: Optional[str] = "GENERAL ENQUIRY"
    projectLocation: Optional[str] = "N/A"
    engineerName: Optional[str] = "Engineering Specialist"
