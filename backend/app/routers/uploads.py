import shutil
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import Upload, User, get_db
from ..security import current_user
from .tracks import upload_track

router = APIRouter(prefix="/api/uploads", tags=["uploads"])
AUDIO_DIR = settings.upload_dir / "audio"
FORMATS = {"mp3": "audio/mpeg", "wav": "audio/wav", "flac": "audio/flac", "m4a": "audio/mp4",
           "ogg": "audio/ogg", "aac": "audio/aac"}


def sniff(head: bytes) -> str | None:
    if head[:3] == b"ID3" or (len(head) > 1 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0 and (head[1] & 0x06)):
        return "mp3"
    if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
        return "wav"
    if head[:4] == b"fLaC":
        return "flac"
    if head[4:8] == b"ftyp":
        return "m4a"
    if head[:4] == b"OggS":
        return "ogg"
    if len(head) > 1 and head[0] == 0xFF and (head[1] & 0xF6) == 0xF0:
        return "aac"
    return None


def remove_user_files(db: Session, user_id: int):
    for up in db.scalars(select(Upload).where(Upload.user_id == user_id)).all():
        (AUDIO_DIR / up.filename).unlink(missing_ok=True)


def used_bytes(db: Session, user_id: int) -> int:
    return db.scalar(select(func.coalesce(func.sum(Upload.size), 0)).where(Upload.user_id == user_id,
                                                                            Upload.status == "active")) or 0


def out(up: Upload) -> dict:
    return upload_track(up) | {"size": up.size, "createdAt": up.created_at.isoformat(), "status": up.status}


@router.get("")
def mine(u: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Upload).where(Upload.user_id == u.id, Upload.status == "active")
                      .order_by(desc(Upload.created_at))).all()
    return {"items": [out(r) for r in rows], "usedBytes": used_bytes(db, u.id),
            "quotaBytes": settings.user_quota_mb * 1024 * 1024, "maxFileBytes": settings.max_upload_mb * 1024 * 1024,
            "formats": list(FORMATS)}


@router.post("")
async def upload(file: UploadFile = File(...), title: str = Form(""), artist: str = Form(""), album: str = Form(""),
                 u: User = Depends(current_user), db: Session = Depends(get_db)):
    limit = settings.max_upload_mb * 1024 * 1024
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    tmp = AUDIO_DIR / f".tmp-{uuid.uuid4().hex}"
    size = 0
    with tmp.open("wb") as f:
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > limit:
                f.close()
                tmp.unlink(missing_ok=True)
                raise HTTPException(413, f"Files must be under {settings.max_upload_mb} MB")
            f.write(chunk)
    with tmp.open("rb") as f:
        kind = sniff(f.read(16))
    if not kind:
        tmp.unlink(missing_ok=True)
        raise HTTPException(415, "Unsupported file. Upload MP3, WAV, FLAC, M4A, OGG or AAC audio.")
    if used_bytes(db, u.id) + size > settings.user_quota_mb * 1024 * 1024:
        tmp.unlink(missing_ok=True)
        raise HTTPException(413, f"Storage full: your quota is {settings.user_quota_mb} MB")
    meta_title, meta_artist, meta_album, duration = "", "", "", None
    try:
        import mutagen
        m = mutagen.File(tmp, easy=True)
        if m is not None:
            duration = int(m.info.length) if getattr(m, "info", None) and m.info.length else None
            g = lambda k: (m.get(k) or [""])[0] if hasattr(m, "get") else ""  # noqa: E731
            meta_title, meta_artist, meta_album = g("title"), g("artist"), g("album")
    except Exception:
        pass
    name = f"{uuid.uuid4().hex}.{kind}"
    shutil.move(tmp, AUDIO_DIR / name)
    base = (file.filename or "Untitled").rsplit(".", 1)[0]
    up = Upload(user_id=u.id, title=(title or meta_title or base)[:200], artist=(artist or meta_artist)[:200],
                album=(album or meta_album)[:200], duration=duration, filename=name, mime=FORMATS[kind], size=size)
    db.add(up)
    db.commit()
    return out(up)


class UploadPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    artist: str | None = Field(default=None, max_length=200)
    album: str | None = Field(default=None, max_length=200)


def _own(db, u, upload_id) -> Upload:
    up = db.get(Upload, upload_id)
    if not up or up.status != "active" or up.user_id != u.id:
        raise HTTPException(404, "Upload not found")
    return up


@router.patch("/{upload_id}")
def edit(upload_id: int, body: UploadPatch, u: User = Depends(current_user), db: Session = Depends(get_db)):
    up = _own(db, u, upload_id)
    for k in ("title", "artist", "album"):
        v = getattr(body, k)
        if v is not None:
            setattr(up, k, v.strip())
    db.commit()
    return out(up)


@router.delete("/{upload_id}")
def delete(upload_id: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    up = _own(db, u, upload_id)
    (AUDIO_DIR / up.filename).unlink(missing_ok=True)
    db.delete(up)
    db.commit()
    return {"ok": True}


@router.get("/{upload_id}/stream")
def stream(upload_id: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    up = db.get(Upload, upload_id)
    if not up or up.status != "active" or (up.user_id != u.id and u.role != "admin"):
        raise HTTPException(404, "Upload not found")
    path = AUDIO_DIR / up.filename
    if not path.exists():
        raise HTTPException(410, "The file is no longer in storage")
    return FileResponse(path, media_type=up.mime, headers={"Cache-Control": "private, max-age=3600"})
