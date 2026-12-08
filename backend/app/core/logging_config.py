import os
import sys
import logging
from logging.handlers import RotatingFileHandler
from contextvars import ContextVar

# Context variable สำหรับเก็บ request_id ในแต่ละ asynchronous task
request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")
client_ip_ctx: ContextVar[str] = ContextVar("client_ip", default="-")

class RequestContextFilter(logging.Filter):
    """Filter สำหรับแทรก request_id และ client_ip ลงใน log record ทุกบรรทัด"""
    def filter(self, record):
        record.request_id = request_id_ctx.get("-")
        record.client_ip = client_ip_ctx.get("-")
        return True

def setup_logging():
    # กำหนดโฟลเดอร์สำหรับเก็บ log files
    log_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../logs"))
    os.makedirs(log_dir, exist_ok=True)

    app_log_file = os.path.join(log_dir, "app.log")
    error_log_file = os.path.join(log_dir, "error.log")

    # Formatter มาตรฐานระดับสากล
    log_format = (
        "[%(asctime)s] [%(levelname)s] [%(name)s:%(lineno)d] "
        "[req:%(request_id)s] [ip:%(client_ip)s] %(message)s"
    )
    date_format = "%Y-%m-%d %H:%M:%S"
    formatter = logging.Formatter(log_format, datefmt=date_format)

    # 1. Console Handler (สำหรับ Docker logs stdout)
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setLevel(logging.INFO)
    console_handler.setFormatter(formatter)
    console_handler.addFilter(RequestContextFilter())

    # 2. Rotating File Handler สำหรับบันทึก Log ทั้งหมด (10MB, สำรอง 5 ไฟล์)
    app_file_handler = RotatingFileHandler(
        app_log_file,
        maxBytes=10 * 1024 * 1024, # 10 MB
        backupCount=5,
        encoding="utf-8"
    )
    app_file_handler.setLevel(logging.INFO)
    app_file_handler.setFormatter(formatter)
    app_file_handler.addFilter(RequestContextFilter())

    # 3. Rotating File Handler สำหรับ ERROR โดยเฉพาะ (10MB, สำรอง 5 ไฟล์)
    error_file_handler = RotatingFileHandler(
        error_log_file,
        maxBytes=10 * 1024 * 1024,
        backupCount=5,
        encoding="utf-8"
    )
    error_file_handler.setLevel(logging.ERROR)
    error_file_handler.setFormatter(formatter)
    error_file_handler.addFilter(RequestContextFilter())

    # ตั้งค่า Root Logger
    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)
    
    # ล้าง handler เก่าออกเพื่อป้องกัน log ซ้ำ
    if root_logger.hasHandlers():
        root_logger.handlers.clear()

    root_logger.addHandler(console_handler)
    root_logger.addHandler(app_file_handler)
    root_logger.addHandler(error_file_handler)

    # ตั้งค่า Uvicorn logger ให้ใช้ formatter เดียวกัน
    for uvicorn_log_name in ["uvicorn", "uvicorn.error", "uvicorn.access"]:
        uv_logger = logging.getLogger(uvicorn_log_name)
        uv_logger.handlers.clear()
        uv_logger.addHandler(console_handler)
        uv_logger.addHandler(app_file_handler)

    logging.info("Standard Logging system initialized successfully. Log dir: %s", log_dir)

def get_logger(name: str) -> logging.Logger:
    """Helper สำหรับดึง logger พร้อมใช้งาน"""
    return logging.getLogger(name)
