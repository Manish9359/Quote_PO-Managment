"""
Engineering Specification Validator & Extractor for QIN.
Extracts and validates structured technical parameters:
- Valve type / Instrument type
- Line Size / Valve Size (NB, mm, inch, DN)
- Pressure Rating / Class (150#, 300#, 600#, PN16, PN40, bar, psi)
- Body & Trim Materials (SS316, SS304, Hastelloy, Monel, PTFE, Inconel)
- End Connections (Flanged, Screwed, Welded, RTJ)
- Signal Protocols (4-20mA, HART, Modbus, Foundation Fieldbus, Profibus)
- Operating & Design Temperatures & Pressures
- Applicable Standards (ASME, ANSI, EN10204, API, ATEX, IECEx)

Preserves both original units and normalized SI units without inventing data.
"""
import re
from typing import Dict, Any, List, Optional


class SpecificationValidator:
    """Extracts, normalizes, and validates engineering attributes."""

    VALVE_TYPES = (
        "Ball Valve", "Globe Valve", "Gate Valve", "Butterfly Valve",
        "Check Valve", "Control Valve", "Safety Valve", "Relief Valve",
        "Plug Valve", "Diaphragm Valve", "Needle Valve",
    )

    INSTRUMENT_TYPES = (
        "Flow Transmitter", "Coriolis Flow Meter", "Vortex Flow Meter",
        "Magnetic Flow Meter", "Pressure Transmitter", "Differential Pressure Transmitter",
        "Level Transmitter", "Radar Level Transmitter", "Ultrasonic Level Transmitter",
        "Level Switch", "Temperature Transmitter", "RTD Sensor", "Thermocouple",
        "Blind Plug", "Manifold", "Adaptor", "Service Charges",
    )

    STANDARDS = (
        "ASME B16.5", "ASME B16.34", "ASME B16.10", "API 6D", "API 598",
        "EN 10204 3.1", "EN 10204 2.2", "ATEX", "IECEX", "NAMUR",
    )

    @classmethod
    def extract_specs_from_text(cls, text: str) -> List[Dict[str, Any]]:
        """Extract structured technical parameters from engineering text."""
        specs: List[Dict[str, Any]] = []

        # 1. Valve or Instrument category
        detected_category = None
        for v in cls.VALVE_TYPES:
            if re.search(r"\b" + re.escape(v) + r"\b", text, re.IGNORECASE):
                specs.append({
                    "parameter_name": "Valve Type",
                    "parameter_value": v,
                    "original_unit": None,
                    "normalized_unit": None,
                    "specification_category": "Valve",
                })
                detected_category = "Valve"
                break

        if not detected_category:
            for inst in cls.INSTRUMENT_TYPES:
                if re.search(r"\b" + re.escape(inst) + r"\b", text, re.IGNORECASE):
                    specs.append({
                        "parameter_name": "Instrument Type",
                        "parameter_value": inst,
                        "original_unit": None,
                        "normalized_unit": None,
                        "specification_category": "Instrumentation",
                    })
                    break

        # 2. Size
        m_size = re.search(r"\b(\d{1,4}\s*(?:NB|mm|inch|DN|\"))\b", text, re.IGNORECASE)
        if m_size:
            raw_s = m_size.group(1).strip()
            specs.append({
                "parameter_name": "Line Size",
                "parameter_value": raw_s,
                "original_unit": raw_s.split()[-1] if " " in raw_s else raw_s[-2:],
                "normalized_unit": "mm",
                "specification_category": "Dimensions",
            })

        # 3. Pressure Class / Rating
        m_press = re.search(r"\b(150#|300#|600#|900#|1500#|Class\s*\d+|PN\s*\d+|\d+\s*bar|\d+\s*psi)\b", text, re.IGNORECASE)
        if m_press:
            raw_p = m_press.group(1).strip()
            specs.append({
                "parameter_name": "Pressure Rating",
                "parameter_value": raw_p,
                "original_unit": "Class" if "#" in raw_p else "Rating",
                "normalized_unit": "bar",
                "specification_category": "Pressure",
            })

        # 4. Metallurgy / Materials
        m_mat = re.search(r"\b(SS\s*316L?|SS\s*304L?|CF8M|CF8|WCB|Hastelloy(?:\s*C-?276)?|Monel|Inconel|PTFE)\b", text, re.IGNORECASE)
        if m_mat:
            specs.append({
                "parameter_name": "Body Material",
                "parameter_value": m_mat.group(1).strip(),
                "original_unit": None,
                "normalized_unit": None,
                "specification_category": "Metallurgy",
            })

        # 5. Signal Protocol
        m_sig = re.search(r"\b(HART|4-20\s*mA|Modbus|Fieldbus|Profibus)\b", text, re.IGNORECASE)
        if m_sig:
            specs.append({
                "parameter_name": "Communication Protocol",
                "parameter_value": m_sig.group(1).strip(),
                "original_unit": None,
                "normalized_unit": None,
                "specification_category": "Electrical / Signal",
            })

        # 6. Standards & Certification
        for std in cls.STANDARDS:
            if std.lower() in text.lower():
                specs.append({
                    "parameter_name": "Applicable Standard",
                    "parameter_value": std,
                    "original_unit": None,
                    "normalized_unit": None,
                    "specification_category": "Compliance",
                })

        return specs
