import os

class Settings:
    # --- Security Settings ---
    # กุญแจลับสำหรับเข้ารหัส Token (ควรตรงกับใน docker-compose.yml หรือ .env)
    SECRET_KEY: str = os.getenv("SECRET_KEY", "supersecretkey123")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # --- Database Settings ---
    # URL สำหรับเชื่อมต่อฐานข้อมูล
    # รูปแบบ: postgresql://user:password@host:port/dbname
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL", 
        "postgresql://postgres:postgres@db:5432/freelance_db"
    )

    # --- CORS Settings ---
    # รายชื่อ Frontend ที่อนุญาตให้ยิง API เข้ามาได้
    BACKEND_CORS_ORIGINS: list = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

settings = Settings()