# คู่มือสถาปัตยกรรมและการทำงานของระบบ (System Architecture & Documentation)
**โครงการ:** Freelance Video Editor & Financial Management System (NFC Creative / Freelance Tools)  
**เวอร์ชัน:** 2.0.0 (Dockerized PostgreSQL + FastAPI + Next.js 16)  
**วันที่ปรับปรุงล่าสุด:** ตุลาคม 2026

---

## 1. ภาพรวมระบบ (System Overview)
ระบบ **Freelance Tools** ถูกออกแบบมาเพื่อเป็นเครื่องมือจัดการงานสำหรับฟรีแลนซ์สายงานตัดต่อวิดีโอและคอนเทนต์ครีเอเตอร์ รองรับตั้งแต่การออกใบเสนอราคา (Quotation), การออกใบแจ้งหนี้ (Invoice), การออกใบเสร็จรับเงิน (Receipt), การตรวจสอบสลิปโอนเงิน, การดูไทม์ไลน์ผ่านปฏิทินงาน, ตลอดจนการสรุปผลประกอบการทางธุรกิจในรูปแบบมินิมอล ใช้งานง่าย และมีความถูกต้องแม่นยำสูง

### เทคโนโลยีที่ใช้ (Tech Stack)
| ชั้นของระบบ (Layer) | เทคโนโลยีหลัก | บทบาทและหน้าที่ |
| :--- | :--- | :--- |
| **Frontend** | **Next.js 16 (Turbopack)**, React 19, TypeScript | หน้าเว็บแอปพลิเคชันแบบ SPA/SSR พร้อมระบบนำทาง App Router |
| **Styling & Design** | **Tailwind CSS 3**, Lucide Icons, Google Fonts (Sarabun & Inter) | ดีไซน์แบบ Minimal Modern UI สะอาดตา สบายตา รองรับกระดาษ A4 |
| **Backend API** | **FastAPI (Python 3.12)**, Uvicorn, Pydantic v2 | RESTful API ให้บริการข้อมูลเอกสาร บัญชี และการประมวลผล |
| **Database** | **PostgreSQL 17 (Alpine)** | ฐานข้อมูลเชิงสัมพันธ์ เก็บข้อมูลเอกสาร รายการสินค้า ลูกค้า และบัญชี |
| **ORM & Driver** | **SQLAlchemy 2.0**, Psycopg2-binary | จัดการ Object-Relational Mapping เชื่อมโยงโมเดลกับฐานข้อมูล |
| **Containerization** | **Docker & Docker Compose** | ควบคุมและรันบริการทั้งหมด (DB, Backend, Frontend) ให้ทำงานร่วมกัน |

---

## 2. แผนภาพสถาปัตยกรรมและการเชื่อมโยง (System Architecture Diagram)

```
       [ ผู้ใช้งาน (Freelancer / User) ]
                     │
                     ▼ (HTTP Port 3000)
    ┌─────────────────────────────────────────────────┐
    │          Frontend (Next.js 16 / React 19)       │
    │  - Dashboard  - Calendar  - Create Document     │
    │  - Finance Records  - Minimal Navbar            │
    └───────────────────────┬─────────────────────────┘
                            │ (Axios REST API / Port 8000)
                            ▼
    ┌─────────────────────────────────────────────────┐
    │             Backend (FastAPI Engine)            │
    │  - Logging Middleware (Request Tracing / ID)    │
    │  - Endpoints: /documents, /finance, /auth       │
    │  - Services: docs_service, auto-numbering       │
    └───────────────┬─────────────────┬───────────────┘
                    │                 │
         (SQLAlchemy ORM)      (File I/O & Static Serving)
                    │                 │
                    ▼                 ▼
    ┌───────────────────────┐   ┌─────────────────────────┐
    │  PostgreSQL 17 (DB)   │   │  โฟลเดอร์ Docs (Storage) │
    │  - documents          │   │  - ไฟล์ PDF ต้นฉบับ      │
    │  - document_items     │   │  - รูปภาพสลิปโอนเงิน (JPG)│
    │  - users              │   │  - Statements & Summary │
    │  - transactions       │   └─────────────────────────┘
    └───────────────────────┘
```

---

## 3. ข้อมูลในระบบและแหล่งจัดเก็บ (Database & Storage)

เดิมระบบอาศัยการอ่านไฟล์ PDF สด ซึ่งอาจเกิดความคลาดเคลื่อนและทำงานช้า ปัจจุบันระบบได้ปรับให้ **PostgreSQL Database เป็น Source of Truth หลัก** โดยมีโฟลเดอร์ `Docs` เป็นแหล่งเก็บไฟล์เอกสารและรูปสลิปสำหรับพรีวิวหรือดาวน์โหลด

### 3.1 ตาราง `documents` (เอกสารหลัก)
- `id`: รหัสเอกสาร (Primary Key)
- `project_code`: รหัสกลุ่มงาน เช่น `2026-001`, `2026-003`, ..., `2026-008`
- `doc_number`: เลขที่เอกสาร เช่น `QT2026-003`, `RECP2026-003` (มีระบบตรวจสอบความซ้ำซ้อน)
- `doc_type`: ประเภทเอกสาร (`quotation`, `invoice`, `receipt`)
- `client_name`: ชื่อลูกค้า / บริษัท (แยกเฉพาะชื่อ ไม่ปนที่อยู่)
- `client_address`: ที่อยู่ลูกค้า หรือลิงก์ติดต่อ (เช่น Facebook Profile URL)
- `client_phone`: เบอร์โทรศัพท์ลูกค้า (เช่น `0974146239`)
- `client_email`: อีเมลของลูกค้า
- `client_tax_id`: เลขประจำตัวผู้เสียภาษี 13 หลัก
- `total_amount`: ยอดเงินรวม
- `withholding_tax`: ภาษีหัก ณ ที่จ่าย (3% กรณีนิติบุคคล)
- `net_amount`: ยอดเงินสุทธิ
- `issue_date`: วันที่ออกเอกสาร
- `pdf_filename`: ชื่อไฟล์ PDF ต้นฉบับในโฟลเดอร์ Docs
- `slip_filename`: ชื่อไฟล์รูปสลิปโอนเงินในโฟลเดอร์ Docs
- `status`: สถานะเอกสาร (`quoted`, `invoiced`, `paid`)
- `conditions`: เงื่อนไขและข้อตกลงงาน

### 3.2 ตาราง `document_items` (รายการงานย่อย)
- `id`: รหัสรายการ
- `document_id`: Foreign Key เชื่อมกับตาราง `documents`
- `description`: รายละเอียดงานตัดต่อ / บริการ
- `quantity`: จำนวน
- `unit_price`: ราคาต่อหน่วย

---

## 4. แต่ละส่วนทำงานอย่างไร (Module Details)

### 4.1 หน้าแดชบอร์ด (Dashboard: `/dashboard`)
- **การทำงาน**: ดึงข้อมูลสรุปจาก API `/documents/docs-summary` ซึ่งคำนวณจาก Database
- **สิ่งที่แสดงผล**:
  1. การ์ดยอดรายรับจริงจากเอกสารที่มีสลิปยืนยัน (฿45,500)
  2. การ์ดยอดรวมใบเสนอราคา (฿41,500 จาก 7 ฉบับ)
  3. สถิติจำนวนชุดงานและไฟล์เอกสารทั้งหมด
  4. ตารางประวัติงาน: แสดงสถานะ (ชำระแล้ว / รอชำระ), ปุ่มเปิดดู PDF (QT, RECP), ปุ่มเปิดพรีวิวรูปสลิป (Lightbox Modal), และปุ่มลัดดึงข้อมูลไปออกเอกสารต่อ

### 4.2 หน้าปฏิทินงาน (Calendar: `/calendar`)
- **การทำงาน**: นำวันที่ออกเอกสารของแต่ละชุดงานใน Database มาปักหมุดลงบนปฏิทินรายเดือน
- **ฟังก์ชันเด่น**:
  - เลื่อนดูแต่ละเดือนและปีได้ตามต้องการ (พร้อมปุ่ม "วันนี้" และตัวเลือก พ.ศ. / ค.ศ.)
  - **สรุปภาพรวมทั้งปี (Yearly Overview)**: มีปุ่มสลับโหมด "ปฏิทิน" และ "สรุปทั้งปี" แสดงการ์ดยอดเงินและรายการงานทั้ง 12 เดือนรวมกันในหน้าเดียว
  - **หน้าต่างรายละเอียดเด้งกลางจอ (Centered Modal with Backdrop Blur)**: เมื่อคลิกเลือกวันที่ใดๆ จะมี Modal เด้งขึ้นมาตรงกลางจอพร้อมเอฟเฟกต์พื้นหลังเบลอ (Blur Backdrop) แสดงรายการงานทั้งหมดของวันนั้น พร้อมปุ่มดู PDF (QT, RECP), รูปสลิป และปุ่มลัดดึงไปทำ INV/RECP ต่อทันที
  - สรุปยอดเงินรวมประจำเดือนและยอดรวมทั้งปีแบบเรียลไทม์

### 4.3 หน้าสร้างเอกสาร (Create Document: `/dashboard/create`)
- **ระบบกำหนดโฟลเดอร์บันทึก PDF (Custom Output Directory)**:
  - มีแถบระบุตำแหน่งโฟลเดอร์ปลายทางสำหรับจัดเก็บ PDF (ค่าเริ่มต้น: `E:\YT\OurWebSite NewFastCreative\Freelance_tools\docs`)
  - มีปุ่ม **"เปลี่ยนโฟลเดอร์"** ให้พิมพ์แก้ไขตำแหน่งที่ต้องการได้อิสระ
  - บันทึกการตั้งค่าโฟลเดอร์ลงใน Local Storage ของเบราว์เซอร์อัตโนมัติ เพื่อให้คงอยู่ทุกครั้งที่เปิดใช้งาน
- **หน้าต่างปรับแก้ไขข้อมูลของเราเอง (Seller / Issuer Profile Modal)**:
  - มีปุ่ม **"แก้ไขข้อมูลของเรา"** ทั้งบนแถบฟอร์มและเหนือกระดาษพรีวิว A4
  - เปิดหน้าต่าง Modal สไตล์ Minimal ให้ปรับแก้ไข: ชื่อผู้รับเงิน, ชื่อร้านค้า/บริษัท, ที่อยู่, เบอร์โทร, อีเมล, Line ID, และเลขประจำตัวผู้เสียภาษี
  - เมื่อกดบันทึก ข้อมูลจะถูกส่งไปเก็บใน PostgreSQL Database ผ่าน API `PUT /users/seller-profile` และอัปเดตลงบนหัวกระดาษพรีวิวทันทีแบบ Live Preview โดยไม่ต้องกรอกใหม่ทุกครั้ง
- **ระบบรันเลขที่เอกสารอัตโนมัติ (Auto-increment)**:
  - เรียก API `/documents/next-number?doc_type=...` ระบบจะคำนวณเลขที่เอกสารถัดไปจากข้อมูลล่าสุดใน Database ให้อัตโนมัติ เช่น มี `QT2026-008` แล้ว จะได้ `QT2026-009` ทันที
  - สามารถกดปุ่มไอคอน "รันเลขอัตโนมัติ" เพื่อขอเลขล่าสุดได้ตลอดเวลา
- **ระบบตรวจสอบเลขที่เอกสารซ้ำแบบเรียลไทม์ (Duplicate Check)**:
  - ขณะผู้ใช้พิมพ์เลขที่เอกสาร ระบบจะยิงตรวจสอบกับ Database แบบ Debounce
  - หากพบเลขซ้ำ: แสดงแจ้งเตือนสีแดง "เลขที่เอกสารนี้มีอยู่ในระบบแล้ว" และปิดการทำงานของปุ่มบันทึกเพื่อป้องกันความผิดพลาด
  - หากเลขใช้ได้: แสดงสัญลักษณ์สีเขียว "สามารถใช้เลขที่เอกสารนี้ได้"
- **ระบบดึง Quotation มา Autofill แยกช่องถูกต้อง 100%**:
  - เมื่อเลือก Quotation จาก Dropdown ระบบจะแยกข้อมูลลงฟอร์มอย่างแม่นยำ:
    - ช่อง `ชื่อลูกค้า`: นำเฉพาะชื่อมาใส่ (ไม่มีอักขระหรือ URL ปน)
    - ช่อง `ที่อยู่หรือลิงก์ติดต่อ`: นำลิงก์ Facebook หรือที่อยู่ลูกค้ามาใส่
    - ช่อง `เบอร์โทรศัพท์`: ดึงเบอร์โทรของลูกค้า
    - ช่อง `อีเมล`: ดึงอีเมลของลูกค้า
    - ช่อง `เลขประจำตัวผู้เสียภาษี`: ดึงเลข 13 หลัก
    - ช่อง `รายการสินค้า/งาน`: โหลดชื่อรายการ จำนวน ราคา มาใส่ครบทุกบรรทัด
    - ช่อง `เงื่อนไข`: โหลดข้อตกลงงานเดิม
  - ผู้ใช้สามารถกดปุ่ม "ทำเป็น Invoice" หรือ "ทำเป็น Receipt" ได้ทันที โดยเลขที่จะรันให้สอดคล้องกัน
- **ระบบดึงข้อมูลลูกค้าเก่ามาใช้ซ้ำ (Past Client Autofill)**:
  - ในกล่อง **ข้อมูลลูกค้า (Bill To)** มีเมนูดรอปดาวน์ **"ดึงลูกค้าเก่า"** ที่รวบรวมรายชื่อลูกค้าทั้งหมดจากประวัติเอกสารใน Database
  - แสดงจำนวนครั้งที่เคยสั่งงาน และช่องทางติดต่อหลัก
  - เมื่อคลิกเลือกลูกค้าเดิม ระบบจะ Autofill ชื่อ, ที่อยู่/ลิงก์ติดต่อ, เบอร์โทรศัพท์, อีเมล และเลขประจำตัวผู้เสียภาษี (รวมถึงสลับประเภท บุคคลธรรมดา / นิติบุคคล) ให้อัตโนมัติทันที ช่วยประหยัดเวลาและลดความผิดพลาดในการพิมพ์ซ้ำ
- **ระบบพรีวิวเอกสาร A4 ปรับสเกลพอดีหน้าจอ (Responsive A4 Scaled Preview)**:
  - กระดาษพรีวิวจำลองสัดส่วน A4 จริง (210mm x 297mm) แต่ใช้เทคนิค CSS Transform Scale (`scale(zoomScale)`) ทำให้เห็นองค์ประกอบครบทุกส่วนตั้งแต่หัวกระดาษจนถึงท้ายกระดาษโดยไม่ล้นหน้าต่างเว็บ
  - มีแถบควบคุมการซูมพรีวิว: ปรับ "พอดีจอ (Fit Screen)", "85%", "100%", หรือกดปุ่ม Zoom In / Zoom Out ได้ตามสะดวก
  - เมื่อกดปุ่ม "พิมพ์ / ส่งออก PDF" (`react-to-print`) ระบบจะพิมพ์เอกสารเป็น **A4 สัดส่วนจริง 100% คมชัดระดับ Print Quality** ไม่ได้รับผลกระทบจากการย่อ Scale บนหน้าจอ
- **ระบบแทรกรูปภาพลายเซ็น (Digital Signature Image)**:
  - ในช่อง **"ผู้รับเงิน / ผู้ออกเอกสาร"** บริเวณด้านล่างขวาของกระดาษ มีปุ่มสำหรับคลิกอัปโหลดไฟล์รูปภาพลายเซ็น (PNG/JPG)
  - รองรับไฟล์ลายเซ็นพื้นหลังโปร่งใส (Transparent PNG) วางตำแหน่งกึ่งกลางเหนือชื่อผู้ลงนามอย่างสวยงามและสมจริง
  - มีปุ่มลบรูปภาพลายเซ็นเพื่อเปลี่ยนใหม่ได้ตลอดเวลา พร้อมทั้งบันทึกรูปภาพไว้ในเครื่อง (Local Storage) ทำให้ไม่ต้องอัปโหลดใหม่ทุกครั้งที่เปิดใช้งาน

### 4.4 หน้าบันทึกรายการการเงิน (Finance Records: `/finance/record`)
- บันทึกรายรับ-รายจ่ายเพิ่มเติมเพื่อจัดทำบัญชีธุรกิจ
- รองรับการแบ่งหมวดหมู่ (Project, Equipment, Software, Tax, General)

---

## 5. ระบบบันทึกและจัดการ Logs มาตรฐานสากล (Logging & Tracing System)

ระบบ Backend ได้รับการออกแบบโครงสร้างการเก็บ Log ระดับ Production-ready เพื่อรองรับการขยายตัวในอนาคต:

1. **โครงสร้าง Log File หมุนเวียน (Rotating File Handlers)**:
   - บันทึกไว้ที่ `backend/logs/app.log`: เก็บ Log ระดับ `INFO`, `WARNING`, `ERROR` สูงสุดไฟล์ละ 10 MB สำรองย้อนหลัง 5 ไฟล์
   - บันทึกไว้ที่ `backend/logs/error.log`: คัดแยกเฉพาะ Log ระดับ `ERROR` และ `CRITICAL` เท่านั้น สำหรับการ Audit ข้อผิดพลาด
2. **การติดตาม Request ด้วย Request ID (Distributed Tracing)**:
   - ใช้ `LoggingMiddleware` สร้าง `X-Request-ID` (UUID สั้น 8 ตัวอักษร) ประจำแต่ละ Request
   - บันทึก Client IP, HTTP Method, Path, Status Code และระยะเวลาที่ใช้ในการประมวลผล (Execution Time ในหน่วย ms)
   - ส่ง `X-Request-ID` และ `X-Process-Time` กลับไปใน HTTP Response Headers เพื่อการ Debug ฝั่ง Frontend
3. **รูปแบบ Log Format มาตรฐาน**:
   ```text
   [YYYY-MM-DD HH:MM:SS] [LEVEL] [module:line] [req:REQUEST_ID] [ip:CLIENT_IP] MESSAGE
   ```
4. **API ตรวจสอบ Logs**:
   - `GET /system/logs?lines=50`: เรียกดูบันทึกการทำงานล่าสุดของระบบผ่าน REST API ได้ทันที

---

## 6. สรุปรายการ API Endpoints ที่สำคัญ

| Method | Endpoint Path | หน้าที่การทำงาน |
| :---: | :--- | :--- |
| `GET` | `/` | Health check สถานะการทำงานของระบบ |
| `GET` | `/system/logs` | เรียกดู Logs การทำงานล่าสุดของระบบ |
| `GET` | `/documents/docs-summary` | ดึงข้อมูลสรุปเอกสารทั้งหมดจาก Database |
| `GET` | `/documents/docs-quotations` | ดึงรายการใบเสนอราคาพร้อมข้อมูลแยกส่วนสำหรับ Autofill |
| `GET` | `/documents/next-number` | คำนวณเลขที่เอกสารถัดไปอัตโนมัติ (`doc_type` = quotation/invoice/receipt) |
| `GET` | `/documents/check-duplicate` | ตรวจสอบว่าเลขที่เอกสารซ้ำกับใน Database หรือไม่ |
| `GET` | `/documents/file/{filename}` | เสิร์ฟไฟล์ PDF หรือรูปภาพสลิปจากโฟลเดอร์ Docs |
| `POST`| `/documents/` | บันทึกเอกสารใหม่ลง Database พร้อมสร้าง Items และตรวจเลขซ้ำ |
| `GET` | `/finance/summary` | ดึงข้อมูลสรุปรายรับ-รายจ่ายทางการเงิน |
| `POST`| `/finance/` | บันทึกรายการรายรับ-รายจ่ายใหม่ |

---

## 7. ข้อมูลที่ถูก Migrate เข้า Database ปัจจุบัน (Verification Status)

| รหัสชุดงาน | วันที่ | ลูกค้า | เบอร์โทร / ติดต่อ | ยอดเงิน (บาท) | มี QT | มี RECP | มีสลิป |
| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: |
| **2026-001** | 2026-01-07 | นายจรูญโรจน์ ส | 0974146239 | ฿3,000.00 | - | ✓ | ✓ |
| **2026-002** | 2026-02-03 | นายจรูญโรจน์ | Facebook Profile | ฿3,500.00 | ✓ | ✓ | ✓ |
| **2026-003** | 2026-03-01 | Jaroonroj Somsakulrungruang | Facebook Profile | ฿4,000.00 | ✓ | ✓ | ✓ |
| **2026-004** | 2026-03-26 | Jaroonroj Somsakulrungruang | Facebook Profile | ฿1,000.00 | ✓ | ✓ | ✓ |
| **2026-005** | 2026-04-08 | Jaroonroj Somsakulrungruang | Facebook Profile | ฿4,000.00 | ✓ | ✓ | ✓ |
| **2026-006** | 2026-04-29 | Jaroonroj Somsakulrungruang | Facebook / contact@client.com | ฿10,000.00 | ✓ | ✓ | ✓ |
| **2026-007** | 2026-06-30 | Jaroonroj Somsakulrungruang | Facebook Profile | ฿10,000.00 | ✓ | ✓ | ✓ |
| **2026-008** | 2026-09-14 | Jaroonroj Somsakulrungruang | Facebook Profile | ฿10,000.00 | ✓ | ✓ | ✓ |

---

## 8. วิธีการรันและคำสั่งควบคุมระบบ (Docker Run Commands)

```powershell
# 1. เริ่มต้นระบบทั้งหมดผ่าน Docker Compose ในโหมด Background
docker compose up -d

# 2. ตรวจสอบสถานะของแต่ละคอนเทนเนอร์ (db, backend, frontend)
docker ps

# 3. ดู Logs ของ Backend แบบเรียลไทม์
docker logs -f freelance_tools-backend-1

# 4. ทดสอบความถูกต้องของฐานข้อมูล
docker exec freelance_tools-backend-1 python -c "from app.services.docs_service import get_docs_summary; print(get_docs_summary())"
```

- **Frontend URL:** `http://localhost:3000`
- **Backend Swagger API Docs:** `http://localhost:8000/docs`
