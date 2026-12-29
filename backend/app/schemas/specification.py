from typing import Optional, List, Dict, Any
from datetime import datetime
from pydantic import BaseModel, Field


class SpecificationResponse(BaseModel):
    id: str
    quotation_id: Optional[str] = None
    tag_number: Optional[str] = None
    service_description: Optional[str] = None
    line_size: Optional[str] = None
    pressure_rating: Optional[str] = None
    body_material: Optional[str] = None
    trim_material: Optional[str] = None
    end_connection: Optional[str] = None
    actuator_type: Optional[str] = None
    positioner_type: Optional[str] = None
    flow_coefficient_cv: Optional[str] = None
    design_standard: Optional[str] = None
    fluid_state: Optional[str] = None
    operating_temp_min: Optional[str] = None
    operating_temp_max: Optional[str] = None
    operating_pressure: Optional[str] = None
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class SpecificationUpdateRequest(BaseModel):
    tag_number: Optional[str] = None
    service_description: Optional[str] = None
    line_size: Optional[str] = None
    pressure_rating: Optional[str] = None
    body_material: Optional[str] = None
    trim_material: Optional[str] = None
    end_connection: Optional[str] = None
    actuator_type: Optional[str] = None
    positioner_type: Optional[str] = None
    flow_coefficient_cv: Optional[str] = None
    design_standard: Optional[str] = None
    fluid_state: Optional[str] = None
    operating_temp_min: Optional[str] = None
    operating_temp_max: Optional[str] = None
    operating_pressure: Optional[str] = None


# Legacy compatibility schemas
class SpecificationRecordSchema(BaseModel):
    analysis_group: str = Field(..., alias="Analysis Group")
    analysis_key: str = Field(..., alias="Analysis Key")
    source_sheet: Optional[str] = Field(None, alias="Source Sheet")
    source_row: Optional[int] = Field(None, alias="Source Row")
    quote_ref: Optional[str] = Field(None, alias="Quote Ref")
    tag_no: Optional[str] = Field(None, alias="Tag No.")
    instrument_valve_type: Optional[str] = Field(None, alias="Instrument / Valve Type")
    make: Optional[str] = Field(None, alias="Make")
    model_technical: Optional[str] = Field(None, alias="Model / Technical")
    size: Optional[str] = Field(None, alias="Size")
    rating_class: Optional[str] = Field(None, alias="Rating / Class")
    service: Optional[str] = Field(None, alias="Service")
    line_no_equipment: Optional[str] = Field(None, alias="Line No. / Equipment")
    fluid: Optional[str] = Field(None, alias="Fluid")
    fluid_state: Optional[str] = Field(None, alias="Fluid State")
    flow_range: Optional[str] = Field(None, alias="Flow / Range")
    operating_pressure: Optional[str] = Field(None, alias="Operating Pressure")
    design_pressure: Optional[str] = Field(None, alias="Design Pressure")
    operating_temperature: Optional[str] = Field(None, alias="Operating Temperature")
    design_temperature: Optional[str] = Field(None, alias="Design Temperature")
    fail_position: Optional[str] = Field(None, alias="Fail Position")
    end_connection: Optional[str] = Field(None, alias="End Connection")
    body_material: Optional[str] = Field(None, alias="Body Material")
    ball_material: Optional[str] = Field(None, alias="Ball Material")
    stem_material: Optional[str] = Field(None, alias="Stem Material")
    seat_material: Optional[str] = Field(None, alias="Seat Material")
    extended_stem: Optional[str] = Field(None, alias="Extended Stem")
    actuator_model: Optional[str] = Field(None, alias="Actuator Model")
    sov: Optional[str] = Field(None, alias="SOV")
    limit_switch: Optional[str] = Field(None, alias="Limit Switch")
    afr: Optional[str] = Field(None, alias="AFR")
    assembly: Optional[str] = Field(None, alias="Assembly")
    protocol: Optional[str] = Field(None, alias="Protocol")
    ex_approval: Optional[str] = Field(None, alias="Ex Approval")
    unit_price: Optional[float] = Field(None, alias="Unit Price")
    qty: Optional[float] = Field(1, alias="Qty")
    total_price: Optional[float] = Field(None, alias="Total Price")
    remarks: Optional[str] = Field(None, alias="Remarks")

    model_config = {
        "populate_by_name": True,
        "from_attributes": True,
    }


class SpecificationListResponse(BaseModel):
    rows: List[Dict[str, Any]]
    total: int
