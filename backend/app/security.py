import hashlib
import hmac
import os
import time
from collections import defaultdict, deque
from datetime import timedelta

import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from .config import settings
from .db import User, aware, get_db, now

ITER = 240_000


def hash_password(pw: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, ITER)
    return f"pbkdf2${ITER}${salt.hex()}${dk.hex()}"


def verify_password(pw: str, stored: str | None) -> bool:
    if not stored:
        return False
    try:
        _, it, salt, dk = stored.split("$")
        test = hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), int(it))
        return hmac.compare_digest(test.hex(), dk)
    except Exception:
        return False


def make_token(user: User) -> str:
    payload = {"sub": str(user.id), "v": user.token_version, "exp": now() + timedelta(days=settings.jwt_days)}
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def _user_from_token(token: str, db: Session) -> User | None:
    try:
        p = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    u = db.get(User, int(p["sub"]))
    if not u or u.disabled or u.token_version != p.get("v"):
        return None
    return u


def _bearer(request: Request) -> str | None:
    h = request.headers.get("authorization", "")
    if h.lower().startswith("bearer "):
        return h[7:]
    return request.query_params.get("token")  # for <audio src> streaming of uploads


def optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    t = _bearer(request)
    return _user_from_token(t, db) if t else None


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    u = optional_user(request, db)
    if not u:
        raise HTTPException(401, "Sign in to continue")
    if not u.last_seen or (now() - aware(u.last_seen)).total_seconds() > 300:
        u.last_seen = now()
        db.commit()
    return u


def admin_user(u: User = Depends(current_user)) -> User:
    if u.role != "admin":
        raise HTTPException(403, "Admins only")
    return u


class RateLimiter:
    def __init__(self):
        self.hits: dict[str, deque] = defaultdict(deque)

    def check(self, key: str, limit: int, window: int = 60):
        q, t = self.hits[key], time.time()
        while q and q[0] < t - window:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(429, "Too many requests, slow down a little")
        q.append(t)


limiter = RateLimiter()
