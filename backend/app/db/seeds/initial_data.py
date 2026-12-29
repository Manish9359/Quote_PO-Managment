"""
Baseline data seeder for Quotation Intelligence System (QIN).
Restores initial quotation records, line items, and engineering analysis specifications
from pristine JSON storage.
"""
import os
import json
from pathlib import Path
from decimal import Decimal
from datetime import datetime, date
from typing import Optional, Any, Dict
from sqlalchemy.orm import Session
from sqlalchemy import delete

from app.models.quotation import Vendor, Quotation, QuotationLineItem, TechnicalSpecification


def parse_date(date_str: Optional[str]) -> Optional[date]:
    """Parse various date formats from legacy JSON files."""
    if not date_str or not isinstance(date_str, str):
        return None
    date_str = date_str.strip()
    formats = [
        "%Y-%m-%d",
        "%d.%m.%Y",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%Y/%m/%d",
        "%d %b %Y",
        "%d %B %Y",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(date_str, fmt).date()
        except ValueError:
            continue
    return None


def parse_decimal(val: Any) -> Optional[Decimal]:
    """Safely parse numbers to Decimal."""
    if val is None or val == "":
        return None
    try:
        clean = str(val).replace(",", "").strip()
        return Decimal(clean)
    except Exception:
        return None


def seed_initial_data(db: Session) -> Dict[str, int]:
    """
    Cleans existing quotation records and restores original baseline records.
    Returns counts of restored items.
    """
    # 1. Clean existing records
    db.execute(delete(TechnicalSpecification))
    db.execute(delete(QuotationLineItem))
    db.execute(delete(Quotation))
    db.flush()

    data_dir = Path(__file__).resolve().parent.parent.parent.parent / "data"

    # Vendor cache
    vendor_cache: Dict[str, Vendor] = {}
    for v in db.query(Vendor).all():
        vendor_cache[v.name.strip().lower()] = v

    quote_ref_map: Dict[str, Quotation] = {}
    quotes_count = 0
    line_items_count = 0
    specs_count = 0

    # 2. Load database.json / database_original.json
    db_file = data_dir / "database_original.json"
    if not db_file.exists():
        db_file = data_dir / "database.json"

    if db_file.exists():
        with open(db_file, "r", encoding="utf-8") as f:
            raw_quotes = json.load(f)

        for idx, q_data in enumerate(raw_quotes):
            raw_ref = q_data.get("Quote Ref") or q_data.get("quote_ref")
            make = (q_data.get("Make") or q_data.get("make") or "Generic Vendor").strip()
            make_key = make.lower()

            ref = raw_ref if raw_ref else f"PRICE-LIST-{make.upper().replace(' ', '-')}-{idx+1:03d}"

            if make_key not in vendor_cache:
                new_v = Vendor(name=make)
                db.add(new_v)
                db.flush()
                vendor_cache[make_key] = new_v

            vendor = vendor_cache.get(make_key)
            price_inr = parse_decimal(q_data.get("Price INR") or q_data.get("price_inr") or 0)
            q_date = parse_date(q_data.get("Quote Date") or q_data.get("quote_date"))

            existing_q = quote_ref_map.get(ref.strip().lower())
            custom_vals = {
                "Technology": q_data.get("Technology"),
                "Size": q_data.get("Size"),
                "Protocol": q_data.get("Protocol"),
                "Ex Approval": q_data.get("Ex Approval"),
                "Range": q_data.get("Range"),
                "Vendor discount": q_data.get("Vendor discount"),
                "Remarks": q_data.get("Remarks"),
                "Analysis Group": q_data.get("Analysis Group"),
                "Analysis Key": q_data.get("Analysis Key"),
            }

            if not existing_q:
                new_q = Quotation(
                    vendor_id=vendor.id if vendor else None,
                    quotation_number=ref,
                    quotation_date=q_date,
                    currency="INR",
                    unit_price=price_inr,
                    total_price=price_inr,
                    instrument_type=q_data.get("Instrument Type") or "Instrumentation",
                    model_number=q_data.get("Model"),
                    status="APPROVED",
                    custom_fields=custom_vals,
                )
                db.add(new_q)
                db.flush()
                existing_q = new_q
                quote_ref_map[ref.strip().lower()] = new_q
                if raw_ref:
                    quote_ref_map[raw_ref.strip().lower()] = new_q
                quotes_count += 1

            line_item = QuotationLineItem(
                quotation_id=existing_q.id,
                item_number=idx + 1,
                description=f"{q_data.get('Instrument Type', 'Item')} - {q_data.get('Model', '')}".strip(" -"),
                quantity=1,
                unit_price=price_inr,
                total_price=price_inr,
                model_number=q_data.get("Model"),
                quote_ref=raw_ref or ref,
                quote_date=q_data.get("Quote Date"),
                instrument_type=q_data.get("Instrument Type"),
                technology=q_data.get("Technology"),
                make=make,
                model=q_data.get("Model"),
                size=q_data.get("Size"),
                protocol=q_data.get("Protocol"),
                ex_approval=q_data.get("Ex Approval"),
                process_range=q_data.get("Range"),
                price_inr=price_inr,
                vendor_discount=q_data.get("Vendor discount"),
                remarks=q_data.get("Remarks"),
                analysis_group=q_data.get("Analysis Group"),
                analysis_key=q_data.get("Analysis Key"),
                custom_attributes=custom_vals,
            )
            db.add(line_item)
            line_items_count += 1

    # 3. Load analysis_original.json / analysis_db.json
    analysis_file = data_dir / "analysis_original.json"
    if not analysis_file.exists():
        analysis_file = data_dir / "analysis_db.json"

    if analysis_file.exists():
        with open(analysis_file, "r", encoding="utf-8") as f:
            raw_specs = json.load(f)

        for s_data in raw_specs:
            ref = (s_data.get("Quote Ref") or s_data.get("quote_ref") or "").strip().lower()
            tag = s_data.get("Tag No.") or s_data.get("tag_no")
            unit_p = parse_decimal(s_data.get("Unit Price") or s_data.get("unit_price"))
            tot_p = parse_decimal(s_data.get("Total Price") or s_data.get("total_price"))
            qty = parse_decimal(s_data.get("Qty") or 1)
            linked_quotation = quote_ref_map.get(ref)

            spec = TechnicalSpecification(
                quotation_id=linked_quotation.id if linked_quotation else None,
                tag_number=tag,
                service_description=s_data.get("Service"),
                line_size=s_data.get("Size"),
                pressure_rating=s_data.get("Rating / Class"),
                body_material=s_data.get("Body Material"),
                trim_material=s_data.get("Ball Material") or s_data.get("Stem Material"),
                end_connection=s_data.get("End Connection"),
                actuator_type=s_data.get("Actuator Model"),
                fluid_state=s_data.get("Fluid State"),
                operating_pressure=s_data.get("Operating Pressure"),
                operating_temp_min=s_data.get("Operating Temperature"),
                operating_temp_max=s_data.get("Design Temperature"),
                analysis_group=s_data.get("Analysis Group"),
                analysis_key=s_data.get("Analysis Key"),
                source_sheet=s_data.get("Source Sheet"),
                source_row=s_data.get("Source Row"),
                quote_ref=s_data.get("Quote Ref"),
                make=s_data.get("Make"),
                model_technical=s_data.get("Model / Technical"),
                rating_class=s_data.get("Rating / Class"),
                line_no_equipment=s_data.get("Line No. / Equipment"),
                fluid=s_data.get("Fluid"),
                ball_material=s_data.get("Ball Material"),
                stem_material=s_data.get("Stem Material"),
                seat_material=s_data.get("Seat Material"),
                extended_stem=s_data.get("Extended Stem"),
                actuator_model=s_data.get("Actuator Model"),
                sov=s_data.get("SOV"),
                limit_switch=s_data.get("Limit Switch"),
                afr=s_data.get("AFR"),
                assembly=s_data.get("Assembly"),
                quantity=qty,
                unit_price=unit_p,
                total_price=tot_p or ((unit_p or Decimal(0)) * (qty or Decimal(1))),
                remarks=s_data.get("Remarks"),
            )
            db.add(spec)
            specs_count += 1

    db.commit()
    return {
        "quotations": quotes_count,
        "line_items": line_items_count,
        "specifications": specs_count,
    }
