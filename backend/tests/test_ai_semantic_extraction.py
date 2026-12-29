"""
Automated Test Suite for AI Semantic Extraction Engine.
Tests vendor-independent semantic understanding, column mapping variations,
ambiguity disambiguation ('Nos' as unit vs quantity), multiline descriptions,
mathematical validation, review flagging, and feedback logging.
"""
import os
import pytest
from decimal import Decimal
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.services.pdf_extraction.semantic.ai_semantic_extractor import AiSemanticExtractor
from app.models.document import Document, ExtractionFeedback
from app.models.user import User


def test_number_normalization():
    """Verify robust international and regional number parsing."""
    assert AiSemanticExtractor.normalize_number("1,000.00") == 1000.0
    assert AiSemanticExtractor.normalize_number("1000.00") == 1000.0
    assert AiSemanticExtractor.normalize_number("1.250,50") == 1250.50  # European
    assert AiSemanticExtractor.normalize_number("₹ 1,50,000.00") == 150000.0  # Indian format
    assert AiSemanticExtractor.normalize_number("Rs. 2,500/-") == 2500.0
    assert AiSemanticExtractor.normalize_number("NA") is None
    assert AiSemanticExtractor.normalize_number("-") is None
    assert AiSemanticExtractor.normalize_number(42) == 42.0


def test_semantic_column_mapping_vendor_a():
    """Vendor A: Item | Qty | UOM | Rate | Amount"""
    mock_ocr = {
        "full_text": "Vendor: Endress+Hauser\nQuote Ref: QTN-EH-001\nDate: 12.02.2026\nSubtotal: 200000.00\nTotal GST: 36000.00\nGrand Total: 236000.00",
        "pages": [{"page_number": 1, "text": "Endress+Hauser QTN-EH-001"}],
        "tables": [
            {
                "page": 1,
                "table_index": 0,
                "headers": ["Item", "Description", "Qty", "UOM", "Rate", "Amount"],
                "rows": [
                    ["1", "Coriolis Mass Flow Meter", "2", "Nos", "100,000.00", "200,000.00"]
                ]
            }
        ]
    }
    res = AiSemanticExtractor.extract_semantic_quotation(mock_ocr)
    assert res is not None
    assert len(res["items"]) == 1
    item = res["items"][0]
    assert "Coriolis" in item["item_description"]
    assert item["quantity"] == 2.0
    assert item["unit"].lower() in ("nos", "no")
    assert item["unit_rate"] == 100000.0
    assert item["line_amount"] == 200000.0
    assert not res["extraction_metadata"]["requires_review"]


def test_semantic_column_mapping_vendor_b():
    """Vendor B: Description | Nos | Unit Price | Total Value"""
    mock_ocr = {
        "full_text": "Vendor: V J Industries\nQuote Ref: VJ-2026-99\nDate: 15.03.2026",
        "pages": [{"page_number": 1, "text": "V J Industries VJ-2026-99"}],
        "tables": [
            {
                "page": 1,
                "table_index": 0,
                "headers": ["Description", "Nos", "Unit Price", "Total Value"],
                "rows": [
                    ["Hydrogen Cylinder Cascade 150 Bar", "4", "25,000.00", "100,000.00"]
                ]
            }
        ]
    }
    res = AiSemanticExtractor.extract_semantic_quotation(mock_ocr)
    assert len(res["items"]) == 1
    item = res["items"][0]
    assert "Hydrogen" in item["item_description"]
    # 'Nos' must be disambiguated as quantity since it multiplies with Unit Price to give Total Value
    assert item["quantity"] == 4.0
    assert item["unit_rate"] == 25000.0
    assert item["line_amount"] == 100000.0


def test_semantic_column_mapping_vendor_c():
    """Vendor C: Material Particulars | Quantity | Price/Unit | Net Amount"""
    mock_ocr = {
        "full_text": "Vendor: Rotork Controls\nQuote Ref: RC-2026-888\nDate: 20.01.2026",
        "pages": [{"page_number": 1, "text": "Rotork Controls RC-2026-888"}],
        "tables": [
            {
                "page": 1,
                "table_index": 0,
                "headers": ["Material Particulars", "Quantity", "Price/Unit", "Net Amount"],
                "rows": [
                    ["Electric Actuator IQ35", "5", "80,000.00", "400,000.00"]
                ]
            }
        ]
    }
    res = AiSemanticExtractor.extract_semantic_quotation(mock_ocr)
    assert len(res["items"]) == 1
    item = res["items"][0]
    assert "Actuator" in item["item_description"]
    assert item["quantity"] == 5.0
    assert item["unit_rate"] == 80000.0
    assert item["line_amount"] == 400000.0


def test_ambiguity_disambiguation_nos_as_uom():
    """When both 'Qty' and 'Nos' exist in headers, 'Nos' is UOM."""
    mock_ocr = {
        "full_text": "Vendor: Test Supplier\nQuote: Q-123\nDate: 01.01.2026",
        "tables": [
            {
                "page": 1,
                "headers": ["Item", "Qty", "Nos", "Rate", "Amount"],
                "rows": [
                    ["Pressure Transmitter", "10", "Nos", "5,000.00", "50,000.00"]
                ]
            }
        ]
    }
    res = AiSemanticExtractor.extract_semantic_quotation(mock_ocr)
    assert len(res["items"]) == 1
    item = res["items"][0]
    assert item["quantity"] == 10.0
    assert item["unit"].lower() == "nos"
    assert item["unit_rate"] == 5000.0
    assert item["line_amount"] == 50000.0


def test_multiline_description_healing():
    """Wrapped multiline descriptions without new serial number are healed into one item."""
    mock_ocr = {
        "full_text": "Vendor: Endress+Hauser\nQuote: EH-999\nDate: 01.02.2026",
        "tables": [
            {
                "page": 1,
                "headers": ["Sr No", "Description", "Qty", "Rate", "Amount"],
                "rows": [
                    ["1", "Electromagnetic Flowmeter Promag W 400", "1", "120,000.00", "120,000.00"],
                    ["", "with IP68 Submersible Sensor and HART output", "", "", ""],
                    ["", "Calibration Certificate included", "", "", ""],
                    ["2", "Vortex Flowmeter Prowirl F 200", "2", "60,000.00", "120,000.00"],
                ]
            }
        ]
    }
    res = AiSemanticExtractor.extract_semantic_quotation(mock_ocr)
    assert len(res["items"]) == 2
    item1 = res["items"][0]
    assert "Promag" in item1["item_description"]
    assert "IP68 Submersible" in item1["item_description"]
    assert "Calibration Certificate" in item1["item_description"]
    assert item1["quantity"] == 1.0

    item2 = res["items"][1]
    assert "Prowirl" in item2["item_description"]
    assert item2["quantity"] == 2.0


def test_mathematical_validation_and_variance_flagging():
    """Verify that intentional mathematical discrepancies trigger review flag."""
    mock_ocr = {
        "full_text": "Vendor: Discrepant Vendor\nQuote: BAD-001\nDate: 01.01.2026\nSubtotal: 100000.00\nGrand Total: 150000.00",
        "tables": [
            {
                "page": 1,
                "headers": ["Item", "Description", "Qty", "Rate", "Amount"],
                "rows": [
                    # 5 * 10,000 = 50,000, but printed is 80,000! Discrepancy!
                    ["1", "Faulty Sensor", "5", "10,000.00", "80,000.00"]
                ]
            }
        ]
    }
    res = AiSemanticExtractor.extract_semantic_quotation(mock_ocr)
    assert res["extraction_metadata"]["requires_review"] is True
    assert len(res["extraction_metadata"]["review_reasons"]) > 0
    assert any("differs from Qty" in r for r in res["extraction_metadata"]["review_reasons"])


def test_standardized_schema_keys():
    """Verify full standardized JSON schema compliance."""
    mock_ocr = {
        "full_text": "Vendor: V J Industries\nQuote Ref: VJ-001\nDate: 29.08.2026\nSubtotal: 50000.00\nTotal GST: 9000.00\nGrand Total: 59000.00",
        "tables": [
            {
                "page": 1,
                "headers": ["Sr No", "Description", "Qty", "Rate", "Amount"],
                "rows": [["1", "Control Valve", "1", "50,000.00", "50,000.00"]]
            }
        ]
    }
    res = AiSemanticExtractor.extract_semantic_quotation(mock_ocr)
    assert "vendor_details" in res
    assert "quotation_details" in res
    assert "items" in res
    assert "summary" in res
    assert "extraction_metadata" in res

    # Vendor details keys
    vd = res["vendor_details"]
    assert "vendor_name" in vd
    assert "vendor_address" in vd
    assert "gst_number" in vd
    assert "contact_details" in vd

    # Summary keys
    s = res["summary"]
    assert "subtotal" in s
    assert "total_discount" in s
    assert "total_taxable_amount" in s
    assert "total_gst" in s
    assert "grand_total" in s


def test_extraction_feedback_submission_and_persistence(client: TestClient, db_session: Session, admin_token: str):
    """Test user correction feedback submission and persistence in DB."""
    # Create test document
    doc = Document(
        original_filename="sample_quote.pdf",
        storage_path="/tmp/sample_quote.pdf",
        checksum_sha256="dummy_sha256_hash_12345",
        page_count=1,
        processing_status="needs_review",
        overall_confidence=0.88,
        semantic_data={
            "vendor_details": {"vendor_name": "Old Vendor", "gst_number": "27AAACE5283C1ZV"},
            "quotation_details": {"quotation_number": "QTN-001"},
            "items": [],
            "summary": {"grand_total": 10000.0},
            "extraction_metadata": {"requires_review": True, "review_reasons": ["Test review"]},
        }
    )
    db_session.add(doc)
    db_session.commit()
    db_session.refresh(doc)

    auth_headers = {"Authorization": f"Bearer {admin_token}"}

    # 1. Test modern route POST /api/v1/documents/{doc_id}/feedback
    resp = client.post(
        f"/api/v1/documents/{doc.id}/feedback",
        headers=auth_headers,
        json={
            "field_name": "vendor_details.vendor_name",
            "original_value": "Old Vendor",
            "corrected_value": "V J Industries",
            "source_page": 1,
            "confidence_score": 1.0,
            "review_reason": "User corrected ambiguous vendor name",
        }
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["status"] == "success"
    assert data["corrected_value"] == "V J Industries"

    # Verify record in ExtractionFeedback table
    fb = db_session.query(ExtractionFeedback).filter(ExtractionFeedback.document_id == doc.id).first()
    assert fb is not None
    assert fb.field_name == "vendor_details.vendor_name"
    assert fb.original_value == "Old Vendor"
    assert fb.corrected_value == "V J Industries"

    # Verify document semantic_data was updated in-memory
    db_session.refresh(doc)
    assert doc.semantic_data["vendor_details"]["vendor_name"] == "V J Industries"

    # 2. Test legacy route POST /api/ocr/documents/{doc_id}/feedback
    resp_legacy = client.post(
        f"/api/ocr/documents/{doc.id}/feedback",
        headers=auth_headers,
        json={
            "field_name": "contact_email",
            "original_value": "info@company.com",
            "corrected_value": "nisha.patil@vjindustries.com",
            "review_reason": "Updated personal contact email",
        }
    )
    assert resp_legacy.status_code == 200
    assert resp_legacy.json()["ok"] is True


def test_pdf_link_and_vendor_email_detection():
    """Verify that vendor email embedded in PDF hyperlink annotations is accurately detected and preferred over buyer emails."""
    mock_ocr_with_links = {
        "full_text": (
            "Quotation Ref: VJ/2026-27/NP/053 Date: 29-08-2026\n"
            "ChemDist Process Solutions Pvt. Ltd.\n"
            "Kind Att. – Miss. Khushabu Badhe\n"
            "Email – khushabu.badhe@jnkchemdist.com\n"
            "V J Industries\n"
            "E-4, Maurya Garden, Kothrud, Pune-411038\n"
            "Mobile: +91 8007842121\n"
            "GSTIN: 27ATXPK9175A1Z5\n"
        ),
        "pages": [
            {
                "page_number": 1,
                "text": "V J Industries Quotation\nKind Att. – Miss. Khushabu Badhe\nEmail – khushabu.badhe@jnkchemdist.com",
                "link_emails": ["sales@vj-industries.com"],
            }
        ],
        "tables": [],
        "document_emails": ["sales@vj-industries.com"],
    }
    res = AiSemanticExtractor.extract_semantic_quotation(mock_ocr_with_links)
    assert res is not None
    vendor_det = res.get("vendor_details") or {}
    contact_det = vendor_det.get("contact_details") or {}

    # Must accurately assign vendor email from link_emails, NOT client email khushabu.badhe@jnkchemdist.com
    assert contact_det.get("email") == "sales@vj-industries.com"

    # If physical sample PDF exists on disk, test end-to-end ExtractionCoordinator
    sample_pdf = "Quote-053 (ChemDist Process Solutions Pvt. Ltd.).pdf"
    if os.path.exists(sample_pdf):
        from app.services.pdf_extraction.coordinator import ExtractionCoordinator
        coord_res = ExtractionCoordinator.extract_document(sample_pdf)
        assert coord_res.get("contact_email") == "sales@vj-industries.com"
        assert coord_res.get("vendor") == "V J Industries"
        assert coord_res.get("candidate_fields", {}).get("contact_email", {}).get("value") == "sales@vj-industries.com"

