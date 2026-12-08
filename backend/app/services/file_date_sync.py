import os
import re
import shutil
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session
from pypdf import PdfReader, PdfWriter
from PIL import Image
from app.db import models
from app.services.docs_service import get_docs_dir

THAI_TZ = timezone(timedelta(hours=7))


def _to_thai_dt(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=THAI_TZ)
    return dt.astimezone(THAI_TZ)


def update_pdf_metadata_and_mtime(file_path: str, target_dt: datetime) -> bool:
    """อัปเดต /CreationDate และ /ModDate ภายในไฟล์ PDF และตั้งค่า mtime/atime"""
    if not file_path or not os.path.isfile(file_path):
        return False

    thai_dt = _to_thai_dt(target_dt)
    pdf_date_str = thai_dt.strftime("D:%Y%m%d%H%M%S+07'00'")

    try:
        reader = PdfReader(file_path)
        writer = PdfWriter()
        for page in reader.pages:
            writer.add_page(page)

        meta = {}
        if reader.metadata:
            for k, v in reader.metadata.items():
                if v is not None:
                    meta[str(k)] = str(v)
        meta["/CreationDate"] = pdf_date_str
        meta["/ModDate"] = pdf_date_str
        writer.add_metadata(meta)

        tmp_path = file_path + ".tmp_sync"
        with open(tmp_path, "wb") as f:
            writer.write(f)
        shutil.move(tmp_path, file_path)
    except Exception as e:
        tmp_path = file_path + ".tmp_sync"
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception:
                pass
        # แม้ PDF metadata เขียนไม่ได้ ให้ยังตั้ง mtime ต่อไป
        print(f"[file_date_sync] PDF metadata warning for {file_path}: {e}")

    ts = thai_dt.timestamp()
    os.utime(file_path, (ts, ts))
    return True


def update_image_exif_and_mtime(file_path: str, target_dt: datetime) -> bool:
    """อัปเดต EXIF DateTimeOriginal (Date Taken) ของรูป JPG และตั้งค่า mtime/atime"""
    if not file_path or not os.path.isfile(file_path):
        return False

    thai_dt = _to_thai_dt(target_dt)
    exif_date_str = thai_dt.strftime("%Y:%m:%d %H:%M:%S")

    try:
        ext = os.path.splitext(file_path)[1].lower()
        if ext in (".jpg", ".jpeg"):
            with Image.open(file_path) as img:
                exif = img.getexif()
                # 306 = DateTime, 36867 = DateTimeOriginal (Date Taken), 36868 = DateTimeDigitized
                exif[306] = exif_date_str
                exif[36867] = exif_date_str
                exif[36868] = exif_date_str
                tmp_path = file_path + ".tmp_sync.jpg"
                img.save(tmp_path, format="JPEG", exif=exif.tobytes(), quality=95, subsampling=0)
            shutil.move(tmp_path, file_path)
    except Exception as e:
        tmp_path = file_path + ".tmp_sync.jpg"
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception:
                pass
        print(f"[file_date_sync] EXIF warning for {file_path}: {e}")

    ts = thai_dt.timestamp()
    os.utime(file_path, (ts, ts))
    return True


def sync_recp_and_slip_file_dates(
    db: Session,
    user_id: Optional[int] = None,
    year: Optional[int] = None
) -> Dict[str, Any]:
    """
    ซิงค์วันและเวลาของไฟล์ (แบบ A):
    1. แก้ Metadata + mtime ของ RECP (*.pdf) และ SLIP (*.jpg) ในโฟลเดอร์ docs/
       ให้ตรงกับ payment_date (วันและเวลาโอนจริงตามสลิป)
    2. คัดลอกไฟล์ SLIP จาก docs/ ไปใส่ใน docs/Summary/<พ.ศ.>/Slip/ (ถ้ายังไม่มีหรืออัปเดต)
       พร้อมตั้ง Metadata + mtime ให้ตรงกัน
    (ไม่แตะไฟล์ QT ตามแบบ A)
    """
    docs_dir = get_docs_dir()

    query = db.query(models.Document)
    if user_id is not None:
        query = query.filter(models.Document.owner_id == user_id)
    all_docs = query.order_by(models.Document.id.asc()).all()

    # รวมข้อมูลตาม project_code (เฉพาะชุดที่มี RECP หรือมี SLIP)
    projects: Dict[str, Dict[str, Any]] = {}
    for d in all_docs:
        code = d.project_code
        if not code:
            m = re.search(r'([0-9]{4}[-_][0-9]{3})', d.doc_number or "")
            code = m.group(1).replace('_', '-') if m else f"DOC-{d.id}"

        if code not in projects:
            projects[code] = {
                "code": code,
                "payment_date": None,
                "recp_filename": None,
                "slip_filename": None,
            }

        p = projects[code]
        if d.payment_date and not p["payment_date"]:
            p["payment_date"] = d.payment_date
        if d.doc_type == models.DocType.RECEIPT:
            if d.payment_date:
                p["payment_date"] = d.payment_date
            elif not p["payment_date"] and d.issue_date:
                p["payment_date"] = d.issue_date
            if d.pdf_filename:
                p["recp_filename"] = os.path.basename(d.pdf_filename)
        if d.slip_filename:
            p["slip_filename"] = os.path.basename(d.slip_filename)

    # รายชื่อไฟล์ใน docs/ root สำหรับ fallback lookup
    root_files = os.listdir(docs_dir) if os.path.isdir(docs_dir) else []

    updated_files: List[Dict[str, Any]] = []
    copied_slips: List[str] = []
    skipped: List[str] = []

    for code, p in sorted(projects.items()):
        target_dt = p["payment_date"]
        if not target_dt:
            skipped.append(f"{code}: ไม่มีวันที่รับเงิน")
            continue

        thai_dt = _to_thai_dt(target_dt)
        if year is not None and thai_dt.year != year:
            continue

        buddhist_year = thai_dt.year + 543
        iso_thai = thai_dt.strftime("%Y-%m-%d %H:%M:%S")

        # 1. ค้นหาและอัปเดต RECP PDF ใน docs/
        recp_name = p["recp_filename"]
        if not recp_name:
            code_alt = code.replace("-", "_")
            for f in root_files:
                fl = f.lower()
                if fl.startswith("recp") and fl.endswith(".pdf") and (code.lower() in fl or code_alt.lower() in fl):
                    recp_name = f
                    break

        if recp_name:
            recp_path = os.path.join(docs_dir, recp_name)
            if os.path.isfile(recp_path):
                update_pdf_metadata_and_mtime(recp_path, thai_dt)
                updated_files.append({
                    "project_code": code,
                    "type": "RECP",
                    "relative_path": recp_name,
                    "timestamp": iso_thai
                })

        # 2. ค้นหาและอัปเดต SLIP ใน docs/
        slip_name = p["slip_filename"]
        if not slip_name:
            code_alt = code.replace("-", "_")
            for f in root_files:
                fl = f.lower()
                if fl.startswith("slip") and fl.endswith((".jpg", ".jpeg", ".png")) and (code.lower() in fl or code_alt.lower() in fl):
                    slip_name = f
                    break

        if slip_name:
            slip_path = os.path.join(docs_dir, slip_name)
            if os.path.isfile(slip_path):
                update_image_exif_and_mtime(slip_path, thai_dt)
                updated_files.append({
                    "project_code": code,
                    "type": "SLIP",
                    "relative_path": slip_name,
                    "timestamp": iso_thai
                })

                # 3. คัดลอก SLIP ไปยัง docs/Summary/<พ.ศ.>/Slip/ และตั้งวันเวลาให้ตรงกัน
                summary_slip_dir = os.path.join(docs_dir, "Summary", str(buddhist_year), "Slip")
                os.makedirs(summary_slip_dir, exist_ok=True)
                dest_slip_path = os.path.join(summary_slip_dir, slip_name)
                is_new_copy = not os.path.exists(dest_slip_path)
                shutil.copy2(slip_path, dest_slip_path)
                ts = thai_dt.timestamp()
                os.utime(dest_slip_path, (ts, ts))
                if is_new_copy:
                    copied_slips.append(slip_name)
                updated_files.append({
                    "project_code": code,
                    "type": "SUMMARY_SLIP",
                    "relative_path": os.path.join("Summary", str(buddhist_year), "Slip", slip_name).replace("\\", "/"),
                    "timestamp": iso_thai
                })

    return {
        "message": f"ซิงค์วันเวลาและ Metadata สำเร็จ {len(updated_files)} ไฟล์ (คัดลอกสลิปใหม่เข้า Summary {len(copied_slips)} ไฟล์)",
        "updated_count": len(updated_files),
        "copied_slips_count": len(copied_slips),
        "copied_slips": copied_slips,
        "updated_files": updated_files,
        "skipped": skipped
    }
