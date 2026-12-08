import os
from fastapi import FastAPI
from app.core.logging_config import setup_logging, get_logger
from app.middleware.cors import setup_cors
from app.middleware.logging_middleware import LoggingMiddleware
from app.api.endpoints import auth, users, finance, documents
from app.db.base import Base
from app.db.session import engine

# เริ่มต้นระบบ Logging มาตรฐาน
setup_logging()
logger = get_logger("app.main")

# ตรวจสอบและสร้างตารางใน DB อัตโนมัติ
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Freelance Video Editor & Financial API",
    description="ระบบจัดการเอกสาร การเงิน และชุดงานฟรีแลนซ์ NFC Creative",
    version="2.0.0"
)

# 1. ติดตั้ง Middlewares
setup_cors(app)
app.add_middleware(LoggingMiddleware)

# 2. เปิดใช้งาน Routers
app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(users.router, prefix="/users", tags=["users"])
app.include_router(finance.router, prefix="/finance", tags=["finance"])
app.include_router(documents.router, prefix="/documents", tags=["documents"])

@app.get("/")
def root():
    logger.info("Health check ping received at /")
    return {
        "status": "online",
        "system": "FreelanceFlow & NFC Creative API",
        "version": "2.0.0",
        "database": "PostgreSQL 17",
        "logging": "Structured Rotating Logs Active"
    }

@app.get("/system/logs")
def get_recent_logs(lines: int = 50):
    """Endpoint สำหรับตรวจสอบบันทึกการทำงานล่าสุดของระบบ"""
    log_path = os.path.abspath(os.path.join(os.path.dirname(__file__), "../logs/app.log"))
    if not os.path.exists(log_path):
        return {"logs": [], "message": "Log file not yet generated"}
    
    try:
        with open(log_path, "r", encoding="utf-8", errors="ignore") as f:
            all_lines = f.readlines()
            recent = [line.strip() for line in all_lines[-lines:]]
            return {"total_lines": len(all_lines), "returned_lines": len(recent), "logs": recent}
    except Exception as e:
        return {"error": str(e)}