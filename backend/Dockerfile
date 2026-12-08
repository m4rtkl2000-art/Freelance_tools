# ใช้ Python 3.10 (หรือ 3.9) แบบ slim (ขนาดเล็ก)
FROM python:3.12-slim

# ตั้งค่าไม่ให้ Python สร้างไฟล์ .pyc และให้ log ออกมาทันที
ENV PYTHONDONTWRITEBYTECODE 1
ENV PYTHONUNBUFFERED 1

# กำหนดโฟลเดอร์ทำงาน
WORKDIR /app

# ติดตั้ง System Dependencies ที่จำเป็นสำหรับ psycopg2 (PostgreSQL adapter)
RUN apt-get update \
    && apt-get install -y --no-install-recommends gcc libpq-dev \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# คัดลอกไฟล์ requirements.txt และติดตั้ง library
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# คัดลอกโค้ดทั้งหมด
COPY . .

# เปิด Port 8000
EXPOSE 8000

# คำสั่งรัน (Docker Compose จะ Override บรรทัดนี้ด้วย command ที่เขียนไว้ใน yml แต่ใส่ไว้เป็น default)
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]