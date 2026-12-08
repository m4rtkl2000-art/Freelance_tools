# Freelance Tools — ระบบจัดการเอกสาร บัญชี และภาษีสำหรับฟรีแลนซ์

ระบบเว็บแอปพลิเคชันแบบ Full-Stack (Dockerized) สำหรับฟรีแลนซ์และครีเอเตอร์ ใช้จัดการงานเอกสารทางการเงิน (**ใบเสนอราคา / ใบแจ้งหนี้ / ใบเสร็จรับเงิน**), ปฏิทินงานรายเดือน/รายปี, และ **ระบบการเงินและสรุปภาษีเงินได้บุคคลธรรมดา (ภ.ง.ด.90 / ภ.ง.ด.94)** พร้อมส่งออกเป็นไฟล์ PDF และ Excel (CSV)

---

## 1. สถาปัตยกรรมระบบ (System Architecture)

```text
[ Browser (http://localhost:3000) ]
                 │
                 ▼
┌──────────────────────────────────────────────────────────┐
│           Frontend — Next.js 16 + React 19 + TS          │
│  • /login, /register    — Minimal Auth (HttpOnly Cookie) │
│  • /dashboard           — ภาพรวมเอกสาร รายรับ สลิป       │
│  • /dashboard/create    — สร้าง/แก้ไขเอกสาร + พรีวิว A4  │
│  • /calendar            — ปฏิทินงาน + สรุปยอดทั้งปี      │
│  • /finance/record      — การเงิน & สรุปภาษี (ภ.ง.ด.)    │
└────────────────────────────┬─────────────────────────────┘
                             │ Axios (withCredentials: true)
                             ▼ (Port 8000)
┌──────────────────────────────────────────────────────────┐
│            Backend — FastAPI + SQLAlchemy 2.0            │
│  • /auth/*      — Login / Logout (JWT HttpOnly Cookie)   │
│  • /users/*     — ข้อมูลผู้ขาย (Seller Profile) & รหัส   │
│  • /documents/* — CRUD เอกสาร, ลูกค้าเก่า, สลิป, ไฟล์    │
│  • /finance/*   — บันทึกบัญชี, รายงานภาษี, ซิงค์เวลาไฟล์ │
└──────────────────┬───────────────────────┬───────────────┘
                   │                       │
        (PostgreSQL 17)             (Local Storage: docs/)
        • users                     • ไฟล์ PDF (QT / INV / RECP)
        • documents                 • รูปสลิปโอนเงิน (SLIP)
        • document_items            • Summary/<พ.ศ.>/Slip/
        • transactions
```

---

## 2. เทคโนโลยีหลัก (Tech Stack)

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 16.5 (App Router / Turbopack), React 19.3, TypeScript, Tailwind CSS 3, Lucide Icons, `react-to-print`, Google Fonts (`Inter` + `Sarabun`) |
| **Backend** | FastAPI 0.165+ (Python 3.12), Uvicorn 0.56+, SQLAlchemy 2.1+, Pydantic 2.14+, `bcrypt`, `python-jose` (JWT), `pypdf`, `Pillow` |
| **Database** | PostgreSQL 17 (Alpine) |
| **Deployment** | Docker & Docker Compose |

---

## 3. ฟีเจอร์หลักของระบบ (Key Features)

### 3.1 ระบบยืนยันตัวตนและความปลอดภัย (Authentication)
- หน้า **Login / Register** สไตล์ Minimal สะอาดตา
- ใช้ **HttpOnly JWT Cookie** ป้องกัน XSS ร่วมกับ `src/proxy.ts` สำหรับตรวจสอบสิทธิ์การเข้าถึงหน้าเว็บ
- เข้ารหัสรหัสผ่านด้วย **Bcrypt (12 rounds)** และมีระบบ **เปลี่ยนรหัสผ่าน** ภายในหน้า Dashboard
- แยกข้อมูลเอกสารและบัญชีตามเจ้าของบัญชี (`owner_id`)

### 3.2 ภาพรวมเอกสารและการเงิน (`/dashboard`)
- สรุปรายรับจริง (ชำระแล้ว), ยอดใบเสนอราคา, จำนวนชุดงาน และจำนวนไฟล์
- ตารางประวัติเอกสารจัดกลุ่มตามรหัสชุดงาน (`project_code`) พร้อม Badge เปิดดูไฟล์ **QT**, **RECP** และพรีวิวรูป **Slip** (Lightbox)
- ปุ่มลัด **ทำ INV/RECP** (Autofill จากใบเสนอราคา), **แก้ไขเอกสาร**, และ **ลบเอกสาร** (พร้อม Modal ยืนยัน)

### 3.3 ระบบสร้างและแก้ไขเอกสาร A4 (`/dashboard/create`)
- รองรับ **ใบเสนอราคา (Quotation)**, **ใบแจ้งหนี้ (Invoice)** และ **ใบเสร็จรับเงิน (Receipt)**
- **พรีวิวกระดาษ A4 สัดส่วนจริง** ฟอนต์ Sarabun ปรับ Zoom Scale ได้, อัปโหลดรูปลายเซ็นผู้รับเงิน/ผู้ออกเอกสารได้
- **Autofill** ข้อมูลจากใบเสนอราคาเดิม หรือดึงข้อมูล **ลูกค้าเก่า** จาก Database
- **รันเลขที่เอกสารอัตโนมัติ** (`/documents/next-number`) พร้อมตรวจสอบเลขที่เอกสารซ้ำแบบ Real-time
- แยกโหมด **สร้างเอกสารใหม่** กับ **แก้ไขเอกสารเดิม** (`?edit_id=...`) พร้อม **Confirmation Modal** ขอยืนยันก่อนบันทึกหรือลบทุกครั้ง
- ช่องกรอก **วัน-เวลารับเงินจริงตามสลิป (`payment_date`)** เมื่อออกใบเสร็จรับเงิน (RECP) เพื่อใช้คำนวณภาษีตามเกณฑ์เงินสด

### 3.4 ปฏิทินงานและสรุปยอดประจำปี (`/calendar`)
- มุมมองปฏิทินรายเดือน คลิกวันที่มีงานเพื่อเปิด Modal กลางจอแสดงรายละเอียดและพรีวิวสลิป
- มุมมอง **สรุปทั้งปี** แสดงยอดรายรับและจำนวนงานแต่ละเดือนครบ 12 เดือน (ยึดตามวันรับเงินจริงบนสลิป)

### 3.5 ระบบการเงินและสรุปภาษีประจำปี (`/finance/record`)
- รองรับการดูรายงานภาษีแยกตาม **ปีภาษี (พ.ศ.)** และช่วงเวลา **ทั้งปี (ภ.ง.ด.90)** หรือ **ครึ่งปีแรก ม.ค.–มิ.ย. (ภ.ง.ด.94)**
- **ยึดเกณฑ์เงินสด (Cash Basis)** ตาม `payment_date` (วันรับเงินจริงบนสลิป) โดยอัตโนมัติ ไม่คลาดเคลื่อนแม้จะออกใบเสร็จล่าช้าข้ามเดือน
- **แบบจำลองคำนวณภาษีเบื้องต้น** (ขั้นบันได 0%–35%):
  - เลือกวิธีหักค่าใช้จ่ายได้: เหมา 50% สูงสุด 100,000 บาท (ม.40(2)) / เหมา 60% (ม.40(8)) / หักตามจริง
  - กรอกค่าลดหย่อนเพิ่มเติมและหักลบ **ภาษีหัก ณ ที่จ่าย (50 ทวิ)** อัตโนมัติ
- **รายละเอียดรายรับ / 50 ทวิ / ค่าใช้จ่าย**: กดดูรูปสลิปและแก้ไขวันรับเงินจริงได้ทันทีจากหน้าตาราง
- **บันทึกค่าใช้จ่ายและรายรับเพิ่มเติม** พร้อมเลือกวันที่ทำรายการและลบรายการได้
- **ส่งออกเอกสารได้ 2 รูปแบบ**:
  - **บันทึกเป็น PDF / พิมพ์รายงานภาษี (A4)** ฟอนต์ Sarabun ครบทั้งสรุปภาษี, ตารางรายเดือน, รายรับ/50 ทวิ และค่าใช้จ่าย
  - **ส่งออก Excel (`.csv` UTF-8 BOM)** เปิดด้วย Microsoft Excel รองรับภาษาไทยทันที

### 3.6 ระบบซิงค์วันเวลาและ Metadata ของไฟล์ในคลิกเดียว
- ปุ่ม **"ซิงค์วันเวลาไฟล์"** บนหน้า การเงิน & ภาษี (`POST /finance/sync-file-dates`) และสคริปต์ Windows `sync_file_dates.bat`
- ปรับ **Windows File Properties (`Date Created` / `Date Modified`)**, **PDF Metadata (`/CreationDate` / `/ModDate`)**, และ **JPG EXIF (`Date Taken`)** ของไฟล์ `RECP` และ `SLIP` ให้ตรงกับวัน-เวลาโอนจริงตามสลิป พร้อมคัดลอกสลิปไปจัดเก็บใน `docs/Summary/<พ.ศ.>/Slip/` อัตโนมัติ

---

## 4. โครงสร้างฐานข้อมูล (Database Schema)

| ตาราง (Table) | หน้าที่หลัก | คอลัมน์สำคัญ |
| :--- | :--- | :--- |
| `users` | บัญชีผู้ใช้และข้อมูลผู้ออกเอกสาร | `id`, `email`, `hashed_password`, `full_name`, `company_name`, `tax_id`, `address`, `phone`, `line_id` |
| `documents` | เอกสารทางการเงิน (QT / INV / RECP) | `id`, `owner_id`, `doc_number`, `doc_type`, `project_code`, `issue_date`, `payment_date`, `client_name`, `client_tax_id`, `total_amount`, `withholding_tax`, `net_amount`, `pdf_filename`, `slip_filename`, `status` |
| `document_items` | รายการสินค้า/บริการในเอกสาร | `id`, `document_id`, `description`, `quantity`, `unit_price` |
| `transactions` | บันทึกรายรับเพิ่มเติมและค่าใช้จ่าย | `id`, `owner_id`, `title`, `amount`, `type` (`income`/`expense`), `category`, `date`, `note` |

---

## 5. สรุป Backend API Endpoints

| กลุ่ม | Method & Path | คำอธิบาย |
| :--- | :--- | :--- |
| **Auth** | `POST /auth/login` | เข้าสู่ระบบและตั้งค่า HttpOnly JWT Cookie |
| | `POST /auth/logout` | ออกจากระบบและล้าง Cookie |
| **Users** | `POST /users/` | สมัครสมาชิกใหม่ |
| | `GET /users/me` | ดึงข้อมูลผู้ใช้งานปัจจุบัน |
| | `GET / PUT /users/seller-profile` | ดึง/แก้ไขข้อมูลผู้ขายบนหัวเอกสาร |
| | `PUT /users/change-password` | เปลี่ยนรหัสผ่าน |
| **Documents** | `GET / POST /documents/` | ดูรายการ / สร้างเอกสารใหม่ |
| | `GET / PUT / DELETE /documents/{doc_id}` | ดึง / แก้ไข / ลบเอกสารรายฉบับ |
| | `PATCH /documents/{doc_id}/payment-date` | อัปเดตวันรับเงินตามสลิปและซิงค์ทั้งชุดงาน |
| | `GET /documents/next-number` | รันเลขที่เอกสารถัดไปอัตโนมัติ |
| | `GET /documents/check-duplicate` | ตรวจสอบเลขที่เอกสารซ้ำ |
| | `GET /documents/docs-summary` | สรุปเอกสารจัดกลุ่มตามชุดงาน (Dashboard / Calendar) |
| | `GET /documents/docs-quotations` | ดึงใบเสนอราคาสำหรับ Autofill |
| | `GET /documents/clients` | ดึงรายชื่อลูกค้าเก่าสำหรับ Autofill |
| | `GET /documents/file/{filename}` | เสิร์ฟไฟล์ PDF / รูปสลิปจากโฟลเดอร์ `docs/` |
| **Finance & Tax** | `POST /finance/` | บันทึกรายรับ/ค่าใช้จ่ายใหม่ |
| | `DELETE /finance/{tx_id}` | ลบรายการรายรับ/ค่าใช้จ่าย |
| | `GET /finance/summary` | สรุปรายรับ-รายจ่ายจากตาราง transactions |
| | `GET /finance/tax-report` | รายงานสรุปภาษี (ภ.ง.ด.90 / 94) รายปีและรายเดือน |
| | `POST /finance/sync-file-dates` | ซิงค์ Metadata & วันเวลาของไฟล์ RECP + SLIP |

---

## 6. การติดตั้งและรันระบบ (Getting Started)

### ข้อกำหนดเบื้องต้น
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)

### ขั้นตอนการรัน
1. Clone repository:
   ```bash
   git clone https://github.com/m4rtkl2000-art/Freelance_tools.git
   cd Freelance_tools
   ```
2. สร้างโฟลเดอร์สำหรับเก็บไฟล์เอกสารและไฟล์สำรองข้อมูล (จะไม่ถูกติดตามโดย Git):
   ```bash
   mkdir docs backups
   ```
3. สตาร์ทระบบทั้งหมดด้วย Docker Compose:
   ```bash
   docker compose up -d --build
   ```
4. เปิดใช้งานผ่านเบราว์เซอร์ (แนะนำเข้าผ่าน `localhost` เพื่อให้ HttpOnly Cookie ทำงานได้ถูกต้อง):
   - **Frontend**: `http://localhost:3000`
   - **Backend API Docs (Swagger)**: `http://localhost:8000/docs`

---

## 7. สคริปต์เครื่องมือเสริม (Utility Scripts)

| ไฟล์ | หน้าที่ |
| :--- | :--- |
| `backup_database.bat` / `.py` | สำรองข้อมูล PostgreSQL เป็นไฟล์ `.sql` เก็บใน `backups/` |
| `restore_database.bat` / `.py` | กู้คืนข้อมูล PostgreSQL จากไฟล์สำรองใน `backups/` |
| `reset_password.bat` / `.py` | รีเซ็ตรหัสผ่านผู้ใช้งานใน Database |
| `sync_file_dates.bat` / `.ps1` | ซิงค์ `Date Created`, `Date Modified`, PDF Metadata และ EXIF `Date Taken` ของไฟล์ `RECP` + `SLIP` |

---

> **หมายเหตุความปลอดภัย:** โฟลเดอร์ `docs/`, `backups/`, ไฟล์ `.env`, ไฟล์ `.sql`, `.pdf`, `.jpg`, และไฟล์ Log ทั้งหมดถูกตั้งค่าไว้ใน `.gitignore` เพื่อป้องกันข้อมูลส่วนตัวและเอกสารทางการเงินหลุดขึ้น Repository
