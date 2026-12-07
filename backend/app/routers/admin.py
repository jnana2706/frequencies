import shutil
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import ErrorLog, History, Like, Playlist, Upload, User, get_db, now
from ..providers import get_provider
from ..security import admin_user

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(admin_user)])


@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    day, week = now() - timedelta(days=1), now() - timedelta(days=7)
    c = lambda q: db.scalar(q) or 0  # noqa: E731
    disk = shutil.disk_usage(settings.upload_dir if settings.upload_dir.exists() else ".")
    top = db.execute(select(History.track_id, func.count(History.id).label("n")).where(History.played_at > week)
                     .group_by(History.track_id).order_by(desc("n")).limit(10)).all()
    top_out = [{"track": db.scalar(select(History.track).where(History.track_id == tid).limit(1)), "plays": n}
               for tid, n in top]
    return {
        "users": c(select(func.count(User.id))),
        "activeUsers24h": c(select(func.count(User.id)).where(User.last_seen > day)),
        "newUsers7d": c(select(func.count(User.id)).where(User.created_at > week)),
        "playlists": c(select(func.count(Playlist.id))),
        "publicPlaylists": c(select(func.count(Playlist.id)).where(Playlist.is_public.is_(True))),
        "likes": c(select(func.count(Like.id))),
        "plays7d": c(select(func.count(History.id)).where(History.played_at > week)),
        "uploads": c(select(func.count(Upload.id)).where(Upload.status == "active")),
        "uploadBytes": c(select(func.coalesce(func.sum(Upload.size), 0)).where(Upload.status == "active")),
        "diskFreeBytes": disk.free, "diskTotalBytes": disk.total,
        "topTracks7d": top_out,
        "config": {"provider": settings.catalogue_provider, "location": settings.catalogue_location,
                   "maxUploadMb": settings.max_upload_mb, "userQuotaMb": settings.user_quota_mb,
                   "googleSignIn": bool(settings.google_client_id), "emailRecovery": settings.email_enabled,
                   "database": settings.database_url.split(":", 1)[0], "publicUrl": settings.public_url},
    }


@router.get("/provider")
async def provider_status():
    return await run_in_threadpool(get_provider().status)


@router.get("/users")
def users(q: str = "", db: Session = Depends(get_db)):
    s = select(User).order_by(desc(User.created_at)).limit(200)
    if q:
        s = s.where(User.email.ilike(f"%{q}%") | User.display_name.ilike(f"%{q}%"))
    rows = db.scalars(s).all()
    return [{"id": u.id, "email": u.email, "name": u.display_name, "role": u.role, "disabled": u.disabled,
             "createdAt": u.created_at.isoformat(), "lastSeen": u.last_seen.isoformat() if u.last_seen else None,
             "playlists": db.scalar(select(func.count(Playlist.id)).where(Playlist.user_id == u.id)),
             "uploads": db.scalar(select(func.count(Upload.id)).where(Upload.user_id == u.id))} for u in rows]


class UserPatch(BaseModel):
    role: str | None = None
    disabled: bool | None = None


@router.patch("/users/{user_id}")
def patch_user(user_id: int, body: UserPatch, me: User = Depends(admin_user), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u:
        raise HTTPException(404, "User not found")
    if u.id == me.id and (body.role == "user" or body.disabled):
        raise HTTPException(400, "You can't demote or disable your own admin account")
    if body.role in ("user", "admin"):
        u.role = body.role
    if body.disabled is not None:
        u.disabled = body.disabled
        u.token_version += 1
    db.commit()
    return {"ok": True}


@router.get("/uploads")
def all_uploads(db: Session = Depends(get_db)):
    rows = db.scalars(select(Upload).order_by(desc(Upload.created_at)).limit(300)).all()
    return [{"id": r.id, "title": r.title, "artist": r.artist, "size": r.size, "mime": r.mime, "status": r.status,
             "owner": r.owner.email, "createdAt": r.created_at.isoformat()} for r in rows]


@router.post("/uploads/{upload_id}/remove")
def moderate_upload(upload_id: int, db: Session = Depends(get_db)):
    from .uploads import AUDIO_DIR
    up = db.get(Upload, upload_id)
    if not up:
        raise HTTPException(404, "Upload not found")
    (AUDIO_DIR / up.filename).unlink(missing_ok=True)
    up.status = "removed"
    db.commit()
    return {"ok": True}


@router.get("/playlists")
def all_playlists(db: Session = Depends(get_db)):
    rows = db.scalars(select(Playlist).order_by(desc(Playlist.updated_at)).limit(300)).all()
    return [{"shareId": p.share_id, "name": p.name, "isPublic": p.is_public, "tracks": len(p.tracks),
             "owner": p.owner.email, "updatedAt": p.updated_at.isoformat()} for p in rows]


@router.post("/playlists/{share_id}/make-private")
def make_private(share_id: str, db: Session = Depends(get_db)):
    p = db.scalar(select(Playlist).where(Playlist.share_id == share_id))
    if not p:
        raise HTTPException(404, "Playlist not found")
    p.is_public = False
    db.commit()
    return {"ok": True}


@router.get("/errors")
def errors(db: Session = Depends(get_db)):
    rows = db.scalars(select(ErrorLog).order_by(desc(ErrorLog.at)).limit(100)).all()
    return [{"at": r.at.isoformat(), "path": r.path, "message": r.message} for r in rows]
