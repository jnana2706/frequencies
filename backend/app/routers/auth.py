import secrets
import smtplib
from datetime import timedelta
from email.message import EmailMessage

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import PasswordReset, User, aware, get_db, now
from ..security import current_user, hash_password, limiter, make_token, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    display_name: str = Field(min_length=1, max_length=80)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


def user_out(u: User) -> dict:
    return {"id": u.id, "email": u.email, "display_name": u.display_name, "avatar_url": u.avatar_url,
            "role": u.role, "settings": u.settings or {}, "created_at": u.created_at.isoformat(),
            "has_password": bool(u.password_hash)}


def _role_for(db: Session, email: str) -> str:
    if email.lower() in settings.admin_emails:
        return "admin"
    if db.scalar(select(func.count(User.id))) == 0:
        return "admin"  # first account becomes the administrator
    return "user"


@router.post("/register")
def register(body: RegisterIn, request: Request, db: Session = Depends(get_db)):
    limiter.check(f"reg:{request.client.host if request.client else ''}", 10)
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    u = User(email=email, password_hash=hash_password(body.password), display_name=body.display_name.strip(),
             role=_role_for(db, email), settings={"theme": "dark", "autoplay": True, "quality": "auto",
                                                   "notifications": True, "language": "en",
                                                   "private_history": False})
    db.add(u)
    db.commit()
    return {"token": make_token(u), "user": user_out(u)}


@router.post("/login")
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    limiter.check(f"login:{request.client.host if request.client else ''}", 20)
    u = db.scalar(select(User).where(User.email == body.email.lower()))
    if not u or not verify_password(body.password, u.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    if u.disabled:
        raise HTTPException(403, "This account has been disabled")
    return {"token": make_token(u), "user": user_out(u)}


class GoogleIn(BaseModel):
    credential: str


@router.post("/google")
def google(body: GoogleIn, db: Session = Depends(get_db)):
    if not settings.google_client_id:
        raise HTTPException(404, "Google sign-in is not configured")
    r = httpx.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": body.credential}, timeout=10)
    if r.status_code != 200:
        raise HTTPException(401, "Google sign-in failed")
    info = r.json()
    if info.get("aud") != settings.google_client_id or info.get("email_verified") not in ("true", True):
        raise HTTPException(401, "Google sign-in failed")
    email = info["email"].lower()
    u = db.scalar(select(User).where((User.google_sub == info["sub"]) | (User.email == email)))
    if not u:
        u = User(email=email, display_name=info.get("name") or email.split("@")[0], avatar_url=info.get("picture"),
                 google_sub=info["sub"], role=_role_for(db, email), settings={"theme": "dark"})
        db.add(u)
    else:
        u.google_sub = u.google_sub or info["sub"]
    if u.disabled:
        raise HTTPException(403, "This account has been disabled")
    db.commit()
    return {"token": make_token(u), "user": user_out(u)}


@router.get("/me")
def me(u: User = Depends(current_user)):
    return user_out(u)


@router.post("/logout")
def logout(u: User = Depends(current_user), db: Session = Depends(get_db)):
    """Signs out everywhere by invalidating every issued token."""
    u.token_version += 1
    db.commit()
    return {"ok": True}


class ForgotIn(BaseModel):
    email: EmailStr


@router.post("/forgot")
def forgot(body: ForgotIn, request: Request, db: Session = Depends(get_db)):
    if not settings.email_enabled:
        raise HTTPException(503, "Password recovery email is not configured on this server")
    limiter.check(f"forgot:{request.client.host if request.client else ''}", 5)
    u = db.scalar(select(User).where(User.email == body.email.lower()))
    if u:
        tok = secrets.token_urlsafe(32)
        db.add(PasswordReset(token=tok, user_id=u.id, expires_at=now() + timedelta(hours=1)))
        db.commit()
        msg = EmailMessage()
        msg["Subject"] = "Reset your Frequencies password"
        msg["From"], msg["To"] = settings.smtp_from, u.email
        msg.set_content(f"Hi {u.display_name},\n\nReset your password here (valid for 1 hour):\n"
                        f"{settings.public_url}/reset?token={tok}\n\nIf you didn't ask for this, ignore this email.")
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as s:
            s.starttls()
            if settings.smtp_user:
                s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)
    return {"ok": True}  # same answer whether or not the email exists


class ResetIn(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=128)


@router.post("/reset")
def reset(body: ResetIn, db: Session = Depends(get_db)):
    pr = db.get(PasswordReset, body.token)
    if not pr or pr.used or aware(pr.expires_at) < now():
        raise HTTPException(400, "This reset link is invalid or has expired")
    u = db.get(User, pr.user_id)
    u.password_hash = hash_password(body.password)
    u.token_version += 1
    pr.used = True
    db.commit()
    return {"token": make_token(u), "user": user_out(u)}


class ProfileIn(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=80)
    avatar_url: str | None = Field(default=None, max_length=500)
    settings: dict | None = None


@router.patch("/me")
def update_me(body: ProfileIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.display_name is not None:
        u.display_name = body.display_name.strip()
    if body.avatar_url is not None:
        u.avatar_url = body.avatar_url or None
    if body.settings is not None:
        allowed = {"theme", "autoplay", "quality", "notifications", "language", "private_history", "crossfade"}
        u.settings = {**(u.settings or {}), **{k: v for k, v in body.settings.items() if k in allowed}}
    db.commit()
    return user_out(u)


class PasswordIn(BaseModel):
    current_password: str | None = None
    new_password: str = Field(min_length=8, max_length=128)


@router.post("/password")
def change_password(body: PasswordIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if u.password_hash and not verify_password(body.current_password or "", u.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    u.password_hash = hash_password(body.new_password)
    u.token_version += 1
    db.commit()
    return {"token": make_token(u)}


@router.delete("/me")
def delete_me(u: User = Depends(current_user), db: Session = Depends(get_db)):
    from .uploads import remove_user_files
    remove_user_files(db, u.id)
    db.delete(u)
    db.commit()
    return {"ok": True}
