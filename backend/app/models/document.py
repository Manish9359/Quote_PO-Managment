"""
Document and OCR storage database models.
Supports batch uploads, page OCR extraction, confidence scoring, and review states.
"""
from datetime import datetime, timezone
from decimal import Decimal
from typing import Optional, List, Dict, Any
from sqlalchemy import String, Numeric, Text, ForeignKey, Float, Integer, Boolean, DateTime, JSON, inspect, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base, TimestampMixin, UUIDMixin, SafeJSON


class DocumentBatch(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "document_batches"

    batch_name: Mapped[str] = mapped_column(String(255), nullable=False)
    created_by_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="processing", nullable=False)
    total_files: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    processed_files: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    documents: Mapped[List["Document"]] = relationship("Document", back_populates="batch", cascade="all, delete-orphan")


class Document(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "documents"

    batch_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("document_batches.id", ondelete="SET NULL"), nullable=True)
    uploaded_by_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_path: Mapped[str] = mapped_column(String(512), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    checksum_sha256: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    page_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    ocr_performed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    processing_status: Mapped[str] = mapped_column(String(50), default="uploaded", index=True, nullable=False)  # uploaded, processing, review_pending, approved, rejected, failed
    overall_confidence: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    raw_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    approved_by_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    approved_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    semantic_data: Mapped[Optional[Dict[str, Any]]] = mapped_column(SafeJSON, nullable=True)

    batch: Mapped[Optional["DocumentBatch"]] = relationship("DocumentBatch", back_populates="documents")
    extracted_fields: Mapped[List["OcrExtractedField"]] = relationship("OcrExtractedField", back_populates="document", cascade="all, delete-orphan")
    line_items: Mapped[List["OcrLineItem"]] = relationship("OcrLineItem", back_populates="document", cascade="all, delete-orphan")
    feedbacks: Mapped[List["ExtractionFeedback"]] = relationship("ExtractionFeedback", back_populates="document", cascade="all, delete-orphan")

    # Compatibility properties
    @property
    def filename(self) -> str:
        return self.original_filename

    @property
    def status(self) -> str:
        return self.processing_status


class OcrExtractedField(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "ocr_extracted_fields"

    document_id: Mapped[str] = mapped_column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    field_name: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    extracted_value: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    corrected_value: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    source_page: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    document: Mapped["Document"] = relationship("Document", back_populates="extracted_fields")


class OcrLineItem(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "ocr_line_items"

    document_id: Mapped[str] = mapped_column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    item_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    description: Mapped[str] = mapped_column(String(500), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    total_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)

    document: Mapped["Document"] = relationship("Document", back_populates="line_items")


class ExtractionFeedback(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "extraction_feedbacks"

    document_id: Mapped[str] = mapped_column(String(36), ForeignKey("documents.id", ondelete="CASCADE"), index=True, nullable=False)
    field_name: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    original_value: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    corrected_value: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source_page: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    user_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    review_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    document: Mapped["Document"] = relationship("Document", back_populates="feedbacks")


def migrate_document_tables(engine):
    """Ensure document tables have semantic_data column and extraction_feedbacks table."""
    with engine.connect() as conn:
        inspector = inspect(engine)
        if "documents" in inspector.get_table_names():
            doc_cols = {col["name"] for col in inspector.get_columns("documents")}
            if "semantic_data" not in doc_cols:
                try:
                    conn.execute(text("ALTER TABLE documents ADD COLUMN semantic_data TEXT"))
                    conn.commit()
                except Exception:
                    pass
        Base.metadata.create_all(bind=engine)
