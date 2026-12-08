from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.db import session, models
from app.core import security
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum
import re

router = APIRouter()

# --- Schemas ---
class TxType(str, Enum):
    INCOME = "income"
    EXPENSE = "expense"

class TransactionCreate(BaseModel):
    title: str
    amount: float
    type: TxType
    category: str
    note: Optional[str] = None
    date: Optional[datetime] = None

# --- Endpoints ---

@router.post("/", response_model=dict)
def create_transaction(
    tx_in: TransactionCreate,
    db: Session = Depends(session.get_db),
    current_user = Depends(security.get_current_user)
):
    """บันทึกรายรับหรือรายจ่ายใหม่"""
    new_tx = models.Transaction(
        owner_id=current_user.id,
        title=tx_in.title,
        amount=tx_in.amount,
        type=tx_in.type,
        category=tx_in.category,
        note=tx_in.note,
        date=tx_in.date or datetime.now()
    )
    db.add(new_tx)
    db.commit()
    db.refresh(new_tx)
    return {"message": "Transaction created", "id": new_tx.id}

@router.delete("/{tx_id}", response_model=dict)
def delete_transaction(
    tx_id: int,
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """ลบรายการรายรับ-รายจ่ายที่บันทึกไว้"""
    query = db.query(models.Transaction).filter(models.Transaction.id == tx_id)
    if current_user:
        query = query.filter(models.Transaction.owner_id == current_user.id)
    tx = query.first()
    if not tx:
        raise HTTPException(status_code=404, detail="ไม่พบรายการนี้ หรือคุณไม่มีสิทธิ์ลบ")
    db.delete(tx)
    db.commit()
    return {"message": "ลบรายการเรียบร้อยแล้ว", "id": tx_id}

@router.get("/summary")
def get_financial_summary(
    db: Session = Depends(session.get_db),
    current_user = Depends(security.get_current_user)
):
    """สรุปรายรับรายจ่ายจากตาราง transactions"""
    incomes = db.query(models.Transaction).filter(
        models.Transaction.owner_id == current_user.id,
        models.Transaction.type == models.TxType.INCOME
    ).all()

    expenses = db.query(models.Transaction).filter(
        models.Transaction.owner_id == current_user.id,
        models.Transaction.type == models.TxType.EXPENSE
    ).all()

    total_income = sum(t.amount for t in incomes)
    total_expense = sum(t.amount for t in expenses)

    return {
        "total_income": total_income,
        "total_expense": total_expense,
        "net_profit": total_income - total_expense,
        "recent_transactions": (incomes + expenses)[-5:]
    }

@router.get("/tax-report")
def get_tax_report(
    year: Optional[int] = Query(default=None, description="ปีภาษี (ค.ศ.) เช่น 2026"),
    period: str = Query(default="full", description="full = ทั้งปี (ภ.ง.ด.90), half = ครึ่งปีแรก ม.ค.-มิ.ย. (ภ.ง.ด.94)"),
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """
    รายงานสรุปรายได้ ภาษีหัก ณ ที่จ่าย (50 ทวิ) และค่าใช้จ่าย สำหรับใช้ประกอบการยื่นภาษี
    รวมข้อมูลจากใบเสร็จรับเงิน/เอกสารที่ชำระแล้ว + รายการรายรับ-รายจ่ายที่บันทึกเพิ่มเติม
    """
    user = current_user or db.query(models.User).order_by(models.User.id.asc()).first()
    target_year = year or datetime.now().year
    max_month = 6 if period == "half" else 12

    doc_query = db.query(models.Document)
    tx_query = db.query(models.Transaction)
    if user:
        doc_query = doc_query.filter(models.Document.owner_id == user.id)
        tx_query = tx_query.filter(models.Transaction.owner_id == user.id)

    all_docs = doc_query.order_by(models.Document.issue_date.asc(), models.Document.id.asc()).all()
    all_txs = tx_query.order_by(models.Transaction.date.asc(), models.Transaction.id.asc()).all()

    # จัดกลุ่มเอกสารตาม project_code เพื่อไม่ให้นับซ้ำระหว่าง QT (ที่มี slip) กับ RECP
    receipt_codes = set()
    for d in all_docs:
        if d.doc_type == models.DocType.RECEIPT:
            code = d.project_code
            if not code:
                m = re.search(r'([0-9]{4}[-_][0-9]{3})', d.doc_number or "")
                code = m.group(1).replace('_', '-') if m else f"DOC-{d.id}"
            receipt_codes.add(code)

    paid_docs = []
    seen_fallback_codes = set()
    for d in all_docs:
        code = d.project_code
        if not code:
            m = re.search(r'([0-9]{4}[-_][0-9]{3})', d.doc_number or "")
            code = m.group(1).replace('_', '-') if m else f"DOC-{d.id}"

        if d.doc_type == models.DocType.RECEIPT:
            paid_docs.append(d)
        elif d.slip_filename and code not in receipt_codes and code not in seen_fallback_codes:
            seen_fallback_codes.add(code)
            paid_docs.append(d)

    # รวบรวมปีที่มีข้อมูลทั้งหมด (ยึดวันรับเงินจริงตามสลิป payment_date เป็นหลัก)
    years_set = {datetime.now().year, target_year}
    for d in paid_docs:
        eff_dt = d.payment_date or d.issue_date
        if eff_dt:
            years_set.add(eff_dt.year)
    for t in all_txs:
        if t.date:
            years_set.add(t.date.year)
    available_years = sorted(list(years_set), reverse=True)

    # โครงสร้างสรุปรายเดือน (1-12)
    monthly: Dict[int, Dict[str, Any]] = {
        m: {
            "month": m,
            "income": 0.0,
            "wht": 0.0,
            "expense": 0.0,
            "net": 0.0,
            "doc_count": 0
        }
        for m in range(1, 13)
    }

    income_items: List[Dict[str, Any]] = []
    expense_items: List[Dict[str, Any]] = []

    income_from_docs = 0.0
    income_from_manual = 0.0
    income_with_wht = 0.0
    income_without_wht = 0.0
    total_wht = 0.0
    wht_doc_count = 0
    total_expense = 0.0
    half_year_income = 0.0
    half_year_wht = 0.0

    # 1. ประมวลผลรายได้จากเอกสาร (ยึดวันรับเงินจริงตามสลิป payment_date เป็นหลักตามเกณฑ์เงินสด)
    for d in paid_docs:
        dt = d.payment_date or d.issue_date or datetime.now()
        if dt.year != target_year:
            continue

        gross = float(d.total_amount or 0.0)
        wht = float(d.withholding_tax or 0.0)
        net = float(d.net_amount if d.net_amount is not None else (gross - wht))

        # สะสมยอดครึ่งปีแรกเสมอ (สำหรับอ้างอิง ภ.ง.ด.94)
        if dt.month <= 6:
            half_year_income += gross
            half_year_wht += wht

        # สะสมยอดรายเดือนทั้งปี
        monthly[dt.month]["income"] += gross
        monthly[dt.month]["wht"] += wht
        monthly[dt.month]["doc_count"] += 1

        if dt.month > max_month:
            continue

        income_from_docs += gross
        total_wht += wht
        has_wht = wht > 0 or bool(d.client_tax_id)
        if wht > 0:
            income_with_wht += gross
            wht_doc_count += 1
        else:
            income_without_wht += gross

        item_descriptions = [it.description for it in d.items if it.description] if d.items else []
        summary_desc = item_descriptions[0] if item_descriptions else "ค่าบริการ/งานฟรีแลนซ์"

        income_items.append({
            "id": f"doc-{d.id}",
            "raw_id": d.id,
            "source": "document",
            "date": dt.strftime("%Y-%m-%d"),
            "payment_date": d.payment_date.strftime("%Y-%m-%d") if d.payment_date else "",
            "issue_date": d.issue_date.strftime("%Y-%m-%d") if d.issue_date else "",
            "month": dt.month,
            "doc_number": d.doc_number or f"DOC-{d.id}",
            "title": d.client_name or "ไม่ระบุชื่อลูกค้า",
            "description": summary_desc,
            "category": "งานลูกค้า (ใบเสร็จ)",
            "client_tax_id": d.client_tax_id or "",
            "gross_amount": gross,
            "withholding_tax": wht,
            "net_amount": net,
            "has_wht": has_wht,
            "pdf_filename": d.pdf_filename,
            "slip_filename": d.slip_filename
        })

    # 2. ประมวลผลรายการจากตาราง transactions (รายรับเสริม + รายจ่าย)
    for t in all_txs:
        dt = t.date or datetime.now()
        if dt.year != target_year:
            continue

        amt = float(t.amount or 0.0)
        if t.type == models.TxType.INCOME:
            if dt.month <= 6:
                half_year_income += amt
            monthly[dt.month]["income"] += amt
            monthly[dt.month]["doc_count"] += 1

            if dt.month > max_month:
                continue

            income_from_manual += amt
            income_without_wht += amt
            income_items.append({
                "id": f"tx-{t.id}",
                "raw_id": t.id,
                "source": "transaction",
                "date": dt.strftime("%Y-%m-%d"),
                "month": dt.month,
                "doc_number": f"TX-{t.id:04d}",
                "title": t.title,
                "description": t.note or t.category or "รายรับเพิ่มเติม",
                "category": t.category or "General",
                "client_tax_id": "",
                "gross_amount": amt,
                "withholding_tax": 0.0,
                "net_amount": amt,
                "has_wht": False,
                "pdf_filename": None,
                "slip_filename": None
            })
        else:
            monthly[dt.month]["expense"] += amt
            if dt.month > max_month:
                continue

            total_expense += amt
            expense_items.append({
                "id": t.id,
                "date": dt.strftime("%Y-%m-%d"),
                "month": dt.month,
                "title": t.title,
                "category": t.category or "General",
                "amount": amt,
                "note": t.note or ""
            })

    # คำนวณ net รายเดือน
    monthly_list = []
    for m in range(1, max_month + 1):
        row = monthly[m]
        row["net"] = row["income"] - row["expense"]
        monthly_list.append(row)

    # เรียงตามวันที่
    income_items.sort(key=lambda x: x["date"])
    expense_items.sort(key=lambda x: x["date"])

    total_income = income_from_docs + income_from_manual

    return {
        "year": target_year,
        "buddhist_year": target_year + 543,
        "period": period,
        "available_years": available_years,
        "taxpayer": {
            "name": (user.full_name or "") if user else "",
            "company_name": (user.company_name or "") if user else "",
            "tax_id": (user.tax_id or "") if user else "",
            "address": (user.address or "") if user else "",
            "phone": (user.phone or "") if user else "",
            "email": (user.email or "") if user else ""
        },
        "summary": {
            "total_income": total_income,
            "income_from_docs": income_from_docs,
            "income_from_manual": income_from_manual,
            "income_with_wht": income_with_wht,
            "income_without_wht": income_without_wht,
            "wht_doc_count": wht_doc_count,
            "total_withholding_tax": total_wht,
            "total_expense": total_expense,
            "net_profit": total_income - total_expense,
            "half_year_income": half_year_income,
            "half_year_wht": half_year_wht
        },
        "monthly_breakdown": monthly_list,
        "income_items": income_items,
        "expense_items": expense_items
    }


@router.post("/sync-file-dates")
def sync_file_dates_endpoint(
    year: Optional[int] = Query(default=None, description="ระบุปี ค.ศ. หรือเว้นว่างเพื่อซิงค์ทุกปี"),
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """
    ปุ่มเดียวซิงค์วันเวลาและ Metadata (PDF CreationDate + EXIF Date Taken + Date Modified)
    สำหรับไฟล์ RECP และ SLIP ใน docs/ พร้อมคัดลอก SLIP ที่ยังไม่มีไปเก็บใน docs/Summary/<พ.ศ.>/Slip/
    """
    from app.services.file_date_sync import sync_recp_and_slip_file_dates
    user = current_user or db.query(models.User).order_by(models.User.id.asc()).first()
    user_id = user.id if user else None
    return sync_recp_and_slip_file_dates(db=db, user_id=user_id, year=year)
