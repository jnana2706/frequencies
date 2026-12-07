import io
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response
from PIL import Image
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from .. import exports
from ..config import settings
from ..db import Playlist, PlaylistTrack, User, get_db, now
from ..security import current_user, optional_user
from .tracks import TrackIn, clean_track

router = APIRouter(prefix="/api/playlists", tags=["playlists"])
ART_DIR = settings.upload_dir / "artwork"


def share_url(p: Playlist) -> str:
    return f"{settings.public_url}/p/{p.share_id}"


def art_url(p: Playlist) -> str | None:
    return f"/api/playlists/{p.share_id}/artwork?v={int(p.updated_at.timestamp())}" if p.artwork_path else None


def out(p: Playlist, with_tracks=False, viewer: User | None = None) -> dict:
    tracks = [t.track | {"entryId": t.id} for t in p.tracks]
    cover = art_url(p) or next((t.get("thumbnail") for t in tracks if t.get("thumbnail")), None)
    d = {"id": p.id, "shareId": p.share_id, "name": p.name, "description": p.description,
         "isPublic": p.is_public, "artwork": cover, "customArtwork": bool(p.artwork_path),
         "trackCount": len(tracks), "duration": sum(t.get("duration") or 0 for t in tracks),
         "owner": {"id": p.owner.id, "name": p.owner.display_name},
         "isOwner": bool(viewer and viewer.id == p.user_id), "shareUrl": share_url(p),
         "createdAt": p.created_at.isoformat(), "updatedAt": p.updated_at.isoformat()}
    if with_tracks:
        d["tracks"] = tracks
    return d


def own(db: Session, u: User, share_id: str) -> Playlist:
    p = db.scalar(select(Playlist).where(Playlist.share_id == share_id))
    if not p or p.user_id != u.id:
        raise HTTPException(404, "Playlist not found")
    return p


def visible(db: Session, viewer: User | None, share_id: str) -> Playlist:
    p = db.scalar(select(Playlist).where(Playlist.share_id == share_id))
    if not p or (not p.is_public and (not viewer or (viewer.id != p.user_id and viewer.role != "admin"))):
        raise HTTPException(404, "This playlist is private or doesn't exist")
    return p


class PlaylistIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=1000)
    isPublic: bool = False


class PlaylistPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    isPublic: bool | None = None


@router.get("")
def mine(u: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Playlist).where(Playlist.user_id == u.id).order_by(desc(Playlist.updated_at))).all()
    return [out(p, viewer=u) for p in rows]


@router.post("")
def create(body: PlaylistIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if db.scalar(select(func.count(Playlist.id)).where(Playlist.user_id == u.id)) >= 500:
        raise HTTPException(400, "Playlist limit reached")
    p = Playlist(user_id=u.id, name=body.name.strip(), description=body.description, is_public=body.isPublic)
    db.add(p)
    db.commit()
    db.refresh(p)
    return out(p, True, u)


@router.get("/{share_id}")
def get(share_id: str, viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    return out(visible(db, viewer, share_id), True, viewer)


@router.patch("/{share_id}")
def patch(share_id: str, body: PlaylistPatch, u: User = Depends(current_user), db: Session = Depends(get_db)):
    p = own(db, u, share_id)
    if body.name is not None:
        p.name = body.name.strip()
    if body.description is not None:
        p.description = body.description
    if body.isPublic is not None:
        p.is_public = body.isPublic
    p.updated_at = now()
    db.commit()
    return out(p, True, u)


@router.delete("/{share_id}")
def remove(share_id: str, u: User = Depends(current_user), db: Session = Depends(get_db)):
    p = own(db, u, share_id)
    if p.artwork_path:
        (ART_DIR / p.artwork_path).unlink(missing_ok=True)
    db.delete(p)
    db.commit()
    return {"ok": True}


@router.post("/{share_id}/duplicate")
def duplicate(share_id: str, u: User = Depends(current_user), db: Session = Depends(get_db)):
    src = visible(db, u, share_id)
    p = Playlist(user_id=u.id, name=f"{src.name} (copy)"[:120], description=src.description, is_public=False)
    db.add(p)
    db.flush()
    for i, t in enumerate(src.tracks):
        if t.track.get("source") == "upload" and src.user_id != u.id:
            continue
        db.add(PlaylistTrack(playlist_id=p.id, position=i, track_id=t.track_id, track=t.track))
    db.commit()
    db.refresh(p)
    return out(p, True, u)


class AddTracksIn(BaseModel):
    tracks: list[TrackIn] = Field(min_length=1, max_length=300)
    allowDuplicates: bool = False


@router.post("/{share_id}/tracks")
def add_tracks(share_id: str, body: AddTracksIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    p = own(db, u, share_id)
    existing = {t.track_id for t in p.tracks}
    pos = len(p.tracks)
    added = 0
    for t in body.tracks:
        tr = clean_track(t, db, u)
        if tr["id"] in existing and not body.allowDuplicates:
            continue
        if pos >= 2000:
            raise HTTPException(400, "Playlists can hold up to 2000 tracks")
        p.tracks.append(PlaylistTrack(position=pos, track_id=tr["id"], track=tr))
        existing.add(tr["id"])
        pos += 1
        added += 1
    p.updated_at = now()
    db.commit()
    return {"added": added, "playlist": out(p, True, u)}


@router.delete("/{share_id}/tracks/{entry_id}")
def remove_track(share_id: str, entry_id: int, u: User = Depends(current_user), db: Session = Depends(get_db)):
    p = own(db, u, share_id)
    p.tracks = [t for t in p.tracks if t.id != entry_id]
    for i, t in enumerate(p.tracks):
        t.position = i
    p.updated_at = now()
    db.commit()
    return out(p, True, u)


class ReorderIn(BaseModel):
    entryIds: list[int]


@router.put("/{share_id}/order")
def reorder(share_id: str, body: ReorderIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    p = own(db, u, share_id)
    by_id = {t.id: t for t in p.tracks}
    if sorted(body.entryIds) != sorted(by_id):
        raise HTTPException(400, "Order must list every track in the playlist exactly once")
    for i, eid in enumerate(body.entryIds):
        by_id[eid].position = i
    p.updated_at = now()
    db.commit()
    db.refresh(p)
    return out(p, True, u)


@router.post("/{share_id}/artwork")
async def set_artwork(share_id: str, file: UploadFile = File(...), u: User = Depends(current_user),
                      db: Session = Depends(get_db)):
    p = own(db, u, share_id)
    data = await file.read(6 * 1024 * 1024 + 1)
    if len(data) > 6 * 1024 * 1024:
        raise HTTPException(413, "Artwork must be under 6 MB")
    try:
        img = Image.open(io.BytesIO(data))
        img = img.convert("RGB")
    except Exception:
        raise HTTPException(400, "Artwork must be a JPEG, PNG or WebP image")
    s = min(img.size)
    img = img.crop(((img.width - s) // 2, (img.height - s) // 2, (img.width + s) // 2, (img.height + s) // 2))
    img = img.resize((640, 640))
    ART_DIR.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.jpg"
    img.save(ART_DIR / name, "JPEG", quality=88)
    if p.artwork_path:
        (ART_DIR / p.artwork_path).unlink(missing_ok=True)
    p.artwork_path = name
    p.updated_at = now()
    db.commit()
    return out(p, True, u)


@router.delete("/{share_id}/artwork")
def clear_artwork(share_id: str, u: User = Depends(current_user), db: Session = Depends(get_db)):
    p = own(db, u, share_id)
    if p.artwork_path:
        (ART_DIR / p.artwork_path).unlink(missing_ok=True)
    p.artwork_path = None
    p.updated_at = now()
    db.commit()
    return out(p, True, u)


@router.get("/{share_id}/artwork")
def artwork(share_id: str, viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    p = visible(db, viewer, share_id)
    if not p.artwork_path or not (ART_DIR / p.artwork_path).exists():
        raise HTTPException(404, "No artwork")
    return FileResponse(ART_DIR / p.artwork_path, media_type="image/jpeg",
                        headers={"Cache-Control": "public, max-age=86400"})


def _fname(p: Playlist, ext: str) -> str:
    safe = "".join(c if c.isalnum() or c in " -_" else "_" for c in p.name).strip() or "playlist"
    return f'attachment; filename="{safe[:60]}.{ext}"'


@router.get("/{share_id}/export.csv")
def export_csv(share_id: str, viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    p = visible(db, viewer, share_id)
    return Response(exports.playlist_csv(p.name, [t.track for t in p.tracks]), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": _fname(p, "csv")})


@router.get("/{share_id}/qr.png")
def export_qr(share_id: str, viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    p = visible(db, viewer, share_id)
    return Response(exports.qr_png(share_url(p), p.name), media_type="image/png",
                    headers={"Content-Disposition": _fname(p, "qr.png")})


@router.get("/{share_id}/wavecode.png")
def export_wave(share_id: str, viewer: User | None = Depends(optional_user), db: Session = Depends(get_db)):
    p = visible(db, viewer, share_id)
    return Response(exports.wave_png(p.share_id, p.name), media_type="image/png",
                    headers={"Content-Disposition": _fname(p, "wavecode.png")})


scan_router = APIRouter(prefix="/api/scan", tags=["scan"])


@scan_router.post("/wavecode")
async def scan_wave(file: UploadFile = File(...), viewer: User | None = Depends(optional_user),
                    db: Session = Depends(get_db)):
    data = await file.read(8 * 1024 * 1024)
    try:
        sid = exports.decode_wave(data)
    except Exception:
        sid = None
    if not sid:
        raise HTTPException(422, "Couldn't read a Wave Code in that image. Use the exported PNG or a sharp screenshot.")
    p = db.scalar(select(Playlist).where(Playlist.share_id == sid))
    if not p or (not p.is_public and (not viewer or viewer.id != p.user_id)):
        raise HTTPException(404, "That code points to a private or deleted playlist")
    return {"shareId": sid, "name": p.name}
