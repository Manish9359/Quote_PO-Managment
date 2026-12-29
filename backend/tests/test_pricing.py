"""
Tests for price intelligence, statistics calculations, historical trends,
and currency comparison validation.
"""
from decimal import Decimal
import pytest
from app.services.pricing_service import PricingService


def test_calculate_price_summary_normal():
    """Verify min, max, avg, median, and spread percentage calculation."""
    prices = [Decimal("100.00"), Decimal("200.00"), Decimal("300.00"), Decimal("400.00")]
    summary = PricingService.calculate_price_summary(prices)
    assert summary["count"] == 4
    assert summary["min_price"] == Decimal("100.00")
    assert summary["max_price"] == Decimal("400.00")
    assert summary["avg_price"] == Decimal("250.00")
    assert summary["median_price"] == Decimal("250.00")
    # spread = (400 - 100) / 100 * 100 = 300%
    assert summary["spread_percentage"] == Decimal("300.00")


def test_calculate_price_summary_empty():
    """Verify price summary gracefully handles empty input without error."""
    summary = PricingService.calculate_price_summary([])
    assert summary["count"] == 0
    assert summary["min_price"] is None
    assert summary["max_price"] is None
    assert summary["avg_price"] is None


def test_pricing_api_endpoints(client, admin_token):
    """Test /api/v1/pricing/trends and /api/v1/pricing/vendor-comparison endpoints."""
    # Trends endpoint
    trends_res = client.get(
        "/api/v1/pricing/trends?currency=INR",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert trends_res.status_code == 200
    data = trends_res.json()
    assert data["currency"] == "INR"
    assert "summary" in data

    # Vendor comparison endpoint
    vendor_res = client.get(
        "/api/v1/pricing/vendor-comparison?currency=INR",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert vendor_res.status_code == 200
    assert isinstance(vendor_res.json(), list)
