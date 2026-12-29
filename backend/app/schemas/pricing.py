from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class PricingStats(BaseModel):
    min: float
    max: float
    avg: float
    median: float
    count: int
    spread: float
    percentiles: Dict[str, float] = Field(default_factory=dict)


class PriceTrendItem(BaseModel):
    date: str
    avg_price: float
    count: int
    min_price: float
    max_price: float


class VendorPriceComparison(BaseModel):
    vendor: str
    quote_count: int
    min_price: float
    max_price: float
    avg_price: float
    latest_date: Optional[str] = None


class PriceIntelligenceResponse(BaseModel):
    stats: PricingStats
    trends: List[PriceTrendItem]
    vendor_comparison: List[VendorPriceComparison]
    matches_count: int


class WebIntelligenceRequest(BaseModel):
    make: Optional[str] = None
    model: Optional[str] = None
    product: Optional[str] = None
    url: Optional[str] = None


class WebIntelligenceItem(BaseModel):
    title: str
    href: str
    snippet: str
    prices: List[str]


class WebIntelligenceResponse(BaseModel):
    source: str
    query: str
    results: List[WebIntelligenceItem]
    pricePublic: bool
    priceNote: str
