import os
import re
from typing import Dict, Any, List, Optional
from datetime import datetime
from sqlalchemy.orm import Session
from app.db import models
from app.db.session import SessionLocal

DOCS_PATHS = [
    "/app/docs",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../docs")),
    os.path.abspath("docs"),
    r"E:\YT\OurWebSite NewFastCreative\Freelance_tools\docs"
]

def get_docs_dir() -> str:
    for p in DOCS_PATHS:
        if os.path.exists(p) and os.path.isdir(p):
            return p
    return "/app/docs"

def find_docs_file(filename: str) -> Optional[str]:
    """ค้นหาไฟล์ใน Docs อย่างปลอดภัย ป้องกัน path traversal"""
    if not filename:
        return None
    safe_name = os.path.basename(filename)
    docs_dir = get_docs_dir()
    file_path = os.path.join(docs_dir, safe_name)
    if os.path.isfile(file_path):
        return file_path
    
    # ค้นหาในโฟลเดอร์ย่อย เช่น Summary/2569/Slip
    for root, _, files in os.walk(docs_dir):
        if safe_name in files:
            return os.path.join(root, safe_name)

    return None

def format_date_str(dt: Optional[datetime]) -> str:
    if not dt:
        return ""
    if isinstance(dt, str):
        return dt[:10]
    return dt.strftime("%Y-%m-%d")

def get_docs_summary(db: Optional[Session] = None, user_id: Optional[int] = None) -> Dict[str, Any]:
    """
    ดึงข้อมูลสรุปเอกสารทั้งหมดจาก Database เป็นหลัก (Source of Truth)
    หากระบุ user_id จะดึงเฉพาะเอกสารที่เป็นของเจ้าของบัญชีนั้นๆ
    """
    close_db = False
    if db is None:
        db = SessionLocal()
        close_db = True

    try:
        # ดึงเอกสารทั้งหมดในระบบ (กรองตามเจ้าของถ้ามี) เรียงตามวันล่าสุด
        query = db.query(models.Document)
        if user_id is not None:
            query = query.filter(models.Document.owner_id == user_id)
        all_docs = query.order_by(models.Document.issue_date.desc(), models.Document.id.desc()).all()
        
        groups_dict: Dict[str, Dict[str, Any]] = {}
        total_income = 0.0
        total_quotation = 0.0
        qt_count = 0
        recp_count = 0
        slip_count = 0

        for doc in all_docs:
            # ดึง project_code (ถ้าไม่มี ให้สร้างจาก doc_number)
            code = doc.project_code
            if not code:
                m = re.search(r'([0-9]{4}[-_][0-9]{3})', doc.doc_number or "")
                code = m.group(1).replace('_', '-') if m else f"DOC-{doc.id}"

            if code not in groups_dict:
                groups_dict[code] = {
                    'code': code,
                    'client_name': doc.client_name or '',
                    'date': format_date_str(doc.issue_date),
                    'total_amount': 0.0,
                    'status': 'pending',
                    'has_qt': False,
                    'has_recp': False,
                    'has_slip': False,
                    'qt': None,
                    'recp': None,
                    'slip': None,
                    'invoice': None,
                }

            group = groups_dict[code]
            if not group['client_name'] and doc.client_name:
                group['client_name'] = doc.client_name
            if not group['date'] and doc.issue_date:
                group['date'] = format_date_str(doc.issue_date)

            # แปลงรายการสินค้าของเอกสารนี้
            items_list = [
                {
                    'index': idx + 1,
                    'desc': item.description,
                    'qty': item.quantity,
                    'price': item.unit_price,
                    'total': item.quantity * item.unit_price
                }
                for idx, item in enumerate(doc.items)
            ]

            # ตรวจสอบและค้นหาไฟล์ PDF ใน Docs ถ้าใน DB ยังไม่มี
            pdf_name = doc.pdf_filename
            if not pdf_name and doc.doc_number:
                doc_num_clean = doc.doc_number.strip().lower()
                docs_dir = get_docs_dir()
                for root, _, files in os.walk(docs_dir):
                    for f in files:
                        f_clean = f.strip().lower()
                        if f_clean.startswith(doc_num_clean) and f_clean.endswith('.pdf'):
                            pdf_name = f
                            doc.pdf_filename = f
                            db.add(doc)
                            break
                    if pdf_name:
                        break

            # ตรวจสอบและค้นหาไฟล์ Slip ใน Docs ถ้าใน DB ยังไม่มี
            slip_name = doc.slip_filename
            if not slip_name and doc.doc_number:
                slip_prefix = doc.doc_number.strip().lower().replace('qt', 'slip').replace('recp', 'slip').replace('_', '-')
                docs_dir = get_docs_dir()
                for root, _, files in os.walk(docs_dir):
                    for f in files:
                        f_clean = f.strip().lower().replace('_', '-')
                        if slip_prefix in f_clean and any(f_clean.endswith(ext) for ext in ['.jpg', '.jpeg', '.png']):
                            slip_name = f
                            doc.slip_filename = f
                            db.add(doc)
                            break
                    if slip_name:
                        break

            doc_info = {
                'id': doc.id,
                'doc_no': doc.doc_number,
                'date': format_date_str(doc.payment_date or doc.issue_date),
                'issue_date': format_date_str(doc.issue_date),
                'payment_date': format_date_str(doc.payment_date),
                'client_name': doc.client_name,
                'client_address': doc.client_address or '',
                'client_phone': doc.client_phone or '',
                'client_email': doc.client_email or '',
                'client_tax_id': doc.client_tax_id or '',
                'client_contact': doc.client_contact or doc.client_address or '',
                'total_amount': doc.total_amount,
                'items': items_list,
                'conditions': doc.conditions or '',
                'filename': pdf_name,
                'slip_filename': slip_name,
                'status': doc.status
            }

            if doc.doc_type == models.DocType.QUOTATION:
                group['has_qt'] = True
                qt_count += 1
                group['qt'] = doc_info
                total_quotation += doc.total_amount
                if group['total_amount'] == 0:
                    group['total_amount'] = doc.total_amount

            elif doc.doc_type == models.DocType.RECEIPT:
                group['has_recp'] = True
                recp_count += 1
                group['recp'] = doc_info
                total_income += doc.total_amount
                group['total_amount'] = doc.total_amount # ยอดรับจริงจากใบเสร็จ
                if doc.payment_date:
                    group['date'] = format_date_str(doc.payment_date)
                elif doc.issue_date:
                    group['date'] = format_date_str(doc.issue_date)

            elif doc.doc_type == models.DocType.INVOICE:
                # รองรับกรณีเป็น Invoice
                if not group.get('invoice'):
                    group['invoice'] = doc_info
                if group['total_amount'] == 0:
                    group['total_amount'] = doc.total_amount

            # ผูกไฟล์ Slip ถ้ามี
            if doc.slip_filename and not group['has_slip']:
                group['has_slip'] = True
                slip_count += 1
                slip_path = find_docs_file(doc.slip_filename)
                slip_size = os.path.getsize(slip_path) if slip_path and os.path.exists(slip_path) else 0
                group['slip'] = {
                    'filename': doc.slip_filename,
                    'size': slip_size
                }

        # กำหนดสถานะและเรียงลำดับตาม code (ล่าสุดขึ้นก่อน)
        paid_count = 0
        pending_count = 0
        sorted_groups = []

        for code, group in sorted(groups_dict.items(), key=lambda x: x[0], reverse=True):
            if group['has_slip'] or group['has_recp']:
                group['status'] = 'paid'
                paid_count += 1
            else:
                group['status'] = 'quoted'
                pending_count += 1
            sorted_groups.append(group)

        try:
            db.commit()
        except Exception:
            pass

        return {
            'total_income': total_income,
            'total_quotation': total_quotation,
            'paid_count': paid_count,
            'pending_count': pending_count,
            'qt_count': qt_count,
            'recp_count': recp_count,
            'slip_count': slip_count,
            'total_docs_count': qt_count + recp_count + slip_count,
            'groups': sorted_groups
        }
    finally:
        if close_db:
            db.close()

def get_available_quotations(db: Optional[Session] = None, user_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """ดึงข้อมูลใบเสนอราคา (Quotations) จาก Database โดยตรง (กรองตามเจ้าของถ้ามี)"""
    close_db = False
    if db is None:
        db = SessionLocal()
        close_db = True

    try:
        query = db.query(models.Document).filter(
            models.Document.doc_type == models.DocType.QUOTATION
        )
        if user_id is not None:
            query = query.filter(models.Document.owner_id == user_id)
        qt_docs = query.order_by(models.Document.issue_date.desc(), models.Document.id.desc()).all()

        quotations = []
        for d in qt_docs:
            code = d.project_code
            if not code:
                m = re.search(r'([0-9]{4}[-_][0-9]{3})', d.doc_number or "")
                code = m.group(1).replace('_', '-') if m else f"DOC-{d.id}"

            items_list = [
                {
                    'index': idx + 1,
                    'desc': item.description,
                    'qty': item.quantity,
                    'price': item.unit_price,
                    'total': item.quantity * item.unit_price
                }
                for idx, item in enumerate(d.items)
            ]

            quotations.append({
                'id': d.id,
                'code': code,
                'doc_no': d.doc_number,
                'filename': d.pdf_filename,
                'client_name': d.client_name,
                'client_address': d.client_address or '',
                'client_phone': d.client_phone or '',
                'client_email': d.client_email or '',
                'client_tax_id': d.client_tax_id or '',
                'client_contact': d.client_contact or d.client_address or '',
                'date': format_date_str(d.issue_date),
                'total_amount': d.total_amount,
                'items': items_list,
                'conditions': d.conditions or '',
                'has_slip': bool(d.slip_filename)
            })
        return quotations
    finally:
        if close_db:
            db.close()

# Alias scan_docs_summary ให้เรียก get_docs_summary เพื่อความ backward compatible
scan_docs_summary = get_docs_summary
