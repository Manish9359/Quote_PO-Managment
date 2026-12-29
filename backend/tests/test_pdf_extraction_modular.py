"""
Comprehensive Unit and Integration Tests for QIN Multi-Engine PDF Extraction System.
Tests Document Understanding, Dynamic Tables, Semantic Mapping,
Financial Validation, Specification Validation, Confidence Scoring, and Consensus.
"""

import os
import tempfile
import pytest
import fitz  # PyMuPDF

from app.services.pdf_extraction.document_understanding.document_classifier import (
    DocumentClassifier,
)
from app.services.pdf_extraction.document_understanding.table_detector import (
    TableDetector,
)
from app.services.pdf_extraction.document_understanding.reading_order import (
    ReadingOrderSorter,
)
from app.services.pdf_extraction.semantic.header_matcher import HeaderMatcher
from app.services.pdf_extraction.semantic.field_mapper import FieldMapper
from app.services.pdf_extraction.semantic.entity_extractor import EntityExtractor
from app.services.pdf_extraction.semantic.quotation_schema_mapper import (
    QuotationSchemaMapper,
)
from app.services.pdf_extraction.validation.financial_validator import (
    FinancialValidator,
)
from app.services.pdf_extraction.validation.specification_validator import (
    SpecificationValidator,
)
from app.services.pdf_extraction.validation.confidence_manager import (
    ConfidenceManager,
)
from app.services.pdf_extraction.router import EngineRouter
from app.services.pdf_extraction.consensus import ConsensusEngine
from app.services.pdf_extraction.coordinator import ExtractionCoordinator


# ============================================================================
# 1. DOCUMENT CLASSIFIER TESTS
# ============================================================================

def test_document_classifier_quotation():
    sample_text = """
    COMMERCIAL QUOTATION
    Quotation No: QTN-2025-0891
    Date: 15-Jan-2025
    Validity: 30 Days
    Vendor: Flow Control Solutions Pvt Ltd
    We are pleased to quote our best rates for the following items:
    """
    res = DocumentClassifier.classify_document(sample_text)
    assert res["is_quote"] is True
    assert res["transaction_direction"] == "INCOMING_VENDOR_QUOTE"

    direction = DocumentClassifier.detect_transaction_direction(sample_text)
    assert direction == "INCOMING_VENDOR_QUOTE"


def test_document_classifier_purchase_order():
    sample_text = """
    PURCHASE ORDER
    PO Number: 4500129840
    Date: 20-Feb-2025
    Please supply the following materials as per terms and conditions:
    ChemDist Membrane Systems Pvt Ltd
    Plot No. J-174/1, MIDC Bhosari, Pune
    """
    res = DocumentClassifier.classify_document(sample_text)
    assert res["is_po"] is True
    assert res["transaction_direction"] == "OUTGOING_CLIENT_PO"

    direction = DocumentClassifier.detect_transaction_direction(sample_text)
    assert direction == "OUTGOING_CLIENT_PO"


# ============================================================================
# 2. DYNAMIC TABLE & HEADER MATCHER TESTS (VENDOR INDEPENDENCE)
# ============================================================================

def test_header_matcher_heterogeneous_vendor_layouts():
    """
    Verifies that completely different vendor column naming schemes
    all map reliably to the canonical QIN schema.
    """
    # Vendor A (Standard English: Item | Description | Qty | Rate | Amount)
    assert HeaderMatcher.match_column_role("Item") == "item_number"
    assert HeaderMatcher.match_column_role("Description") == "description"
    assert HeaderMatcher.match_column_role("Qty") == "quantity"
    assert HeaderMatcher.match_column_role("Rate") == "unit_price"
    assert HeaderMatcher.match_column_role("Amount") == "line_total"

    # Vendor B (Indian Enterprise / CPWD: Sr. No. | Material Details | Nos. | Unit Price | Total Value)
    assert HeaderMatcher.match_column_role("Sr. No.") == "item_number"
    assert HeaderMatcher.match_column_role("Material Details") == "description"
    assert HeaderMatcher.match_column_role("Nos.") == "quantity"
    assert HeaderMatcher.match_column_role("Unit Price") == "unit_price"
    assert HeaderMatcher.match_column_role("Total Value") == "line_total"

    # Vendor C (European / SAP Pos format: Position | Product | Order Quantity | Basic Rate | Net Amount)
    assert HeaderMatcher.match_column_role("Position") == "item_number"
    assert HeaderMatcher.match_column_role("Product") == "description"
    assert HeaderMatcher.match_column_role("Order Quantity") == "quantity"
    assert HeaderMatcher.match_column_role("Basic Rate") == "unit_price"
    assert HeaderMatcher.match_column_role("Net Amount") == "line_total"

    # Vendor D (American / Industrial Parts: Line No. | Part Number | Specification | QTY | Extended Price)
    assert HeaderMatcher.match_column_role("Line No.") == "item_number"
    assert HeaderMatcher.match_column_role("Part Number") == "model"
    assert HeaderMatcher.match_column_role("Specification") == "description"
    assert HeaderMatcher.match_column_role("QTY") == "quantity"
    assert HeaderMatcher.match_column_role("Extended Price") == "line_total"


def test_table_detector_pipe_and_space_delimited():
    raw_text = (
        "| Pos | Description | Qty | Rate | Amount |\n"
        "| 1 | SS316 Ball Valve 2 inch 150# | 4 | 12500.00 | 50000.00 |\n"
        "| 2 | Coriolis Mass Flow Meter | 1 | 350000.00 | 350000.00 |\n"
    )
    rows = TableDetector.extract_text_rows(raw_text)
    assert len(rows) >= 2
    assert "1" in rows[1][0]
    assert "Ball Valve" in rows[1][1]


# ============================================================================
# 3. FINANCIAL VALIDATOR TESTS
# ============================================================================

def test_financial_validator_math_consistency():
    items = [
        {"item_no": "1", "quantity": 2, "unit_price": 50000.0, "line_total": 100000.0},
        {"item_no": "2", "quantity": 1, "unit_price": 80000.0, "line_total": 80000.0},
    ]
    val_res = FinancialValidator.validate_financials(
        line_items=items,
        subtotal=180000.0,
        tax_total=32400.0,
        grand_total=212400.0,
    )
    assert val_res["is_math_verified"] is True
    assert len(val_res["warnings"]) == 0
    assert val_res["status"] == "VERIFIED_EXACT_MATCH"


def test_financial_validator_flags_mismatch_without_silent_overwrite():
    # Vendor printed 100000 total instead of 2 * 60000 = 120000
    items = [
        {"item_number": "1", "quantity": 2, "unit_price": 60000.0, "total_price": 100000.0},
    ]
    val_res = FinancialValidator.validate_financials(
        line_items=items,
        subtotal=100000.0,
        grand_total=118000.0,
    )
    assert val_res["status"] == "VARIANCE_NOTED"
    assert len(val_res["item_variances"]) >= 1
    assert any("differs from Qty x Rate" in w for w in val_res["warnings"])


# ============================================================================
# 4. ENGINEERING SPECIFICATION VALIDATOR TESTS
# ============================================================================

def test_specification_validator_valve_and_instruments():
    description = (
        "Endress+Hauser Coriolis Flow Meter Promass 83F50, "
        "DN50 2 inch, Class 300#, Body SS316L, Flanged End Connection, "
        "Output 4-20 mA HART, ATEX II 2G Ex d IIC T6"
    )
    specs = SpecificationValidator.extract_specs_from_text(description)
    param_dict = {s["parameter_name"]: s["parameter_value"] for s in specs}

    assert "Instrument Type" in param_dict
    assert param_dict["Instrument Type"] == "Coriolis Flow Meter"
    assert "Line Size" in param_dict
    assert "Pressure Rating" in param_dict
    assert "Body Material" in param_dict
    assert "Communication Protocol" in param_dict
    assert "Applicable Standard" in param_dict


# ============================================================================
# 5. CONFIDENCE MANAGER TESTS
# ============================================================================

def test_confidence_manager_multi_dimensional():
    scores = ConfidenceManager.evaluate_quality(
        text_data={"word_count": 600, "page_count": 2, "ocr_used": False},
        table_data={"items_count": 5, "headers_matched": True, "rates_filled": True},
        financial_data={"is_math_verified": True, "status": "VERIFIED_EXACT_MATCH"},
        technical_data={"specs_count": 8},
    )
    assert "text_quality_score" in scores
    assert "table_quality_score" in scores
    assert "financial_quality_score" in scores
    assert "technical_quality_score" in scores
    assert "overall_score" in scores
    assert scores["overall_score"] >= 90.0
    assert scores["is_high_quality"] is True
    assert scores["requires_review"] is False


# ============================================================================
# 6. ENGINE ROUTER TESTS
# ============================================================================

def test_engine_router_decision():
    # Digital document with high text density -> PyMuPDF or Docling
    selected_digital = EngineRouter.select_engine(
        requested_mode="auto",
        doc_analysis={"is_predominantly_digital": True, "total_images": 0, "page_count": 12},
        available_engines={"pymupdf": True, "docling": True, "paddle": True, "hybrid": True},
    )
    assert selected_digital == "pymupdf"

    # Scanned document with low text density -> Paddle or Hybrid
    selected_scanned = EngineRouter.select_engine(
        requested_mode="auto",
        doc_analysis={"is_predominantly_digital": False, "total_images": 2, "page_count": 1},
        available_engines={"pymupdf": True, "docling": False, "paddle": True, "hybrid": True},
    )
    assert selected_scanned in ("paddle", "hybrid")


# ============================================================================
# 7. CANONICAL SCHEMA MAPPER & PROVENANCE TESTS
# ============================================================================

def test_quotation_schema_mapper():
    raw_items = [
        {
            "item_number": 1,
            "description": "Rosemount 3051CD Differential Pressure Transmitter, Range 0-100 bar, 4-20mA HART",
            "quantity": 3,
            "unit_price": 75000.0,
            "total_price": 225000.0,
            "page": 1,
            "size": "Nos",
        }
    ]
    raw_header = {
        "quotation_number": "EMR-2025-4412",
        "date": "2025-02-18",
        "vendor_name": "Emerson Process Management",
        "buyer_name": "ChemDist Membrane Systems Pvt Ltd",
    }
    raw_summary = {
        "subtotal": 225000.0,
        "tax_total": 40500.0,
        "grand_total": 265500.0,
        "currency": "INR",
    }

    canonical = QuotationSchemaMapper.to_canonical_schema(
        document_id="test-doc-001",
        filename="Emerson_Quotation.pdf",
        header_data=raw_header,
        items=raw_items,
        financial_summary=raw_summary,
        selected_engine="auto_consensus",
    )

    assert canonical["document"]["document_id"] == "test-doc-001"
    assert canonical["quotation"]["quotation_number"] == "EMR-2025-4412"
    assert canonical["vendor"]["vendor_name"] == "Emerson Process Management"
    assert canonical["buyer"]["buyer_name"] == "ChemDist Membrane Systems Pvt Ltd"
    assert len(canonical["items"]) == 1
    assert canonical["items"][0]["quantity"] == 3
    assert canonical["provenance"]["selected_engine"] == "auto_consensus"


# ============================================================================
# 8. END-TO-END EXTRACTION COORDINATOR TEST (SYNTHETIC DIGITAL PDF)
# ============================================================================

def test_coordinator_extracts_synthetic_pdf():
    """
    Creates a synthetic PDF quotation in memory using PyMuPDF and tests the
    ExtractionCoordinator end-to-end execution.
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)

    # Insert quotation text
    text = (
        "QUOTATION\n"
        "Vendor: Forbes Marshall Pvt Ltd\n"
        "Quotation Ref: FM/2025/1109\n"
        "Date: 10-Jan-2025\n"
        "Client: ChemDist Process Solutions\n\n"
        "Item | Description | Qty | Rate | Amount\n"
        "1 | Steam Trap Spirax Sarco 1 inch 150# | 5 | 8000.00 | 40000.00\n"
        "2 | Vortex Flow Meter DN80 Class 300# | 2 | 120000.00 | 240000.00\n\n"
        "Subtotal: INR 280000.00\n"
        "GST 18%: INR 50400.00\n"
        "Grand Total: INR 330400.00\n"
    )
    page.insert_text((50, 70), text, fontsize=11)

    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp_file:
        tmp_path = tmp_file.name

    try:
        doc.save(tmp_path)
        doc.close()

        # Run extraction using ExtractionCoordinator with pymupdf engine
        result = ExtractionCoordinator.extract_document(
            filepath=tmp_path,
            engine="pymupdf",
        )

        assert "canonical_document" in result
        canonical = result["canonical_document"]

        # Check canonical schema elements
        assert canonical["document"]["filename"] != ""
        assert len(result["line_items"]) >= 1

        # Check financial validation
        assert "financial_validation" in result
        assert "quality_evaluation" in result
        assert result["quality_evaluation"]["financial_quality_score"] > 60.0

    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
