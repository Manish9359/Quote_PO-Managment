from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class ExtractedFieldSchema(BaseModel):
    key: str
    label: str
    value: Optional[str] = None
    confidence: float
    page: int
    verified: bool = False
    originalValue: Optional[str] = None


class OcrLineItemSchema(BaseModel):
    id: Optional[str] = None
    quoteRef: Optional[str] = Field(None, alias="Quote Ref")
    quoteDate: Optional[str] = Field(None, alias="Quote Date")
    instrumentType: Optional[str] = Field(None, alias="Instrument Type")
    make: Optional[str] = Field(None, alias="Make")
    model: Optional[str] = Field(None, alias="Model")
    technology: Optional[str] = Field(None, alias="Technology")
    size: Optional[str] = Field(None, alias="Size")
    range: Optional[str] = Field(None, alias="Range")
    protocol: Optional[str] = Field(None, alias="Protocol")
    exApproval: Optional[str] = Field(None, alias="Ex Approval")
    priceInr: Optional[float] = Field(None, alias="Price INR")
    qty: Optional[float] = Field(1, alias="Qty")
    totalPrice: Optional[float] = Field(None, alias="Total Price")
    confidence: float = 0.0
    verified: bool = False
    page: int = 1

    model_config = {
        "populate_by_name": True,
        "from_attributes": True,
    }


class OcrDocumentSchema(BaseModel):
    id: str
    filename: str
    vendor: Optional[str] = "Unknown Vendor"
    quoteRef: Optional[str] = ""
    quoteDate: Optional[str] = ""
    uploadedAt: str
    uploadedBy: str
    fileSize: str
    pageCount: int
    status: str
    overallConfidence: float
    approvedAt: Optional[str] = None
    approvedBy: Optional[str] = None
    extractedFields: List[ExtractedFieldSchema] = []
    lineItems: List[Dict[str, Any]] = []
    notes: Optional[str] = None


class DocumentListResponse(BaseModel):
    documents: List[Dict[str, Any]]


class RejectDocumentRequest(BaseModel):
    reason: str = Field(..., min_length=3)
