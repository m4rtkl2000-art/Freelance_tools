from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db import session, models
from app.core import security
from app.schemas.document import DocumentCreate, DocumentRead
import os
from typing import List, Optional

router = APIRouter()

@router.get("/next-number")
def get_next_number_endpoint(
    doc_type: str = "quotation",
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """
    ดึงเลขที่เอกสารลำดับถัดไปอัตโนมัติ โดยต่อจากเลขเดิมที่มีในระบบของเจ้าของบัญชี
    เช่น มี QT2026-008 แล้ว จะได้ QT2026-009
    """
    import re
    from datetime import datetime
    
    curr_year = datetime.now().year
    prefix = "QT" if doc_type.lower() == "quotation" else ("INV" if doc_type.lower() == "invoice" else "RECP")
    
    # ค้นหาเลขที่เอกสารทั้งหมดในระบบที่มี prefix และปีนี้ (กรองตามเจ้าของบัญชีถ้า Login)
    query = db.query(models.Document.doc_number, models.Document.project_code)
    if current_user:
        query = query.filter(models.Document.owner_id == current_user.id)
    all_docs = query.all()
    
    max_seq = 0
    for d_num, p_code in all_docs:
        # เช็คจาก doc_number
        if d_num and d_num.upper().startswith(prefix):
            m = re.search(r'[-_]([0-9]+)$', d_num.strip())
            if m:
                try:
                    seq = int(m.group(1))
                    if seq > max_seq:
                        max_seq = seq
                except ValueError:
                    pass
        # เช็คจาก project_code เผื่อบางเอกสารยังไม่ได้ตั้ง prefix
        elif p_code and str(curr_year) in p_code:
            m = re.search(r'[-_]([0-9]+)$', p_code.strip())
            if m:
                try:
                    seq = int(m.group(1))
                    if seq > max_seq:
                        max_seq = seq
                except ValueError:
                    pass

    next_seq = max_seq + 1
    next_doc_number = f"{prefix}{curr_year}-{next_seq:03d}"
    
    return {
        "next_doc_number": next_doc_number,
        "doc_type": doc_type,
        "prefix": prefix,
        "year": curr_year,
        "sequence": next_seq
    }

@router.get("/check-duplicate")
def check_duplicate_number_endpoint(
    doc_number: str,
    doc_type: Optional[str] = None,
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """ตรวจสอบว่าเลขที่เอกสารนี้ซ้ำกับของเก่าในระบบหรือไม่"""
    query = db.query(models.Document).filter(models.Document.doc_number == doc_number.strip())
    if current_user:
        query = query.filter(models.Document.owner_id == current_user.id)
    if doc_type:
        query = query.filter(models.Document.doc_type == doc_type.lower())
    
    existing = query.first()
    if existing:
        return {
            "is_duplicate": True,
            "message": f"เลขที่เอกสาร {doc_number} มีอยู่ในระบบแล้ว (ของลูกค้า: {existing.client_name})",
            "existing_id": existing.id
        }
    return {
        "is_duplicate": False,
        "message": "สามารถใช้เลขที่เอกสารนี้ได้"
    }

@router.post("/", response_model=dict)
def create_document(
    doc_in: DocumentCreate, 
    db: Session = Depends(session.get_db),
    current_user: models.User = Depends(security.get_current_user)
):
    # ตรวจสอบความซ้ำซ้อนของเลขที่เอกสาร
    clean_num = doc_in.doc_number.strip()
    existing = db.query(models.Document).filter(
        models.Document.doc_number == clean_num,
        models.Document.doc_type == doc_in.doc_type
    ).first()
    
    if existing:
        raise HTTPException(
            status_code=400, 
            detail=f"เลขที่เอกสาร '{clean_num}' มีอยู่ในระบบแล้ว กรุณาใช้เลขที่เอกสารถัดไป"
        )
    # คำนวณยอด
    subtotal = sum(item.quantity * item.unit_price for item in doc_in.items)
    wht_amount = doc_in.withholding_tax
    net_total = subtotal - wht_amount

    # หา project_code จาก doc_number ถ้าไม่มี
    import re
    project_code = doc_in.project_code
    if not project_code:
        m = re.search(r'([0-9]{4}[-_][0-9]{3})', doc_in.doc_number)
        if m:
            project_code = m.group(1).replace('_', '-')

    db_doc = models.Document(
        owner_id=current_user.id,
        client_name=doc_in.client_name,
        client_address=doc_in.client_address,
        client_tax_id=doc_in.client_tax_id,
        doc_number=doc_in.doc_number,
        doc_type=doc_in.doc_type,
        issue_date=doc_in.issue_date or doc_in.due_date,
        payment_date=doc_in.payment_date,
        due_date=doc_in.due_date,
        total_amount=subtotal,
        withholding_tax=wht_amount,
        net_amount=net_total,
        project_code=project_code,
        client_contact=doc_in.client_contact,
        conditions=doc_in.conditions,
        pdf_filename=doc_in.pdf_filename or f"{doc_in.doc_number.strip()}_{doc_in.client_name.strip()}.pdf",
        slip_filename=doc_in.slip_filename,
        status="paid" if doc_in.doc_type == models.DocType.RECEIPT else "quoted"
    )
    db.add(db_doc)
    db.commit()
    db.refresh(db_doc)

    # 2. สร้างรายการสินค้า (Items)
    for item in doc_in.items:
        db_item = models.DocumentItem(
            document_id=db_doc.id,
            description=item.description,
            quantity=item.quantity,
            unit_price=item.unit_price
        )
        db.add(db_item)
    
    db.commit()
    
    return {"message": "Document saved successfully", "id": db_doc.id}

@router.get("/", response_model=List[DocumentRead])
def read_documents(
    skip: int = 0, 
    limit: int = 100, 
    db: Session = Depends(session.get_db),
    current_user: models.User = Depends(security.get_current_user)
):
    docs = db.query(models.Document).filter(models.Document.owner_id == current_user.id).offset(skip).limit(limit).all()
    return docs

from fastapi.responses import FileResponse
from app.services.docs_service import get_docs_summary, get_available_quotations, find_docs_file
import mimetypes

@router.get("/docs-summary")
def get_docs_summary_endpoint(
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """ดึงข้อมูลสรุปเอกสารทั้งหมดจาก Database เป็นหลัก (Source of Truth) ของผู้ใช้ที่ Login"""
    user_id = current_user.id if current_user else None
    return get_docs_summary(db=db, user_id=user_id)

@router.get("/docs-quotations")
def get_docs_quotations_endpoint(
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """ดึงรายการใบเสนอราคาจาก Database เพื่อนำไป Autofill ในการสร้าง Invoice หรือ Receipt"""
    user_id = current_user.id if current_user else None
    return get_available_quotations(db=db, user_id=user_id)

@router.get("/clients")
def get_clients_endpoint(
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """
    ดึงรายชื่อและข้อมูลติดต่อของลูกค้าเก่าทั้งหมดจาก Database ของเจ้าของบัญชี
    โดยจัดกลุ่มตามชื่อ และรวมข้อมูลล่าสุด (ที่อยู่, เบอร์โทร, อีเมล, เลขประจำตัวผู้เสียภาษี)
    เพื่อให้ฝั่ง Frontend ดึงไป Autofill ได้สะดวก
    """
    from sqlalchemy import desc
    query = db.query(models.Document)
    if current_user:
        query = query.filter(models.Document.owner_id == current_user.id)
    docs = query.order_by(desc(models.Document.id)).all()
    clients = {}
    for d in docs:
        name = (d.client_name or '').strip()
        if not name:
            continue
        if name not in clients:
            clients[name] = {
                "name": name,
                "address": d.client_address or "",
                "phone": d.client_phone or "",
                "email": d.client_email or "",
                "contact": d.client_contact or "",
                "tax_id": d.client_tax_id or "",
                "count": 0,
                "last_doc": d.doc_number or ""
            }
        
        clients[name]["count"] += 1
        # เติมข้อมูลให้ครบถ้วนที่สุดหากมีในเอกสารฉบับอื่น
        if not clients[name]["phone"] and d.client_phone:
            clients[name]["phone"] = d.client_phone
        if not clients[name]["email"] and d.client_email:
            clients[name]["email"] = d.client_email
        if not clients[name]["address"] and d.client_address:
            clients[name]["address"] = d.client_address
        if not clients[name]["contact"] and d.client_contact:
            clients[name]["contact"] = d.client_contact
        if not clients[name]["tax_id"] and d.client_tax_id:
            clients[name]["tax_id"] = d.client_tax_id

    # แปลงเป็น list เรียงตามจำนวนครั้งที่เคยสั่งงาน (งานมากสุดอยู่บน)
    client_list = sorted(list(clients.values()), key=lambda x: x["count"], reverse=True)
    return client_list


@router.get("/file/{filename:path}")
def serve_docs_file(filename: str):
    """เสิร์ฟไฟล์สลิปหรือไฟล์ PDF จากโฟลเดอร์ Docs เพื่อพรีวิวหรือดาวน์โหลด"""
    file_path = find_docs_file(filename)
    if not file_path or not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found in Docs folder")
    
    media_type, _ = mimetypes.guess_type(file_path)
    if not media_type:
        if file_path.lower().endswith('.pdf'):
            media_type = 'application/pdf'
        elif file_path.lower().endswith(('.jpg', '.jpeg')):
            media_type = 'image/jpeg'
        elif file_path.lower().endswith('.png'):
            media_type = 'image/png'
        else:
            media_type = 'application/octet-stream'

    return FileResponse(
        path=file_path,
        media_type=media_type,
        filename=os.path.basename(file_path),
        content_disposition_type="inline"
    )

@router.get("/{doc_id}")
def get_document_by_id(
    doc_id: int,
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """ดึงข้อมูลเอกสารเดี่ยวตาม ID พร้อมรายการ items เพื่อนำมาแก้ไข"""
    query = db.query(models.Document).filter(models.Document.id == doc_id)
    if current_user:
        query = query.filter(models.Document.owner_id == current_user.id)
    doc = query.first()
    if not doc:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารนี้ในระบบ หรือคุณไม่มีสิทธิ์เข้าถึง")
    
    items_data = [
        {
            "id": item.id,
            "description": item.description,
            "quantity": item.quantity,
            "unit_price": item.unit_price
        }
        for item in doc.items
    ]
    
    return {
        "id": doc.id,
        "owner_id": doc.owner_id,
        "client_name": doc.client_name,
        "client_address": doc.client_address,
        "client_tax_id": doc.client_tax_id,
        "client_contact": doc.client_contact,
        "client_phone": doc.client_phone,
        "client_email": doc.client_email,
        "doc_number": doc.doc_number,
        "doc_type": doc.doc_type,
        "issue_date": doc.issue_date.strftime("%Y-%m-%d") if doc.issue_date else "",
        "payment_date": doc.payment_date.strftime("%Y-%m-%d") if doc.payment_date else "",
        "due_date": doc.due_date.strftime("%Y-%m-%d") if doc.due_date else "",
        "total_amount": doc.total_amount,
        "withholding_tax": doc.withholding_tax,
        "net_amount": doc.net_amount,
        "conditions": doc.conditions,
        "project_code": doc.project_code,
        "pdf_filename": doc.pdf_filename,
        "slip_filename": doc.slip_filename,
        "status": doc.status,
        "items": items_data
    }

@router.put("/{doc_id}", response_model=dict)
def update_document(
    doc_id: int,
    doc_in: DocumentCreate,
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """แก้ไขข้อมูลเอกสารและรายการสินค้าเดิมใน Database"""
    query = db.query(models.Document).filter(models.Document.id == doc_id)
    if current_user:
        query = query.filter(models.Document.owner_id == current_user.id)
    doc = query.first()
    if not doc:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารนี้ หรือคุณไม่มีสิทธิ์แก้ไข")

    # ตรวจสอบว่าเลขที่เอกสารใหม่ซ้ำกับเอกสารอื่นหรือไม่ (ที่ไม่ใช่ id ตัวเอง)
    clean_num = doc_in.doc_number.strip()
    dup_query = db.query(models.Document).filter(
        models.Document.doc_number == clean_num,
        models.Document.doc_type == doc_in.doc_type,
        models.Document.id != doc_id
    )
    if current_user:
        dup_query = dup_query.filter(models.Document.owner_id == current_user.id)
    if dup_query.first():
        raise HTTPException(status_code=400, detail=f"เลขที่เอกสาร '{clean_num}' ซ้ำกับเอกสารฉบับอื่นในระบบ")

    # คำนวณยอด
    subtotal = sum(item.quantity * item.unit_price for item in doc_in.items)
    wht_amount = doc_in.withholding_tax
    net_total = subtotal - wht_amount

    # อัปเดตข้อมูลเอกสารหลัก
    doc.client_name = doc_in.client_name
    doc.client_address = doc_in.client_address
    doc.client_tax_id = doc_in.client_tax_id
    doc.doc_number = clean_num
    doc.doc_type = doc_in.doc_type
    if doc_in.issue_date:
        doc.issue_date = doc_in.issue_date
    elif doc_in.due_date:
        doc.issue_date = doc_in.due_date
    if doc_in.payment_date is not None:
        doc.payment_date = doc_in.payment_date
    doc.due_date = doc_in.due_date
    doc.total_amount = subtotal
    doc.withholding_tax = wht_amount
    doc.net_amount = net_total
    doc.client_contact = doc_in.client_contact
    doc.client_phone = doc_in.client_phone
    doc.client_email = doc_in.client_email
    doc.conditions = doc_in.conditions
    if doc_in.pdf_filename:
        doc.pdf_filename = doc_in.pdf_filename
    elif not doc.pdf_filename:
        doc.pdf_filename = f"{clean_num}_{doc_in.client_name.strip()}.pdf"

    if doc_in.project_code:
        doc.project_code = doc_in.project_code

    # ล้างรายการ items เก่าแล้วใส่รายการใหม่
    db.query(models.DocumentItem).filter(models.DocumentItem.document_id == doc.id).delete()
    for item in doc_in.items:
        db_item = models.DocumentItem(
            document_id=doc.id,
            description=item.description,
            quantity=item.quantity,
            unit_price=item.unit_price
        )
        db.add(db_item)

    db.commit()
    db.refresh(doc)
    return {"message": "แก้ไขเอกสารเรียบร้อยแล้ว", "id": doc.id}

@router.delete("/{doc_id}", response_model=dict)
def delete_document(
    doc_id: int,
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """ลบเอกสารและรายการสินค้าที่เกี่ยวข้องออกจาก Database"""
    query = db.query(models.Document).filter(models.Document.id == doc_id)
    if current_user:
        query = query.filter(models.Document.owner_id == current_user.id)
    doc = query.first()
    if not doc:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารนี้ หรือคุณไม่มีสิทธิ์ลบ")

    doc_num = doc.doc_number
    # Cascade delete จะลบ items อัตโนมัติ หรือลบ explicit
    db.query(models.DocumentItem).filter(models.DocumentItem.document_id == doc.id).delete()
    db.delete(doc)
    db.commit()
    return {"message": f"ลบเอกสาร '{doc_num}' ออกจากระบบเรียบร้อยแล้ว", "id": doc_id}


from pydantic import BaseModel as PydanticBaseModel

class PaymentDatePatch(PydanticBaseModel):
    payment_date: Optional[str] = None  # YYYY-MM-DD

@router.patch("/{doc_id}/payment-date", response_model=dict)
def update_document_payment_date(
    doc_id: int,
    body: PaymentDatePatch,
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """อัปเดตวันที่รับเงินจริงตามสลิป (payment_date) และซิงค์ให้ทุกเอกสารใน project_code เดียวกัน"""
    from datetime import datetime, timezone
    query = db.query(models.Document).filter(models.Document.id == doc_id)
    if current_user:
        query = query.filter(models.Document.owner_id == current_user.id)
    doc = query.first()
    if not doc:
        raise HTTPException(status_code=404, detail="ไม่พบเอกสารนี้ หรือคุณไม่มีสิทธิ์แก้ไข")

    parsed_dt = None
    if body.payment_date and body.payment_date.strip():
        try:
            parsed_dt = datetime.strptime(body.payment_date.strip()[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
        except ValueError:
            raise HTTPException(status_code=400, detail="รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็น YYYY-MM-DD)")

    # ซิงค์ payment_date ให้ทุกเอกสารใน project_code เดียวกัน (QT / RECP / INV)
    if doc.project_code:
        sync_q = db.query(models.Document).filter(models.Document.project_code == doc.project_code)
        if current_user:
            sync_q = sync_q.filter(models.Document.owner_id == current_user.id)
        for related in sync_q.all():
            related.payment_date = parsed_dt
    else:
        doc.payment_date = parsed_dt

    db.commit()
    return {
        "message": "อัปเดตวันรับเงินตามสลิปเรียบร้อยแล้ว",
        "id": doc.id,
        "project_code": doc.project_code,
        "payment_date": parsed_dt.strftime("%Y-%m-%d") if parsed_dt else ""
    }