"""
Abstract Base Extraction Engine for QIN PDF Extraction Platform.
"""
from abc import ABC, abstractmethod
from typing import Dict, Any, List, Optional


class BaseEngine(ABC):
    """Abstract base class for all PDF and OCR extraction engines."""

    engine_id: str = "base"
    name: str = "Base Engine"
    description: str = "Base extraction engine"
    capabilities: List[str] = []

    def __init__(self, use_gpu: bool = False):
        self.use_gpu = use_gpu

    @abstractmethod
    def is_available(self) -> bool:
        """Check whether runtime dependencies for this engine are met."""
        pass

    @abstractmethod
    def extract(self, pdf_path: str, **kwargs) -> Dict[str, Any]:
        """
        Execute document extraction on the given PDF path.

        Returns standard engine result dictionary:
            - engine: str (identifying engine name)
            - page_count: int
            - full_text: str
            - markdown_text: str
            - pages: List[Dict[str, Any]]
            - tables: List[Dict[str, Any]]
            - confidence: float
            - is_digital: bool
            - metadata: Dict[str, Any]
        """
        pass
