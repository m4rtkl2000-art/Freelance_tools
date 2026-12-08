from pydantic import BaseModel, ConfigDict
from typing import List, Optional
from datetime import datetime
from enum import Enum

class DocType(str, Enum):
    QUOTATION = "quotation"
    INVOICE = "invoice"
    RECEIPT = "receipt"

class ItemBase(BaseModel):
    description: str
    quantity: int
    unit_price: float

class DocumentCreate(BaseModel):
    client_name: str
    client_address: str
    client_tax_id: Optional[str] = None
    doc_number: str
    doc_type: DocType
    issue_date: Optional[datetime] = None
    payment_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    items: List[ItemBase]
    withholding_tax: float = 0.0
    client_contact: Optional[str] = None
    client_phone: Optional[str] = None
    client_email: Optional[str] = None
    conditions: Optional[str] = None
    project_code: Optional[str] = None
    pdf_filename: Optional[str] = None
    slip_filename: Optional[str] = None

class DocumentRead(DocumentCreate):
    id: int
    issue_date: datetime
    total_amount: float
    net_amount: float

    model_config = ConfigDict(from_attributes=True)