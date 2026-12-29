from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field


class PublicConfigResponse(BaseModel):
    company_name: str = "Quotation Intelligence System"
    app_title: str = "Quotation Intelligence System"
    logo_url: Optional[str] = None
    favicon_url: Optional[str] = None
    brand_color: str = "#3B82F6"
    default_theme: str = "light"
    currency_default: str = "INR"


class CompanySettingsUpdate(BaseModel):
    company_name: Optional[str] = None
    app_title: Optional[str] = None
    logo_url: Optional[str] = None
    favicon_url: Optional[str] = None
    brand_color: Optional[str] = None
    default_theme: Optional[str] = None
    currency_default: Optional[str] = None
    timezone: Optional[str] = "Asia/Kolkata"
    date_format: Optional[str] = "YYYY-MM-DD"


class CustomFieldDefinitionResponse(BaseModel):
    id: str
    entity_type: str
    field_key: str
    display_label: str
    data_type: str
    is_required: bool = False
    is_searchable: bool = True
    is_filterable: bool = True
    default_value: Optional[str] = None
    select_choices: Optional[List[str]] = None
    display_order: int = 0
    is_active: bool = True
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class CustomFieldDefinitionCreate(BaseModel):
    entity_type: str = "quotation"
    field_key: str
    display_label: str
    data_type: str = "text"
    is_required: bool = False
    is_searchable: bool = True
    is_filterable: bool = True
    default_value: Optional[str] = None
    select_choices: Optional[List[str]] = None
    display_order: int = 0


class CustomFieldDefinitionUpdate(BaseModel):
    display_label: Optional[str] = None
    is_required: Optional[bool] = None
    is_searchable: Optional[bool] = None
    is_filterable: Optional[bool] = None
    default_value: Optional[str] = None
    select_choices: Optional[List[str]] = None
    display_order: Optional[int] = None
    is_active: Optional[bool] = None


class SearchFilterDefinitionResponse(BaseModel):
    id: str
    field_name: str
    display_label: str
    filter_type: str
    allowed_operators: List[str] = []
    default_operator: Optional[str] = None
    options: Optional[List[str]] = None
    display_order: int = 0
    is_active: bool = True

    model_config = {"from_attributes": True}


class SearchFilterDefinitionCreate(BaseModel):
    field_name: str
    display_label: str
    filter_type: str = "text"
    allowed_operators: List[str] = ["equals", "contains"]
    default_operator: str = "contains"
    options: Optional[List[str]] = None
    display_order: int = 0


class SavedSearchResponse(BaseModel):
    id: str
    name: str
    filters: Optional[Dict[str, Any]] = None
    columns: Optional[List[str]] = None
    is_shared: bool = False
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class SavedSearchCreate(BaseModel):
    name: str = Field(..., min_length=1)
    filters: Optional[Dict[str, Any]] = None
    columns: Optional[List[str]] = None
    is_shared: bool = False


# Legacy schemas
class SearchFilterSchema(BaseModel):
    id: str
    label: str
    type: str
    enabled: bool = True
    order: int = 0


class CustomFieldSchema(BaseModel):
    key: str
    label: str
    type: str
    options: Optional[List[str]] = None
    required: bool = False
    defaultValue: Optional[str] = None


class SystemSettingsSchema(BaseModel):
    companyName: str = "Quotation Intelligence System"
    shortName: str = "QIN"
    defaultTheme: str = "midnight-indigo"
    primaryColor: str = "#6366f1"
    secondaryColor: str = "#06b6d4"
    currency: str = "INR"
    timezone: str = "Asia/Kolkata"
    reportHeader: Optional[str] = None
    reportFooter: Optional[str] = None
    dateFormat: str = "DD.MM.YYYY"
    ocrConfidenceThreshold: float = 75.0
    autoApproveConfidence: float = 95.0
    maxPdfSizeMb: int = 25
    allowedFileTypes: List[str] = ["pdf"]
    searchFilters: List[SearchFilterSchema] = []
    customFields: List[CustomFieldSchema] = []


class SavedSearchSchema(BaseModel):
    id: str
    name: str
    filters: Dict[str, Any]
    createdAt: str
    user: str


class CreateSavedSearchRequest(BaseModel):
    name: str = Field(..., min_length=2)
    filters: Dict[str, Any]
