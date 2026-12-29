"""
Quotation, Vendor, Line Item, and Technical Specification database models.
"""
from datetime import datetime, date
from decimal import Decimal
from typing import Optional, List, Dict, Any
from sqlalchemy import String, Numeric, Text, ForeignKey, JSON, Integer, Boolean, Date, Float, inspect, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base, TimestampMixin, UUIDMixin, SafeJSON


class Vendor(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "vendors"

    name: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    company_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    short_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(100), default="Instrumentation", nullable=True)
    address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    city: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    state: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    country: Mapped[Optional[str]] = mapped_column(String(100), default="India", nullable=True)
    postal_code: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    gstin: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    pan: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    website: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    # Contact Details
    contact_person: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    contact_phone: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    contact_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    alternate_contact: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    alternate_phone: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    alternate_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    # Commercial & Performance terms
    payment_terms: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    delivery_lead_time: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    rating: Mapped[Optional[float]] = mapped_column(Float, default=4.5, nullable=True)
    quality_rating: Mapped[Optional[float]] = mapped_column(Float, default=4.5, nullable=True)
    delivery_rating: Mapped[Optional[float]] = mapped_column(Float, default=4.5, nullable=True)
    pricing_rating: Mapped[Optional[float]] = mapped_column(Float, default=4.5, nullable=True)
    commercial_rating: Mapped[Optional[float]] = mapped_column(Float, default=4.5, nullable=True)
    vendor_status: Mapped[str] = mapped_column(String(50), default="ACTIVE", nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    custom_fields: Mapped[Optional[Dict[str, Any]]] = mapped_column(SafeJSON, nullable=True)

    quotations: Mapped[List["Quotation"]] = relationship("Quotation", back_populates="vendor")
    purchase_orders: Mapped[List["PurchaseOrder"]] = relationship("PurchaseOrder", back_populates="vendor", cascade="all, delete-orphan")
    documents: Mapped[List["VendorDocument"]] = relationship("VendorDocument", back_populates="vendor", cascade="all, delete-orphan")


class VendorDocument(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "vendor_documents"

    vendor_id: Mapped[str] = mapped_column(String(36), ForeignKey("vendors.id", ondelete="CASCADE"), index=True, nullable=False)
    document_name: Mapped[str] = mapped_column(String(255), nullable=False)
    document_type: Mapped[str] = mapped_column(String(100), default="Agreement", nullable=False)  # Quotation, Invoice, Agreement, PO, ISO Cert, Catalog, Other
    file_path: Mapped[str] = mapped_column(String(512), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    uploaded_by: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    vendor: Mapped["Vendor"] = relationship("Vendor", back_populates="documents")


class PurchaseOrder(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "purchase_orders"

    po_number: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    vendor_id: Mapped[str] = mapped_column(String(36), ForeignKey("vendors.id", ondelete="CASCADE"), index=True, nullable=False)
    quotation_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("quotations.id", ondelete="SET NULL"), nullable=True)
    po_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    delivery_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    currency: Mapped[str] = mapped_column(String(10), default="INR", nullable=False)
    total_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), default=0.0, nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="ISSUED", nullable=False)  # ISSUED, IN_TRANSIT, DELIVERED, CANCELLED
    payment_status: Mapped[str] = mapped_column(String(50), default="PENDING", nullable=False)  # PENDING, PARTIAL, PAID
    items_summary: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    custom_fields: Mapped[Optional[Dict[str, Any]]] = mapped_column(SafeJSON, nullable=True)

    vendor: Mapped["Vendor"] = relationship("Vendor", back_populates="purchase_orders")
    quotation: Mapped[Optional["Quotation"]] = relationship("Quotation")


def migrate_vendor_tables(engine):
    """
    Ensure vendors table has all required columns and auxiliary tables exist.
    """
    with engine.connect() as conn:
        inspector = inspect(engine)
        if "vendors" in inspector.get_table_names():
            existing_cols = {col["name"] for col in inspector.get_columns("vendors")}
            columns_to_add = [
                ("company_name", "VARCHAR(255)"),
                ("category", "VARCHAR(100) DEFAULT 'Instrumentation'"),
                ("address", "TEXT"),
                ("city", "VARCHAR(100)"),
                ("state", "VARCHAR(100)"),
                ("postal_code", "VARCHAR(50)"),
                ("gstin", "VARCHAR(50)"),
                ("pan", "VARCHAR(50)"),
                ("website", "VARCHAR(255)"),
                ("contact_person", "VARCHAR(255)"),
                ("contact_phone", "VARCHAR(100)"),
                ("alternate_contact", "VARCHAR(255)"),
                ("alternate_phone", "VARCHAR(100)"),
                ("alternate_email", "VARCHAR(255)"),
                ("payment_terms", "VARCHAR(255)"),
                ("delivery_lead_time", "VARCHAR(100)"),
                ("rating", "FLOAT DEFAULT 4.5"),
                ("quality_rating", "FLOAT DEFAULT 4.5"),
                ("delivery_rating", "FLOAT DEFAULT 4.5"),
                ("pricing_rating", "FLOAT DEFAULT 4.5"),
                ("commercial_rating", "FLOAT DEFAULT 4.5"),
                ("vendor_status", "VARCHAR(50) DEFAULT 'ACTIVE'"),
                ("custom_fields", "TEXT"),
            ]
            for col_name, col_type in columns_to_add:
                if col_name not in existing_cols:
                    try:
                        conn.execute(text(f"ALTER TABLE vendors ADD COLUMN {col_name} {col_type}"))
                        conn.commit()
                    except Exception:
                        pass

        if "quotations" in inspector.get_table_names():
            q_cols = {col["name"] for col in inspector.get_columns("quotations")}
            for col_name, col_type in [("so_number", "VARCHAR(100)"), ("po_number", "VARCHAR(100)")]:
                if col_name not in q_cols:
                    try:
                        conn.execute(text(f"ALTER TABLE quotations ADD COLUMN {col_name} {col_type}"))
                        conn.commit()
                    except Exception:
                        pass

        if "quotation_line_items" in inspector.get_table_names():
            qli_cols = {col["name"] for col in inspector.get_columns("quotation_line_items")}
            for col_name, col_type in [("so_number", "VARCHAR(100)"), ("po_number", "VARCHAR(100)")]:
                if col_name not in qli_cols:
                    try:
                        conn.execute(text(f"ALTER TABLE quotation_line_items ADD COLUMN {col_name} {col_type}"))
                        conn.commit()
                    except Exception:
                        pass

        if "purchase_orders" in inspector.get_table_names():
            po_cols = {col["name"] for col in inspector.get_columns("purchase_orders")}
            for col_name, col_type in [("so_number", "VARCHAR(100)")]:
                if col_name not in po_cols:
                    try:
                        conn.execute(text(f"ALTER TABLE purchase_orders ADD COLUMN {col_name} {col_type}"))
                        conn.commit()
                    except Exception:
                        pass
        Base.metadata.create_all(bind=engine)



class Quotation(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "quotations"

    quotation_number: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    vendor_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("vendors.id", ondelete="SET NULL"), nullable=True)
    quotation_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    currency: Mapped[str] = mapped_column(String(10), default="INR", nullable=False)
    unit_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    total_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    instrument_type: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    model_number: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    lead_time_weeks: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    payment_terms: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    incoterms: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    warranty_months: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="APPROVED", nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    document_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)

    custom_fields: Mapped[Optional[Dict[str, Any]]] = mapped_column(SafeJSON, nullable=True)

    # Relationships
    vendor: Mapped[Optional["Vendor"]] = relationship("Vendor", back_populates="quotations")
    line_items: Mapped[List["QuotationLineItem"]] = relationship(
        "QuotationLineItem", back_populates="quotation", cascade="all, delete-orphan"
    )
    specifications: Mapped[List["TechnicalSpecification"]] = relationship(
        "TechnicalSpecification", back_populates="quotation", cascade="all, delete-orphan"
    )

    # Synonyms for legacy field compatibility
    @property
    def quote_ref(self) -> str:
        return self.quotation_number

    @quote_ref.setter
    def quote_ref(self, val: str):
        self.quotation_number = val

    @property
    def price_inr(self) -> Optional[Decimal]:
        return self.unit_price


class QuotationLineItem(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "quotation_line_items"

    quotation_id: Mapped[str] = mapped_column(String(36), ForeignKey("quotations.id", ondelete="CASCADE"), nullable=False)
    item_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    description: Mapped[str] = mapped_column(String(500), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    unit_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    total_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    model_number: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    # Explicit legacy attributes from database.json
    quote_ref: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    quote_date: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    instrument_type: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    technology: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    make: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    model: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    size: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    protocol: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    ex_approval: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    process_range: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    price_inr: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    vendor_discount: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    analysis_group: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    analysis_key: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    custom_attributes: Mapped[Optional[Dict[str, Any]]] = mapped_column(SafeJSON, nullable=True)

    quotation: Mapped["Quotation"] = relationship("Quotation", back_populates="line_items")


class TechnicalSpecification(Base, UUIDMixin, TimestampMixin):
    __tablename__ = "technical_specifications"

    quotation_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("quotations.id", ondelete="CASCADE"), nullable=True)
    line_item_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    tag_number: Mapped[Optional[str]] = mapped_column(String(100), index=True, nullable=True)
    service_description: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    line_size: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    pressure_rating: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    body_material: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    trim_material: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    end_connection: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    actuator_type: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    positioner_type: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    flow_coefficient_cv: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    design_standard: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    fluid_state: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    operating_temp_min: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    operating_temp_max: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    operating_pressure: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    # Additional engineering attributes from analysis_db.json
    analysis_group: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    analysis_key: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    source_sheet: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    source_row: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    quote_ref: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    make: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    model_technical: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    rating_class: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    line_no_equipment: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    fluid: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    ball_material: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    stem_material: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    seat_material: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    extended_stem: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    actuator_model: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    sov: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    limit_switch: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    afr: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    assembly: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    quantity: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), default=1, nullable=True)
    unit_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    total_price: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    quotation: Mapped[Optional["Quotation"]] = relationship("Quotation", back_populates="specifications")

    # Synonyms for legacy field compatibility
    @property
    def tag_no(self) -> Optional[str]:
        return self.tag_number

    @tag_no.setter
    def tag_no(self, val: Optional[str]):
        self.tag_number = val

    @property
    def service(self) -> Optional[str]:
        return self.service_description

    @service.setter
    def service(self, val: Optional[str]):
        self.service_description = val
