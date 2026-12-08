from fastapi import APIRouter, Depends, HTTPException, status, Response
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from app.db import session, models
from app.core import security
from pydantic import BaseModel

router = APIRouter()

# Schema สำหรับตอบกลับ (ไม่คืน Token ใน Body แล้ว)
class LoginResponse(BaseModel):
    message: str
    user: dict

@router.post("/login", response_model=LoginResponse)
def login(
    response: Response, # รับ Response object เพื่อ set cookie
    db: Session = Depends(session.get_db), 
    form_data: OAuth2PasswordRequestForm = Depends()
):
    user = db.query(models.User).filter(models.User.email == form_data.username).first()
    if not user or not security.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
        )
    
    access_token = security.create_access_token(subject=user.email)
    
    # --- สำคัญ: Set HttpOnly Cookie ---
    response.set_cookie(
        key="access_token",
        value=f"Bearer {access_token}",
        httponly=True,   # JavaScript อ่านไม่ได้ (กัน XSS)
        secure=False,    # True ถ้าใช้ https (บน Localhost ใช้ False ได้)
        samesite="lax",  # ป้องกัน CSRF เบื้องต้น
        max_age=60 * 60  # 1 ชั่วโมง
    )
    
    return {
        "message": "Login successful",
        "user": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name
        }
    }

@router.post("/logout")
def logout(response: Response):
    # ล้าง Cookie
    response.delete_cookie(key="access_token")
    return {"message": "Logout successful"}