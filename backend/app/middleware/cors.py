from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI
from app.core.config import settings # <--- เรียกใช้ settings

def setup_cors(app: FastAPI):
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.BACKEND_CORS_ORIGINS, # ใช้ค่าจาก config
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )