from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db import session, models
from app.core import security
from pydantic import BaseModel, EmailStr
from typing import Optional

router = APIRouter()

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str

@router.post("/", response_model=dict)
def create_user(user_in: UserCreate, db: Session = Depends(session.get_db)):
    user = db.query(models.User).filter(models.User.email == user_in.email).first()
    if user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    new_user = models.User(
        email=user_in.email,
        hashed_password=security.get_password_hash(user_in.password),
        full_name=user_in.full_name
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return {"message": "User created successfully", "id": new_user.id}

@router.get("/me", response_model=dict)
def read_users_me(current_user = Depends(security.get_current_user)):
    return {
        "id": current_user.id,
        "email": current_user.email,
        "full_name": current_user.full_name,
        "company_name": current_user.company_name,
        "tax_id": current_user.tax_id,
        "address": current_user.address,
        "phone": current_user.phone,
        "line_id": current_user.line_id
    }

class SellerProfileUpdate(BaseModel):
    name: str
    company_name: str = ""
    address: str = ""
    phone: str = ""
    email: str = ""
    line_id: str = ""
    tax_id: str = ""

@router.get("/seller-profile")
def get_seller_profile(
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """ดึงข้อมูลผู้ขาย/ผู้ออกเอกสารสำหรับใช้ในหัวกระดาษเอกสารของเจ้าของบัญชี"""
    user = current_user or db.query(models.User).first()
    if not user:
        return {
            "name": "",
            "company_name": "",
            "address": "",
            "phone": "",
            "email": "",
            "line_id": "",
            "tax_id": ""
        }
    return {
        "name": user.full_name or "",
        "company_name": user.company_name if user.company_name is not None else "",
        "address": user.address if user.address is not None else "",
        "phone": user.phone if user.phone is not None else "",
        "email": user.email if user.email is not None else "",
        "line_id": user.line_id if user.line_id is not None else "",
        "tax_id": user.tax_id if user.tax_id is not None else ""
    }

@router.put("/seller-profile")
def update_seller_profile(
    profile_in: SellerProfileUpdate, 
    db: Session = Depends(session.get_db),
    current_user: Optional[models.User] = Depends(security.get_current_user_optional)
):
    """บันทึกแก้ไขข้อมูลผู้ขาย/ผู้ออกเอกสารลงใน Database ของเจ้าของบัญชี"""
    user = current_user or db.query(models.User).first()
    if not user:
        user = models.User(
            email=profile_in.email or "starmartmmth@hotmail.com",
            hashed_password="default_migrated_password",
            full_name=profile_in.name,
            company_name=profile_in.company_name,
            address=profile_in.address,
            phone=profile_in.phone,
            line_id=profile_in.line_id,
            tax_id=profile_in.tax_id
        )
        db.add(user)
    else:
        user.full_name = profile_in.name
        user.company_name = profile_in.company_name
        user.address = profile_in.address
        user.phone = profile_in.phone
        user.line_id = profile_in.line_id
        user.tax_id = profile_in.tax_id
        if profile_in.email:
            user.email = profile_in.email

    db.commit()
    db.refresh(user)
    return {
        "message": "บันทึกข้อมูลผู้ขายเรียบร้อยแล้ว",
        "seller": {
            "name": user.full_name,
            "company_name": user.company_name,
            "address": user.address,
            "phone": user.phone,
            "email": user.email,
            "line_id": user.line_id,
            "tax_id": user.tax_id
        }
    }

class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str

@router.put("/change-password")
def change_password_endpoint(
    req: ChangePasswordRequest,
    db: Session = Depends(session.get_db),
    current_user: models.User = Depends(security.get_current_user)
):
    """เปลี่ยนรหัสผ่านสำหรับผู้ใช้งานที่ล็อกอินอยู่"""
    if not security.verify_password(req.old_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="รหัสผ่านเดิมไม่ถูกต้อง")
    
    if len(req.new_password) < 6:
        raise HTTPException(status_code=400, detail="รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร")
        
    current_user.hashed_password = security.get_password_hash(req.new_password)
    db.commit()
    return {"message": "เปลี่ยนรหัสผ่านสำเร็จเรียบร้อยแล้ว"}