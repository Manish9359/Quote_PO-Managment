"""
Pricing intelligence service.
Calculates statistical metrics, historical trends, vendor comparisons,
and side-by-side quotation evaluations with strict currency validation.
"""
from typing import List, Dict, Any, Optional
from decimal import Decimal
import statistics
from datetime import date
from sqlalchemy.orm import Session
from sqlalchemy import select, func, and_

from app.models.quotation import Quotation, Vendor, TechnicalSpecification
from app.core.exceptions import ValidationError


class PricingService:
    @staticmethod
    def calculate_price_summary(prices: List[Decimal]) -> Dict[str, Optional[Decimal]]:
        """Calculate min, max, avg, median, and spread for a list of homogeneous currency prices."""
        if not prices:
            return {
                "count": 0,
                "min_price": None,
                "max_price": None,
                "avg_price": None,
                "median_price": None,
                "spread_percentage": None,
            }

        float_prices = [float(p) for p in prices]
        min_p = min(float_prices)
        max_p = max(float_prices)
        avg_p = sum(float_prices) / len(float_prices)
        med_p = statistics.median(float_prices)
        spread = ((max_p - min_p) / min_p * 100.0) if min_p > 0 else 0.0

        return {
            "count": len(prices),
            "min_price": Decimal(str(round(min_p, 2))),
            "max_price": Decimal(str(round(max_p, 2))),
            "avg_price": Decimal(str(round(avg_p, 2))),
            "median_price": Decimal(str(round(med_p, 2))),
            "spread_percentage": Decimal(str(round(spread, 2))),
        }

    @staticmethod
    def get_historical_trends(
        db: Session,
        instrument_type: Optional[str] = None,
        tag_number: Optional[str] = None,
        currency: str = "INR",
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
    ) -> Dict[str, Any]:
        """
        Query quotations matching instrument criteria and group historical trend data.
        Enforces single currency to prevent invalid cross-currency aggregations.
        """
        stmt = (
            select(Quotation)
            .join(Quotation.specifications, isouter=True)
            .where(
                Quotation.is_archived.is_(False),
                Quotation.currency == currency,
                Quotation.unit_price.isnot(None),
                Quotation.unit_price > 0,
            )
        )

        if instrument_type:
            stmt = stmt.where(
                func.lower(Quotation.instrument_type) == instrument_type.strip().lower()
            )

        if tag_number:
            stmt = stmt.where(
                func.lower(TechnicalSpecification.tag_number) == tag_number.strip().lower()
            )

        if start_date:
            stmt = stmt.where(Quotation.quotation_date >= start_date)
        if end_date:
            stmt = stmt.where(Quotation.quotation_date <= end_date)

        stmt = stmt.order_by(Quotation.quotation_date.asc())
        quotes = db.execute(stmt).scalars().unique().all()

        if not quotes:
            return {
                "currency": currency,
                "instrument_type": instrument_type,
                "total_quotes": 0,
                "summary": PricingService.calculate_price_summary([]),
                "trend_points": [],
            }

        prices = [q.unit_price for q in quotes if q.unit_price is not None]
        summary = PricingService.calculate_price_summary(prices)

        # Monthly or point-in-time trend points
        points = []
        for q in quotes:
            points.append({
                "quotation_id": q.id,
                "quotation_number": q.quotation_number,
                "date": q.quotation_date.isoformat() if q.quotation_date else None,
                "price": float(q.unit_price) if q.unit_price else 0.0,
                "vendor_name": q.vendor.name if q.vendor else "Unknown",
                "instrument_type": q.instrument_type,
                "model_number": q.model_number,
            })

        return {
            "currency": currency,
            "instrument_type": instrument_type,
            "total_quotes": len(quotes),
            "summary": summary,
            "trend_points": points,
        }

    @staticmethod
    def get_vendor_comparison(
        db: Session,
        instrument_type: Optional[str] = None,
        currency: str = "INR",
    ) -> List[Dict[str, Any]]:
        """
        Compare vendors for a specific instrument type in a given currency.
        """
        stmt = (
            select(Quotation)
            .where(
                Quotation.is_archived.is_(False),
                Quotation.currency == currency,
                Quotation.unit_price.isnot(None),
                Quotation.unit_price > 0,
            )
        )
        if instrument_type:
            stmt = stmt.where(
                func.lower(Quotation.instrument_type) == instrument_type.strip().lower()
            )

        quotes = db.execute(stmt).scalars().all()

        vendor_map: Dict[str, List[Quotation]] = {}
        for q in quotes:
            v_name = q.vendor.name if q.vendor else "Unknown"
            if v_name not in vendor_map:
                vendor_map[v_name] = []
            vendor_map[v_name].append(q)

        results = []
        for v_name, v_quotes in vendor_map.items():
            prices = [q.unit_price for q in v_quotes if q.unit_price is not None]
            v_summary = PricingService.calculate_price_summary(prices)
            latest_quote = max(v_quotes, key=lambda x: x.quotation_date or date.min)

            results.append({
                "vendor_name": v_name,
                "quote_count": len(v_quotes),
                "currency": currency,
                "min_price": v_summary["min_price"],
                "max_price": v_summary["max_price"],
                "avg_price": v_summary["avg_price"],
                "median_price": v_summary["median_price"],
                "latest_quote_date": latest_quote.quotation_date.isoformat() if latest_quote.quotation_date else None,
                "latest_price": latest_quote.unit_price,
            })

        # Sort by lowest average price
        results.sort(key=lambda x: float(x["avg_price"] or 999999999))
        return results

    @staticmethod
    def compare_selected_quotations(db: Session, quotation_ids: List[str]) -> Dict[str, Any]:
        """
        Side-by-side comparison of specific quotations including commercial terms and technical specs.
        Warns if mixed currencies are selected.
        """
        stmt = select(Quotation).where(Quotation.id.in_(quotation_ids))
        quotes = db.execute(stmt).scalars().all()

        if not quotes:
            raise ValidationError("No quotations found for the specified IDs.")

        currencies = set(q.currency for q in quotes)
        mixed_currencies = len(currencies) > 1

        items = []
        for q in quotes:
            specs = [
                {
                    "tag_number": s.tag_number,
                    "service_description": s.service_description,
                    "line_size": s.line_size,
                    "pressure_rating": s.pressure_rating,
                    "body_material": s.body_material,
                    "trim_material": s.trim_material,
                    "end_connection": s.end_connection,
                }
                for s in q.specifications
            ]

            items.append({
                "id": q.id,
                "quotation_number": q.quotation_number,
                "vendor_name": q.vendor.name if q.vendor else "Unknown",
                "instrument_type": q.instrument_type,
                "model_number": q.model_number,
                "quotation_date": q.quotation_date.isoformat() if q.quotation_date else None,
                "unit_price": float(q.unit_price) if q.unit_price else None,
                "total_price": float(q.total_price) if q.total_price else None,
                "currency": q.currency,
                "lead_time_weeks": q.lead_time_weeks,
                "payment_terms": q.payment_terms,
                "incoterms": q.incoterms,
                "warranty_months": q.warranty_months,
                "technical_specifications": specs,
            })

        return {
            "total_compared": len(quotes),
            "mixed_currencies_warning": mixed_currencies,
            "detected_currencies": list(currencies),
            "items": items,
        }
