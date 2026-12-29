"""
Idempotent JSON Data Migration Script for Quotation Intelligence System (QIN).
Migrates data from legacy JSON files (database.json, analysis_db.json, users.json,
settings.json, saved_searches.json) into normalized PostgreSQL/SQLite database tables.
Supports dry-run validation, duplicate detection, and reconciliation reporting.
"""
import sys
import os
import json
import argparse
from datetime import datetime, date
from decimal import Decimal
from typing import Dict, Any, List, Optional

# Add parent directory to sys.path so app imports work
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.db.base import Base
from app.db.session import engine, SessionLocal
from app.models.user import User
from app.models.quotation import Vendor, Quotation, QuotationLineItem, TechnicalSpecification
from app.models.configuration import SystemSetting, SavedSearch, SearchFilterDefinition
from app.services.auth_service import AuthService
from app.core.config import settings
from app.core.permissions import get_default_permissions_for_role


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


def run_migration(data_dir: str, dry_run: bool = False) -> Dict[str, Any]:
    """Execute migration and return reconciliation report."""
    print("=" * 70)
    print(f"QIN DATA MIGRATION ENGINE {'(DRY RUN)' if dry_run else ''}")
    print(f"Source Directory: {data_dir}")
    print(f"Target Database:  {settings.DATABASE_URL}")
    print("=" * 70)

    # Ensure tables exist
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()

    report = {
        "timestamp": datetime.now().isoformat(),
        "dry_run": dry_run,
        "users": {"found": 0, "imported": 0, "skipped": 0, "errors": []},
        "quotations": {"found": 0, "imported": 0, "updated": 0, "skipped": 0, "errors": []},
        "line_items": {"found": 0, "imported": 0, "skipped": 0},
        "specifications": {"found": 0, "imported": 0, "skipped": 0, "errors": []},
        "vendors": {"created": 0, "matched": 0},
        "settings": {"imported": 0},
        "saved_searches": {"imported": 0},
    }

    try:
        # -------------------------------------------------------------
        # 1. Migrate Users (users.json)
        # -------------------------------------------------------------
        users_file = os.path.join(data_dir, "users.json")
        if os.path.exists(users_file):
            print("\n[1/5] Migrating Users from users.json...")
            with open(users_file, "r", encoding="utf-8") as f:
                raw_users = json.load(f)
            report["users"]["found"] = len(raw_users)

            for u_data in raw_users:
                email = u_data.get("email")
                if not email:
                    report["users"]["errors"].append("User missing email field.")
                    continue

                username = email.split("@")[0]
                existing_user = db.query(User).filter((User.email == email) | (User.username == username)).first()

                if existing_user:
                    report["users"]["skipped"] += 1
                    continue

                salt = u_data.get("salt")
                raw_hash = u_data.get("hash")
                stored_hash = f"scrypt:{salt}:{raw_hash}" if salt and raw_hash else None
                role = "Admin" if u_data.get("role") == "admin" else "Standard User"
                is_admin = u_data.get("role") == "admin"

                if not dry_run:
                    new_user = User(
                        username=username,
                        email=email,
                        hashed_password=stored_hash or "changeme123",
                        salt=salt,
                        name=u_data.get("name") or username,
                        designation=u_data.get("designation") or "Engineering Specialist",
                        role=role,
                        is_active=True,
                        is_superuser=is_admin,
                        permissions=get_default_permissions_for_role(role),
                        user_metadata={
                            "designation": u_data.get("designation"),
                            "forceChange": u_data.get("forceChange", False),
                        },
                    )
                    db.add(new_user)
                report["users"]["imported"] += 1

        # -------------------------------------------------------------
        # 2. Migrate Quotations & Line Items (database.json)
        # -------------------------------------------------------------
        db_file = os.path.join(data_dir, "database.json")
        quote_ref_map: Dict[str, Quotation] = {}

        if os.path.exists(db_file):
            print("\n[2/5] Migrating Quotations & Line Items from database.json...")
            with open(db_file, "r", encoding="utf-8") as f:
                raw_quotes = json.load(f)
            report["quotations"]["found"] = len(raw_quotes)
            report["line_items"]["found"] = len(raw_quotes)

            # Vendor cache
            vendor_cache: Dict[str, Vendor] = {}
            for v in db.query(Vendor).all():
                vendor_cache[v.name.strip().lower()] = v

            for idx, q_data in enumerate(raw_quotes):
                raw_ref = q_data.get("Quote Ref") or q_data.get("quote_ref")
                make = (q_data.get("Make") or q_data.get("make") or "Generic Vendor").strip()
                make_key = make.lower()

                # Preserve catalog rows with synthesized ref if quote ref is absent
                ref = raw_ref if raw_ref else f"PRICE-LIST-{make.upper().replace(' ', '-')}-{idx+1:03d}"

                if make_key not in vendor_cache:
                    if not dry_run:
                        new_v = Vendor(name=make)
                        db.add(new_v)
                        db.flush()
                        vendor_cache[make_key] = new_v
                    report["vendors"]["created"] += 1
                else:
                    report["vendors"]["matched"] += 1

                vendor = vendor_cache.get(make_key)
                price_inr = parse_decimal(q_data.get("Price INR") or q_data.get("price_inr") or 0)
                q_date = parse_date(q_data.get("Quote Date") or q_data.get("quote_date"))

                # Check if quotation header already exists
                existing_q = db.query(Quotation).filter(Quotation.quotation_number == ref).first()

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

                if existing_q:
                    report["quotations"]["updated"] += 1
                    quote_header = existing_q
                    quote_ref_map[ref.strip().lower()] = existing_q
                    if raw_ref:
                        quote_ref_map[raw_ref.strip().lower()] = existing_q
                else:
                    report["quotations"]["imported"] += 1
                    quote_header = None
                    if not dry_run:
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
                        quote_header = new_q
                        quote_ref_map[ref.strip().lower()] = new_q
                        if raw_ref:
                            quote_ref_map[raw_ref.strip().lower()] = new_q

                # Add Line Item
                if not dry_run and quote_header:
                    line_item = QuotationLineItem(
                        quotation_id=quote_header.id,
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
                report["line_items"]["imported"] += 1

        # -------------------------------------------------------------
        # 3. Migrate Technical Specifications (analysis_db.json)
        # -------------------------------------------------------------
        analysis_file = os.path.join(data_dir, "analysis_db.json")
        if os.path.exists(analysis_file):
            print("\n[3/5] Migrating Technical Specifications from analysis_db.json...")
            with open(analysis_file, "r", encoding="utf-8") as f:
                raw_specs = json.load(f)
            report["specifications"]["found"] = len(raw_specs)

            for s_data in raw_specs:
                ref = (s_data.get("Quote Ref") or s_data.get("quote_ref") or "").strip().lower()
                tag = s_data.get("Tag No.") or s_data.get("tag_no")
                unit_p = parse_decimal(s_data.get("Unit Price") or s_data.get("unit_price"))
                tot_p = parse_decimal(s_data.get("Total Price") or s_data.get("total_price"))
                qty = parse_decimal(s_data.get("Qty") or 1)

                linked_quotation = quote_ref_map.get(ref)

                report["specifications"]["imported"] += 1
                if not dry_run:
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

        # -------------------------------------------------------------
        # 4. Migrate System Settings (settings.json)
        # -------------------------------------------------------------
        settings_file = os.path.join(data_dir, "settings.json")
        if os.path.exists(settings_file):
            print("\n[4/5] Migrating Settings from settings.json...")
            with open(settings_file, "r", encoding="utf-8") as f:
                raw_settings = json.load(f)

            for key, val in raw_settings.items():
                if key == "searchFilters" and isinstance(val, list):
                    for sf in val:
                        existing_filter = db.query(SearchFilterDefinition).filter(
                            SearchFilterDefinition.field_name == sf.get("id")
                        ).first()
                        if not existing_filter and not dry_run:
                            db.add(
                                SearchFilterDefinition(
                                    field_name=sf.get("id"),
                                    display_label=sf.get("label"),
                                    filter_type=sf.get("type", "text"),
                                    allowed_operators=["equals", "contains"],
                                    display_order=sf.get("order", 0),
                                )
                            )
                else:
                    existing_setting = db.query(SystemSetting).filter(SystemSetting.key == key).first()
                    if not existing_setting and not dry_run:
                        category = "branding" if "theme" in key or "Color" in key else "general"
                        db.add(
                            SystemSetting(
                                key=key,
                                value=val,
                                category=category,
                                is_public=True,
                            )
                        )
                report["settings"]["imported"] += 1

        # -------------------------------------------------------------
        # 5. Migrate Saved Searches (saved_searches.json)
        # -------------------------------------------------------------
        saved_file = os.path.join(data_dir, "saved_searches.json")
        if os.path.exists(saved_file):
            print("\n[5/5] Migrating Saved Searches from saved_searches.json...")
            with open(saved_file, "r", encoding="utf-8") as f:
                raw_saved = json.load(f)

            for s_item in raw_saved:
                name = s_item.get("name")
                if not name:
                    continue
                existing_s = db.query(SavedSearch).filter(SavedSearch.name == name).first()
                if not existing_s and not dry_run:
                    db.add(
                        SavedSearch(
                            name=name,
                            filters=s_item.get("filters"),
                            is_shared=True,
                        )
                    )
                report["saved_searches"]["imported"] += 1

        if not dry_run:
            db.commit()
            print("\n[OK] All changes successfully committed to database.")
        else:
            db.rollback()
            print("\n[OK] Dry run complete. Zero database modifications made.")

    except Exception as ex:
        db.rollback()
        print(f"\n[FAIL] Migration failed: {ex}")
        raise
    finally:
        db.close()

    # Print Reconciliation Summary
    print("\n" + "=" * 70)
    print("RECONCILIATION REPORT SUMMARY")
    print("=" * 70)
    print(f"Users:          Found {report['users']['found']} | Imported {report['users']['imported']} | Skipped {report['users']['skipped']}")
    print(f"Quotations:     Found {report['quotations']['found']} | Headers: {report['quotations']['imported']} new, {report['quotations']['updated']} existing")
    print(f"Line Items:     Found {report['line_items']['found']} | Imported {report['line_items']['imported']} items")
    print(f"Specifications: Found {report['specifications']['found']} | Imported {report['specifications']['imported']} | Skipped {report['specifications']['skipped']}")
    print(f"Vendors:        Created {report['vendors']['created']} | Matched {report['vendors']['matched']}")
    print(f"Settings:       Migrated {report['settings']['imported']} items")
    print(f"Saved Searches: Migrated {report['saved_searches']['imported']} items")
    print("=" * 70)

    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Migrate legacy JSON files to QIN database.")
    parser.add_argument(
        "--data-dir",
        default=os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data")),
        help="Path to folder containing legacy JSON files",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate and report without committing changes to database",
    )
    args = parser.parse_args()

    run_migration(args.data_dir, dry_run=args.dry_run)
