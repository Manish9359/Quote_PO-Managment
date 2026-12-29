"""
Price intelligence and analytics API routes.
"""
from typing import List, Optional
from datetime import date
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_db, require_permission
from app.models.user import User
from app.services.pricing_service import PricingService
from app.core.permissions import AppPermission

router = APIRouter(prefix="/pricing", tags=["Price Intelligence"])


@router.get("/trends")
def get_price_trends(
    instrument_type: Optional[str] = Query(None),
    tag_number: Optional[str] = Query(None),
    currency: str = Query("INR"),
    start_date: Optional[date] = Query(None),
    end_date: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.PRICING_VIEW)),
):
    """
    Get historical price points and trend analytics for an instrument type or tag.
    Enforces currency homogeneity.
    """
    return PricingService.get_historical_trends(
        db=db,
        instrument_type=instrument_type,
        tag_number=tag_number,
        currency=currency,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/vendor-comparison")
def get_vendor_comparison(
    instrument_type: Optional[str] = Query(None),
    currency: str = Query("INR"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_permission(AppPermission.PRICING_COMPARE)),
):
    """
    Compare vendor pricing spread, minimums, averages, and latest prices.
    """
    return PricingService.get_vendor_comparison(
        db=db,
        instrument_type=instrument_type,
        currency=currency,
    )
