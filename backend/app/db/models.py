from sqlalchemy import Boolean, Column, Integer, String, DateTime, ForeignKey, Enum, Float, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum
from app.db.base import Base

class DocType(str, enum.Enum):
    QUOTATION = "quotation"
    INVOICE = "invoice"
    RECEIPT = "receipt"

class TxType(str, enum.Enum):
    INCOME = "income"     # รายรับ
    EXPENSE = "expense"   # รายจ่าย

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    full_name = Column(String)
    company_name = Column(String, nullable=True)
    tax_id = Column(String, nullable=True) # เลขผู้เสียภาษี
    address = Column(Text, nullable=True)
    phone = Column(String, nullable=True)
    line_id = Column(String, nullable=True)
    
    documents = relationship("Document", back_populates="owner")
    transactions = relationship("Transaction", back_populates="owner")

class Document(Base):
    __tablename__ = "documents"
    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"))
    client_name = Column(String)
    client_address = Column(Text)
    client_tax_id = Column(String, nullable=True)
    doc_number = Column(String, index=True) # เช่น INV-2024001
    doc_type = Column(Enum(DocType))
    issue_date = Column(DateTime(timezone=True), server_default=func.now())
    payment_date = Column(DateTime(timezone=True), nullable=True)  # วันที่รับเงินจริงตามสลิป
    due_date = Column(DateTime(timezone=True), nullable=True)
    
    items = relationship("DocumentItem", back_populates="document", cascade="all, delete-orphan")
    total_amount = Column(Float, default=0.0)
    withholding_tax = Column(Float, default=0.0)
    net_amount = Column(Float, default=0.0)

    # ฟิลด์สำหรับเชื่อมโยงกับชุดเอกสาร Docs และไฟล์แนบ
    project_code = Column(String, index=True, nullable=True) # เช่น 2026-003
    pdf_filename = Column(String, nullable=True)             # เช่น QT2026-003_...pdf
    slip_filename = Column(String, nullable=True)            # เช่น SLIP2026-003_...jpg
    client_contact = Column(String, nullable=True)           # ลิงก์ / โซเชียล
    client_phone = Column(String, nullable=True)             # เบอร์โทรศัพท์ลูกค้า
    client_email = Column(String, nullable=True)             # อีเมลลูกค้า
    conditions = Column(Text, nullable=True)                 # เงื่อนไข / หมายเหตุ
    status = Column(String, default="completed")             # quoted, invoiced, paid, completed

    owner = relationship("User", back_populates="documents")

class DocumentItem(Base):
    __tablename__ = "document_items"
    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id"))
    description = Column(String) # รายละเอียดงานตัดต่อ
    quantity = Column(Integer, default=1)
    unit_price = Column(Float)
    
    document = relationship("Document", back_populates="items")

class Transaction(Base):
    __tablename__ = "transactions"
    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"))
    title = Column(String)
    amount = Column(Float)
    type = Column(Enum(TxType))
    category = Column(String) # เช่น Equipment, Software Subscription, Project Fee
    date = Column(DateTime(timezone=True), server_default=func.now())
    note = Column(Text, nullable=True)
    
    owner = relationship("User", back_populates="transactions")