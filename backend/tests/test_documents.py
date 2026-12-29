"""
Tests for document ingestion, PDF text processing, candidate field extraction,
duplicate detection, and review approval transactions.
"""
import io
import pytest
import pymupdf as fitz
from app.services.pdf_extraction_service import PdfExtractionService
from app.services.duplicate_detection_service import DuplicateDetectionService


def create_sample_pdf_bytes(text_content: str) -> bytes:
    """Helper to create a sample in-memory PDF with known text."""
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 72), text_content, fontsize=11)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def test_candidate_field_extraction_patterns():
    """Verify regex patterns correctly detect quotation reference, date, and prices."""
    sample_text = """
    EMERSON PROCESS MANAGEMENT INDIA PVT LTD
    Quotation Ref: QTN-EMR-2026-9812
    Date: 12-04-2026
    Currency: INR
    Item Tag: FV-201
    Model: Fisher ET-6
    Total Price: 185,000.00
    Delivery: 8 to 10 Weeks
    Payment Terms: 100% Against Delivery
    """
    fields = PdfExtractionService._extract_candidate_fields(sample_text, [{"text": sample_text}])
    assert fields["quotation_number"]["value"] == "QTN-EMR-2026-9812"
    assert fields["currency"]["value"] == "INR"
    assert fields["tag_number"]["value"] == "FV-201"
    assert fields["total_price"]["value"] == "185000.00"
    assert fields["delivery_period"]["value"] == "8 to 10 Weeks"


def test_batch_upload_and_approval_workflow(client, admin_token):
    """
    Test uploading a batch containing a sample PDF, retrieving candidate fields,
    and approving the document to transactionally create permanent quotation records.
    """
    pdf_content = """
    ROTORK CONTROLS INDIA
    Quotation No: QTN-ROT-2026-4421
    Date: 2026-05-10
    Item Tag: MOV-102
    Model: IQ3-Pro
    Total: INR 95000.00
    Delivery: 6 Weeks
    Payment: 30 Days Net
    """
    pdf_bytes = create_sample_pdf_bytes(pdf_content)

    # 1. Upload batch
    upload_res = client.post(
        "/api/v1/documents/batches",
        files=[("files", ("rotork_quote.pdf", pdf_bytes, "application/pdf"))],
        data={"notes": "Test Batch Import"},
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert upload_res.status_code == 201
    batch_data = upload_res.json()
    batch_id = batch_data["batch_id"]

    # 2. Retrieve extracted records
    records_res = client.get(
        f"/api/v1/documents/batches/{batch_id}/records",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert records_res.status_code == 200
    records = records_res.json()
    assert len(records) == 1
    doc_id = records[0]["id"]
    assert records[0]["status"] == "review_pending"

    # 3. Approve document
    approve_res = client.post(
        f"/api/v1/documents/documents/{doc_id}/approve",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert approve_res.status_code == 200
    appr_data = approve_res.json()
    assert "quotation_id" in appr_data
    created_quote_id = appr_data["quotation_id"]

    # 4. Verify quotation is committed in DB
    quote_res = client.get(
        f"/api/v1/quotations/{created_quote_id}",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert quote_res.status_code == 200
    assert "ROT-2026-4421" in quote_res.json()["quotation_number"]
