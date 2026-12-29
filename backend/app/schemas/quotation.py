from typing import Optional, List, Dict, Any
from decimal import Decimal
from datetime import date, datetime
from pydantic import BaseModel, Field


class SpecificationSchema(BaseModel):
    tag_number: Optional[str] = None
    service_description: Optional[str] = None
    line_size: Optional[str] = None
    pressure_rating: Optional[str] = None
    body_material: Optional[str] = None
    trim_material: Optional[str] = None
    end_connection: Optional[str] = None


class LineItemSchema(BaseModel):
    item_number: int
    description: str
    quantity: int = 1
    unit_price: Optional[Decimal] = None
    total_price: Optional[Decimal] = None
    model_number: Optional[str] = None


class QuotationResponse(BaseModel):
    id: str
    quotation_number: str
    vendor_id: Optional[str] = None
    vendor_name: str
    quotation_date: Optional[date] = None
    currency: str = "INR"
    unit_price: Optional[Decimal] = None
    total_price: Optional[Decimal] = None
    instrument_type: Optional[str] = None
    model_number: Optional[str] = None
    lead_time_weeks: Optional[str] = None
    payment_terms: Optional[str] = None
    incoterms: Optional[str] = None
    warranty_months: Optional[int] = None
    status: str = "DRAFT"
    custom_fields: Optional[Dict[str, Any]] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class QuotationSearchRequest(BaseModel):
    search_term: Optional[str] = None
    filters: Optional[List[Dict[str, Any]]] = None
    page: int = Field(1, ge=1)
    page_size: int = Field(50, ge=1, le=500)
    sort_by: str = "created_at"
    sort_desc: bool = True


class QuotationSearchResponse(BaseModel):
    total: int
    page: int
    page_size: int
    total_pages: int
    items: List[QuotationResponse]


class QuotationCreateRequest(BaseModel):
    quotation_number: str
    vendor_name: str
    quotation_date: Optional[date] = None
    currency: str = "INR"
    unit_price: Optional[Decimal] = None
    total_price: Optional[Decimal] = None
    instrument_type: Optional[str] = None
    model_number: Optional[str] = None
    lead_time_weeks: Optional[str] = None
    payment_terms: Optional[str] = None
    incoterms: Optional[str] = None
    warranty_months: Optional[int] = None
    status: str = "DRAFT"
    custom_fields: Optional[Dict[str, Any]] = None
    specifications: Optional[List[SpecificationSchema]] = None
    line_items: Optional[List[LineItemSchema]] = None


class QuotationUpdateRequest(BaseModel):
    quotation_number: Optional[str] = None
    quotation_date: Optional[date] = None
    currency: Optional[str] = None
    unit_price: Optional[Decimal] = None
    total_price: Optional[Decimal] = None
    instrument_type: Optional[str] = None
    model_number: Optional[str] = None
    lead_time_weeks: Optional[str] = None
    payment_terms: Optional[str] = None
    incoterms: Optional[str] = None
    warranty_months: Optional[int] = None
    status: Optional[str] = None
    custom_fields: Optional[Dict[str, Any]] = None


# Legacy compatibility schemas
class QuotationRecordSchema(BaseModel):
    quote_ref: str = Field(..., alias="Quote Ref")
    quote_date: Optional[str] = Field(None, alias="Quote Date")
    instrument_type: str = Field(..., alias="Instrument Type")
    technology: Optional[str] = Field(None, alias="Technology")
    make: str = Field(..., alias="Make")
    model: Optional[str] = Field(None, alias="Model")
    size: Optional[str] = Field(None, alias="Size")
    protocol: Optional[str] = Field(None, alias="Protocol")
    ex_approval: Optional[str] = Field(None, alias="Ex Approval")
    range: Optional[str] = Field(None, alias="Range")
    price_inr: float = Field(..., alias="Price INR")
    vendor_discount: Optional[str] = Field(None, alias="Vendor discount")
    remarks: Optional[str] = Field(None, alias="Remarks")
    analysis_group: Optional[str] = Field(None, alias="Analysis Group")
    analysis_key: Optional[str] = Field(None, alias="Analysis Key")

    model_config = {
        "populate_by_name": True,
        "from_attributes": True,
    }


class QuotationListResponse(BaseModel):
    rows: List[Dict[str, Any]]
    analysisCount: int
    total: int
