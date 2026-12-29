"""
Entity Extractor for QIN Intelligent Quotation Intelligence.
Disambiguates Vendor (Supplier) vs Buyer (Client) entities,
extracts GSTINs, corporate addresses, contact persons, email addresses,
phone numbers, and links to verified DB vendors.
"""
import re
import os
import sqlite3
import logging
from typing import Dict, Any, List, Optional, Tuple

logger = logging.getLogger("EntityExtractor")


class EntityExtractor:
    """Disambiguates and extracts corporate entities from unstructured document text."""

    CLIENT_KEYWORDS = (
        "chemdist", "jnk chemdist", "chem dist", "chemdist process solutions",
        "jnk chemdist technologies", "plot no. j-174/1", "midc bhosari",
    )

    CLIENT_GSTINS = (
        "27AAHCC4876E1ZH",  # ChemDist Process Solutions Pvt Ltd (Bhosari)
        "27AAHCJ0181D1ZU",  # JNK Chemdist Technologies Private Limited
        "27AAIFC4233D1ZT",  # ChemDist Bhosari Plant
    )

    CLIENT_EMAILS = ("chemdist.in", "jnkchemdist.com")

    KNOWN_OEM_MAKERS = (
        "Endress+Hauser", "Endress + Hauser", "Emerson", "Micro Motion", "Rosemount",
        "Yokogawa", "ABB", "Honeywell", "Siemens", "Forbes Marshall", "WIKA",
        "Vega", "Krohne", "Schneider Electric", "Rockwell Automation", "Spirax Sarco",
    )

    @classmethod
    def get_db_vendors(cls) -> List[Dict[str, Any]]:
        """Query active and preferred vendors from qin.db to anchor entity resolution."""
        try:
            db_candidates = [
                os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), "qin.db"),
                os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), "backend", "qin.db"),
                "backend/qin.db",
                "qin.db",
            ]
            db_path = next((p for p in db_candidates if os.path.exists(p)), None)
            if db_path:
                conn = sqlite3.connect(db_path)
                cur = conn.cursor()
                cur.execute(
                    "SELECT name, gstin, short_code, contact_person, contact_email, contact_phone "
                    "FROM vendors WHERE UPPER(vendor_status) IN ('ACTIVE', 'PREFERRED') OR vendor_status IS NULL;"
                )
                rows = cur.fetchall()
                conn.close()
                return [
                    {
                        "name": r[0],
                        "gstin": r[1],
                        "short_code": r[2],
                        "contact_person": r[3],
                        "email": r[4],
                        "phone": r[5]
                    }
                    for r in rows
                ]
        except Exception as e:
            logger.warning(f"Failed to query vendors from db: {e}")
        return []

    @classmethod
    def resolve_buyer(cls, full_text: str, filename: str = "", is_po: bool = False) -> Dict[str, Any]:
        """Disambiguate Buyer entity. The internal client is always ChemDist / JNK Chemdist."""
        buyer_name = "ChemDist Process Solutions Pvt. Ltd."
        gstin = "27AAHCC4876E1ZH"
        contact_person = "Ganesh Ingole"
        contact_email = "ganesh.ingole@chemdist.in"

        if "JNK Chemdist" in full_text or "JNK Chemdist" in filename:
            buyer_name = "JNK Chemdist Technologies Private Limited"
            gstin = "27AAHCJ0181D1ZU"
            contact_email = "ganesh.ingole@jnkchemdist.com"
        elif "ChemDist Process Solutions" in full_text or "chemdist" in filename.lower():
            buyer_name = "ChemDist Process Solutions Pvt. Ltd."
            gstin = "27AAHCC4876E1ZH"

        m_mail = re.search(r"([A-Za-z0-9._%+-]+@(?:chemdist\.in|jnkchemdist\.com))", full_text, re.IGNORECASE)
        if m_mail:
            contact_email = m_mail.group(1).strip()
            user_part = contact_email.split("@")[0].replace(".", " ").title()
            contact_person = user_part

        return {
            "name": buyer_name,
            "gstin": gstin,
            "contact_person": contact_person,
            "contact_email": contact_email,
            "address": "Plot No. J-174/1, MIDC Road, Bhosari, Pune - 411026",
        }

    @classmethod
    def resolve_vendor(
        cls,
        full_text: str,
        p1_text: str = "",
        filename: str = "",
        db_vendors: List[Dict[str, Any]] = None,
        is_po: bool = False,
    ) -> Tuple[Dict[str, Any], str]:
        """Extract vendor name, GSTIN, and contact details with database reconciliation."""
        db_vendors = db_vendors or cls.get_db_vendors()
        vendor_name = None
        gstin = None
        contact_person = None
        contact_email = None
        contact_phone = None
        resolution_notes = ""

        # Collect GSTINs excluding internal ChemDist numbers
        doc_gstins = re.findall(r"\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b", full_text)
        vendor_candidate_gstins = [g for g in doc_gstins if g not in cls.CLIENT_GSTINS]

        # Priority 1: Check Supplier Details block in Purchase Order
        if is_po:
            m_supp = re.search(r"Supplier Details[\s:.-]*\n+([^\n]+(?:\n[^\n]+){1,5})", full_text, re.IGNORECASE)
            if m_supp:
                lines = [l.strip() for l in m_supp.group(1).splitlines() if l.strip()]
                for sl in lines:
                    sl_low = sl.lower()
                    if not any(bk in sl_low for bk in cls.CLIENT_KEYWORDS) and len(sl) > 3:
                        if not re.search(r"\broad\b|\bstreet\b|\bpune\b|\bindia\b|\bgstin\b|\bpan\b", sl_low):
                            vendor_name = sl
                            resolution_notes = f"Identified from PO Supplier Details: '{vendor_name}'"
                            break

            # ChemDist PO Vendor Block
            m_cd_vnd = re.search(r"Vendor\s*\n+Shipped\s*From\s*\n+([A-Za-z0-9\s&.,()\-]+)", p1_text, re.IGNORECASE)
            if m_cd_vnd:
                cand = m_cd_vnd.group(1).strip()
                if len(cand) > 3 and not any(bk in cand.lower() for bk in cls.CLIENT_KEYWORDS):
                    vendor_name = cand
                    resolution_notes = f"Identified from ChemDist PO Vendor header: '{vendor_name}'"

            # ChemDist PO Contact Person
            m_cd_cnt = re.search(r"([A-Za-z\s.]+)\n+Contact\s*Person", p1_text, re.IGNORECASE)
            if m_cd_cnt:
                c_cand = m_cd_cnt.group(1).strip().splitlines()[-1].strip()
                if c_cand and len(c_cand) > 2 and not any(w in c_cand.lower() for w in ("printed by", "sap", "email", "@")):
                    contact_person = c_cand

            m_cd_ph = re.search(r"Contact\s*No\.?\s*\n+([0-9,\-]+)", p1_text, re.IGNORECASE)
            if m_cd_ph:
                contact_phone = m_cd_ph.group(1).strip()

        # Priority 2: Check candidate GSTINs against registered DB vendors
        if not vendor_name and vendor_candidate_gstins:
            for g in vendor_candidate_gstins:
                for dv in db_vendors:
                    if dv.get("gstin") and dv["gstin"].strip().upper() == g.upper():
                        vendor_name = dv["name"]
                        gstin = g
                        contact_person = contact_person or dv.get("contact_person")
                        contact_email = contact_email or dv.get("email")
                        contact_phone = contact_phone or dv.get("phone")
                        resolution_notes = f"Verified from Database via matching GSTIN '{g}': {vendor_name}"
                        break
                if vendor_name:
                    break

        # Priority 3: Check Known OEM Makers
        if not vendor_name:
            for maker in cls.KNOWN_OEM_MAKERS:
                if re.search(r"\b" + re.escape(maker) + r"\b", full_text, re.IGNORECASE):
                    vendor_name = maker
                    resolution_notes = f"Identified recognized OEM maker: {vendor_name}"
                    break

        # Priority 4: Closing sign-off block "Yours truly / For <Vendor>"
        if not vendor_name:
            m_sign = re.search(
                r"(?:Your'?s\s+(?:Truly|Faithfully|Sincerely)|With\s+Regards)[\s,]*\n+(?:[Ff]or\s+)?([A-Za-z0-9\s&.,()\-]{3,60}?)(?:\.|\n|\Z)",
                full_text,
                re.IGNORECASE,
            )
            if m_sign:
                cand = m_sign.group(1).strip()
                if not any(bk in cand.lower() for bk in cls.CLIENT_KEYWORDS) and len(cand) >= 4:
                    vendor_name = cand
                    resolution_notes = f"Extracted from closing sign-off block: 'For {vendor_name}'"

        # Fallbacks
        if not vendor_name:
            vendor_name = "V J Industries" if "VJ" in filename else "Vendor / Supplier"
            resolution_notes = "Assigned fallback vendor"

        if not gstin and "Endress" in vendor_name:
            gstin = "27AAACE5283C1ZV"
        elif not gstin and vendor_candidate_gstins:
            gstin = vendor_candidate_gstins[0]

        # Extract email with semantic priority:
        # 1. Look for email explicitly tagged with Email: / Contact Email:
        # 2. Look for email matching contact_person's name
        # 3. Filter out generic client and system emails, prefer named over info@
        if not contact_email:
            labeled_mail = re.search(
                r"(?:Email|E-mail|Mail|Contact\s*Email|Email\s*ID)[\s:.-]*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})",
                p1_text or full_text,
                re.IGNORECASE
            )
            if labeled_mail and not any(ce in labeled_mail.group(1).lower() for ce in cls.CLIENT_EMAILS):
                contact_email = labeled_mail.group(1).strip()

        if not contact_email:
            m_mailto = re.search(r"mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})", full_text, re.IGNORECASE)
            if m_mailto and not any(ce in m_mailto.group(1).lower() for ce in cls.CLIENT_EMAILS):
                contact_email = m_mailto.group(1).strip()

        if not contact_email:
            all_emails = re.findall(r"([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})", p1_text or full_text)
            valid_emails = [e.strip() for e in all_emails if not any(ce in e.lower() for ce in cls.CLIENT_EMAILS)]
            if valid_emails:
                # If contact person is known, check if any email matches their first/last name
                if contact_person:
                    person_parts = [p.lower() for p in contact_person.split() if len(p) > 2]
                    named_match = next((e for e in valid_emails if any(p in e.lower() for p in person_parts)), None)
                    if named_match:
                        contact_email = named_match

                # If still not chosen, prefer non-generic emails over info@ / support@
                if not contact_email:
                    non_generic = [e for e in valid_emails if not re.match(r"^(?:info|contact|support|help|sales|admin|mail)@", e, re.IGNORECASE)]
                    contact_email = non_generic[0] if non_generic else valid_emails[0]

        if not contact_person:
            m_sign_person = re.search(
                r"(?:Yours\s+Truly|With\s+Regards|Thanking\s+You)[\s,]*\n+(?:(?:For|for)\s+[A-Za-z0-9\s&.,()\-]+\.?\s*\n+)?([A-Za-z\s.]{3,35})(?:\s*\(Mobile|\n|\Z)",
                full_text,
                re.IGNORECASE
            )
            if m_sign_person:
                cand_p = m_sign_person.group(1).strip()
                if cand_p and len(cand_p) > 2 and not any(w in cand_p.lower() for w in ("chemdist", "jnk", "email", "@", "purchase", "order", "authorized", "signatory")):
                    contact_person = cand_p

        if not contact_phone:
            m_ph = re.search(r"(?:Mob(?:ile)?|Phone|Tel|Contact\s*No)[\s:.-]*\n*([+\d\s\-]{10,16})", full_text, re.IGNORECASE)
            if m_ph:
                contact_phone = m_ph.group(1).strip()

        return {
            "name": vendor_name,
            "gstin": gstin or "",
            "contact_person": contact_person or "",
            "contact_email": contact_email or "",
            "contact_phone": contact_phone or "",
        }, resolution_notes
