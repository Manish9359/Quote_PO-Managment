"""
Pluggable LLM Adapter for AI Semantic Extraction.
Supports Local Ollama, vLLM, OpenAI-compatible APIs, and Google Gemini
to cross-check or extract ambiguous document layouts when configured.
Falls back safely to local extraction if no model or network is available.
"""
import json
import logging
from typing import Dict, Any, Optional
import httpx

from app.core.config import settings

logger = logging.getLogger("LlmSemanticAdapter")


class LlmSemanticAdapter:
    """Invokes LLM for semantic extraction and ambiguity resolution when configured."""

    PROMPT_TEMPLATE = """You are an expert procurement and quotation extraction AI.
Analyze the following vendor quotation document text and extract the exact commercial structure.

Requirements:
1. Vendor details: vendor_name, vendor_address, gst_number, contact_details (contact_person, email, phone)
2. Quotation details: quotation_number, quotation_date, validity, currency, payment_terms, delivery_terms
3. Line items: serial_number, item_code, item_description, hsn_code, quantity, unit, unit_rate, discount_percentage, discount_amount, taxable_amount, gst_percentage, line_amount
4. Summary: subtotal, total_discount, total_taxable_amount, total_gst, round_off, grand_total

Respond ONLY with valid JSON adhering to this schema:
{{
  "vendor_details": {{ "vendor_name": null, "vendor_address": null, "gst_number": null, "contact_details": null }},
  "quotation_details": {{ "quotation_number": null, "quotation_date": null, "validity": null, "reference_number": null, "currency": "INR", "payment_terms": null, "delivery_terms": null }},
  "items": [
    {{
      "serial_number": 1,
      "item_code": null,
      "item_description": "...",
      "hsn_code": null,
      "quantity": 1.0,
      "unit": "Nos",
      "unit_rate": 0.0,
      "discount_percentage": null,
      "discount_amount": null,
      "taxable_amount": null,
      "gst_percentage": null,
      "cgst_amount": null,
      "sgst_amount": null,
      "igst_amount": null,
      "line_amount": 0.0
    }}
  ],
  "summary": {{ "subtotal": null, "total_discount": null, "total_taxable_amount": null, "total_gst": null, "round_off": null, "grand_total": null }}
}}

Document Text:
{document_text}
"""

    @classmethod
    def query_llm(cls, document_text: str, timeout: float = 15.0) -> Optional[Dict[str, Any]]:
        """
        Query configured LLM provider.
        Returns parsed JSON or None if unavailable/failed.
        """
        provider = getattr(settings, "LLM_PROVIDER", "none").lower()
        if provider in ("none", "local"):
            return None

        prompt = cls.PROMPT_TEMPLATE.format(document_text=document_text[:6000])

        try:
            if provider == "ollama" or (provider == "auto" and not getattr(settings, "LLM_API_KEY", None)):
                # Query local Ollama instance
                url = f"{getattr(settings, 'LLM_BASE_URL', 'http://localhost:11434/v1').rstrip('/')}/chat/completions"
                payload = {
                    "model": getattr(settings, "LLM_MODEL", "llama3.2"),
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.1,
                    "response_format": {"type": "json_object"},
                }
                with httpx.Client(timeout=timeout) as client:
                    resp = client.post(url, json=payload)
                    if resp.status_code == 200:
                        content = resp.json()["choices"][0]["message"]["content"]
                        return json.loads(content)

            elif provider in ("openai", "gemini") and getattr(settings, "LLM_API_KEY", None):
                api_key = settings.LLM_API_KEY
                url = "https://api.openai.com/v1/chat/completions"
                headers = {"Authorization": f"Bearer {api_key}"}
                payload = {
                    "model": getattr(settings, "LLM_MODEL", "gpt-4o-mini"),
                    "messages": [{"role": "user", "content": prompt}],
                    "temperature": 0.1,
                    "response_format": {"type": "json_object"},
                }
                with httpx.Client(timeout=timeout) as client:
                    resp = client.post(url, headers=headers, json=payload)
                    if resp.status_code == 200:
                        content = resp.json()["choices"][0]["message"]["content"]
                        return json.loads(content)

        except Exception as e:
            logger.debug(f"LLM semantic query skipped or failed: {e}")

        return None
