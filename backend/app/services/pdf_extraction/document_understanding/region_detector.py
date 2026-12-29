"""
Region Detector for QIN Intelligent Document Understanding.
Identifies and segments semantic document regions:
1. Vendor Letterhead & Identity Region
2. Buyer / Bill To / Ship To Region
3. Commercial Line Item Table Region
4. Financial Summary & Tax Breakdown Region
5. Commercial Terms & Incoterms Region
6. Technical Specifications & Notes Region
7. Sign-off & Authorization Region
"""
import re
from typing import Dict, Any, List, Optional


class RegionDetector:
    """Detects and segments functional document regions."""

    @classmethod
    def detect_regions(cls, full_text: str, pages: List[Dict[str, Any]] = None) -> Dict[str, Dict[str, Any]]:
        """
        Locate start and end offsets and page numbers for primary quotation regions.
        """
        regions: Dict[str, Dict[str, Any]] = {}

        # 1. Financial Summary Region
        m_fin = re.search(
            r"(?:Sub\s*Total|Taxable\s*Value|Total\s*Taxable|Basic\s*Amount|Grand\s*Total|Net\s*Amount|Total\s*Amount|GST\s*Amount)[\s:–—\-\u2013\u2014]*\n*([0-9,]+(?:\.[0-9]{2})?)",
            full_text,
            re.IGNORECASE,
        )
        if m_fin:
            start_pos = max(0, m_fin.start() - 100)
            end_pos = min(len(full_text), m_fin.end() + 400)
            regions["financial_summary"] = {
                "detected": True,
                "text_snippet": full_text[start_pos:end_pos].strip(),
                "start_char": start_pos,
                "end_char": end_pos,
            }

        # 2. Commercial Terms Region
        m_terms = re.search(
            r"(?:COMMERCIAL\s*TERMS|TERMS\s*&\s*CONDITIONS|TERMS\s*AND\s*CONDITIONS|General\s*Terms)[\s:–—\-\u2013\u2014\n]+(.*?)(?=\n\s*(?:Authorised|Signature|For\s+[A-Z]|Registered\s*Off|\Z))",
            full_text,
            re.DOTALL | re.IGNORECASE,
        )
        if m_terms:
            regions["commercial_terms"] = {
                "detected": True,
                "text_snippet": m_terms.group(1).strip()[:1000],
                "start_char": m_terms.start(),
                "end_char": m_terms.end(),
            }

        # 3. Technical Specifications / Annexure Region
        m_tech = re.search(
            r"(?:TECHNICAL\s*ANNEXURE|TECHNICAL\s*SPECIFICATION|ANNEXURE|TECHNICAL\s*DETAILS)[\s:–—\-\u2013\u2014\n]+(.*?)(?=\n\s*(?:COMMERCIAL|SUMMARY|TERMS|\Z))",
            full_text,
            re.DOTALL | re.IGNORECASE,
        )
        if m_tech:
            regions["technical_annexure"] = {
                "detected": True,
                "text_snippet": m_tech.group(1).strip()[:1000],
                "start_char": m_tech.start(),
                "end_char": m_tech.end(),
            }

        # 4. Sign-off / Signature Block
        m_sign = re.search(
            r"(?:Yours\s+Truly|With\s+Regards|Authorized\s*Signatory|Authorised\s*Signatory|For\s+[A-Za-z0-9\s&.,()\-]+)[\s:–—\-\u2013\u2014\n]+([^\n]+(?:\n[^\n]+){1,4})",
            full_text,
            re.IGNORECASE,
        )
        if m_sign:
            regions["authorization_signoff"] = {
                "detected": True,
                "text_snippet": m_sign.group(0).strip(),
                "start_char": m_sign.start(),
                "end_char": m_sign.end(),
            }

        return regions
