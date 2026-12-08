from datetime import datetime, timedelta, timezone
from typing import Optional, Union, Any
from jose import jwt
import bcrypt  # <-- เปลี่ยนจาก passlib เป็น bcrypt
from fastapi.security import OAuth2PasswordBearer
from fastapi import Request, HTTPException, status, Depends
from app.core.config import Settings
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.db import models

# --- ส่วนที่แก้ไขใหม่ (ใช้ bcrypt ตรงๆ) ---
def verify_password(plain_password: str, hashed_password: str) -> bool:
    # bcrypt ต้องการ bytes, ต้อง encode ก่อนส่งเข้าไป
    return bcrypt.checkpw(
        plain_password.encode('utf-8'), 
        hashed_password.encode('utf-8')
    )

def get_password_hash(password: str) -> str:
    # hash แล้ว decode กลับเป็น string เพื่อเก็บลง DB
    hashed = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt())
    return hashed.decode('utf-8')
# ------------------------------------------

def create_access_token(subject: Union[str, Any], expires_delta: Optional[timedelta] = None) -> str:
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=Settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    
    to_encode = {"exp": expire, "sub": str(subject)}
    encoded_jwt = jwt.encode(to_encode, Settings.SECRET_KEY, algorithm=Settings.ALGORITHM)
    return encoded_jwt

def get_token_from_cookie(request: Request) -> Optional[str]:
    token = request.cookies.get("access_token")
    if not token:
        # Fallback: ลองหาใน Header (เผื่อกรณีทดสอบผ่าน Swagger UI)
        auth_header = request.headers.get('Authorization')
        if auth_header and auth_header.startswith('Bearer '):
            return auth_header.split(" ")[1]
        return None
    # ตัดคำว่า "Bearer " ออกถ้ามี (บางที cookie เก็บมาแบบเต็ม)
    if token.startswith("Bearer "):
        token = token.split(" ")[1]
    return token

def get_current_user(
    request: Request,
    db: Session = Depends(get_db)
) -> models.User:
    token = get_token_from_cookie(request)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    
    try:
        payload = jwt.decode(token, Settings.SECRET_KEY, algorithms=[Settings.ALGORITHM])
        token_data = payload.get("sub")
        if token_data is None:
            raise HTTPException(status_code=403, detail="Could not validate credentials")
    except (jwt.JWTError):
        raise HTTPException(status_code=403, detail="Could not validate credentials")
        
    user = db.query(models.User).filter(models.User.email == token_data).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user

def get_current_user_optional(
    request: Request,
    db: Session = Depends(get_db)
) -> Optional[models.User]:
    """ดึง User หากมี Token ถูกต้อง หรือคืนค่า None ถ้าไม่ได้ Login (ไม่โยน 401)"""
    token = get_token_from_cookie(request)
    if not token:
        return None
    try:
        payload = jwt.decode(token, Settings.SECRET_KEY, algorithms=[Settings.ALGORITHM])
        token_data = payload.get("sub")
        if not token_data:
            return None
        return db.query(models.User).filter(models.User.email == token_data).first()
    except Exception:
        return None