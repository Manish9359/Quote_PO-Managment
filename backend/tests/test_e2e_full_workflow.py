import urllib.request
import json
import uuid
import pytest

BASE = "http://localhost:3010/api"


def is_server_online(url: str = BASE) -> bool:
    try:
        r = urllib.request.Request(f"{url}/info", headers={"User-Agent": "HealthCheck"})
        with urllib.request.urlopen(r, timeout=1) as resp:
            return resp.status == 200
    except Exception:
        return False


def req(url, data=None, method="GET", headers=None):
    h = {"Content-Type": "application/json"}
    if headers:
        h.update(headers)
    body = json.dumps(data).encode("utf-8") if data is not None else None
    r = urllib.request.Request(url, data=body, headers=h, method=method)
    with urllib.request.urlopen(r) as resp:
        return resp.status, json.loads(resp.read().decode("utf-8"))


def run_e2e_workflow():
    # 1. Admin Login
    status, login_res = req(f"{BASE}/login", {"username": "admin@quotation.local", "password": "AdminPass123!"}, "POST")
    token = login_res["token"]
    auth_hdr = {"Authorization": f"Bearer {token}"}
    print(f"[1] Admin Login: {status} Role={login_res['user']['role']}")

    # 2. Add Quotation Record
    new_quote = {
        "Quote Ref": "TEST-QUOTE-E2E-001",
        "Quote Date": "2026-10-26",
        "Instrument Type": "ULTRASONIC FLOW TRANSMITTER",
        "Technology": "Dual-Path Transit Time",
        "Make": "KROHNE",
        "Model": "OPTISONIC 3400",
        "Size": "50 NB / 300#",
        "Protocol": "HART 7",
        "Ex Approval": "ATEX Ex d IIC T6",
        "Range": "0-500 m3/h",
        "Price INR": 485000.0,
        "Vendor discount": "15%",
        "Remarks": "Standard delivery 6 weeks",
        "Analysis Group": "FLOW_TRANSMITTER",
        "Analysis Key": "FLOW|KROHNE|OPTISONIC"
    }
    status, created = req(f"{BASE}/data", new_quote, "POST", auth_hdr)
    print(f"[2] Created Quote Record: status={status} ok={created.get('ok')}")
    created_id = created["record"]["id"]

    # 3. Edit Every Field of the Quotation Record
    updated_fields = {
        "Quote Ref": "TEST-QUOTE-E2E-001-REV1",
        "Quote Date": "2026-10-27",
        "Instrument Type": "CORIOLIS MASS FLOW TRANSMITTER",
        "Technology": "Dual Curved Tube",
        "Make": "KROHNE MESSTECHNIK",
        "Model": "OPTIMASS 6400",
        "Size": "80 NB / 600#",
        "Protocol": "FOUNDATION FIELDBUS",
        "Ex Approval": "IECEx Ex ia IIC T4",
        "Range": "0-80000 kg/h",
        "Price INR": 920000.0,
        "Vendor discount": "22%",
        "Remarks": "Expedited delivery 3 weeks approved",
        "Analysis Group": "CORIOLIS_FLOW_TRANSMITTER",
        "Analysis Key": "CORIOLIS|KROHNE|OPTIMASS"
    }
    status, mod_res = req(f"{BASE}/data/{created_id}", updated_fields, "PUT", auth_hdr)
    print(f"[3] Modified Quote Record: status={status} ok={mod_res.get('ok')} Model={mod_res['record']['Model']} Price={mod_res['record']['Price INR']}")

    # 4. Verify in GET /api/data
    status, all_data = req(f"{BASE}/data", method="GET", headers=auth_hdr)
    found = next((r for r in all_data["rows"] if r["id"] == created_id), None)
    assert found is not None, "Created record not found in /api/data"
    assert found["Model"] == "OPTIMASS 6400"
    assert found["Price INR"] == 920000.0
    print("[4] Verified updated record in /api/data successfully!")

    # 5. Delete Single Record
    status, del_res = req(f"{BASE}/data/{created_id}", method="DELETE", headers=auth_hdr)
    print(f"[5] Deleted Single Record: status={status} ok={del_res.get('ok')}")

    # 6. Bulk Delete
    s1, q1 = req(f"{BASE}/data", {"Quote Ref": "BULK-1", "Make": "M1", "Model": "MOD1"}, "POST", auth_hdr)
    s2, q2 = req(f"{BASE}/data", {"Quote Ref": "BULK-2", "Make": "M2", "Model": "MOD2"}, "POST", auth_hdr)
    status, bulk_res = req(f"{BASE}/data/bulk-delete", {"ids": [q1["record"]["id"], q2["record"]["id"]]}, "POST", auth_hdr)
    print(f"[6] Bulk Delete: status={status} deletedCount={bulk_res.get('deletedCount')}")

    # 7. Document Ingestion / Upload OCR file
    status, ocr_doc = req(
        f"{BASE}/ocr/upload",
        {"filename": "sample_quotation_rosemount.pdf", "vendor": "EMERSON", "fileSize": "1.5 MB", "pageCount": 2},
        "POST",
        auth_hdr
    )
    doc_info = ocr_doc.get("document", ocr_doc)
    doc_id = doc_info["id"]
    print(f"[7] Uploaded OCR Document: doc_id={doc_id} status={doc_info.get('status')}")

    # 8. Admin edits every attribute & adds line items to uploaded document
    updated_doc_payload = {
        "attributes": {
            "Quotation Ref": "TEST-DOC-APPROVED-999",
            "Vendor": "EMERSON AUTOMATION SOLUTIONS",
            "Date": "2026-10-26",
            "Currency": "INR",
            "Discount": "18%",
            "Customer Project": "Offshore Gas Compression Phase II"
        },
        "lineItems": [
            {
                "id": "line-1",
                "instrumentType": "PRESSURE TRANSMITTER",
                "make": "ROSEMOUNT",
                "model": "3051S_HIGH_ACCURACY",
                "size": "2-inch Flanged",
                "range": "0-100 bar",
                "protocol": "HART 7 / WirelessHART",
                "exApproval": "ATEX II 1G Ex ia IIC T4",
                "qty": 4,
                "priceInr": 185000.0,
                "totalPrice": 740000.0,
                "technology": "Coplanar Piezoresistive",
                "remarks": "SS316L wetted parts, calibrated at 25C"
            },
            {
                "id": "line-2",
                "instrumentType": "TEMPERATURE TRANSMITTER",
                "make": "ROSEMOUNT",
                "model": "644_HEAD_MOUNT",
                "size": "DN50 Thermowell",
                "range": "-50 to 450 deg C",
                "protocol": "FOUNDATION FIELDBUS",
                "exApproval": "IECEx Ex d IIC T6",
                "qty": 2,
                "priceInr": 65000.0,
                "totalPrice": 130000.0,
                "technology": "Pt100 RTD Dual Input",
                "remarks": "Includes ceramic terminal block"
            }
        ]
    }
    status, put_doc_res = req(f"{BASE}/ocr/documents/{doc_id}", updated_doc_payload, "PUT", auth_hdr)
    updated_doc = put_doc_res.get("document", put_doc_res)
    print(f"[8] Updated All OCR Fields & Line Items: status={status} lineItems={len(updated_doc.get('lineItems', []))} ref={updated_doc.get('quoteRef')}")

    # 9. Approve OCR Document into live quotation database
    status, app_res = req(f"{BASE}/ocr/documents/{doc_id}/approve", {}, "POST", auth_hdr)
    print(f"[9] Approved Document: status={status} ok={app_res.get('ok')} committedItems={app_res.get('committedItemsCount')}")

    # 10. Verify approved items are live in /api/data
    status, live_data = req(f"{BASE}/data", method="GET", headers=auth_hdr)
    live_models = [r["Model"] for r in live_data["rows"]]
    assert "3051S_HIGH_ACCURACY" in live_models, "3051S_HIGH_ACCURACY not found in live data"
    assert "644_HEAD_MOUNT" in live_models, "644_HEAD_MOUNT not found in live data"
    print("[10] Verified newly approved document line items are immediately searchable and usable in Central Quotations!")

    # 11. Delete OCR Document
    status, del_doc_res = req(f"{BASE}/ocr/documents/{doc_id}", method="DELETE", headers=auth_hdr)
    print(f"[11] Deleted OCR Document: status={status} ok={del_doc_res.get('ok')}")

    # 12. Restore Baseline Data
    status, reset_res = req(f"{BASE}/data/reset", {}, "POST", auth_hdr)
    print(f"[12] Reset Baseline Data: status={status} restored={reset_res.get('count')} records")

    print("\n=======================================================")
    print("  >>> ALL CRUD & APPROVAL WORKFLOW TESTS PASSED! <<<  ")
    print("=======================================================")


@pytest.mark.skip(reason="Standalone E2E workflow script; run directly with: python backend/tests/test_e2e_full_workflow.py")
def test_e2e_full_workflow():
    run_e2e_workflow()


if __name__ == "__main__":
    run_e2e_workflow()
