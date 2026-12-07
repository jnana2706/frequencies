from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import delete, desc, select
from sqlalchemy.orm import Session

from ..db import History, Like, SavedItem, User, get_db
from ..security import current_user
from .tracks import TrackIn, clean_track

router = APIRouter(prefix="/api/library", tags=["library"])


@router.get("/likes")
def likes(u: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Like).where(Like.user_id == u.id).order_by(desc(Like.created_at))).all()
    return [{**r.track, "liked_at": r.created_at.isoformat()} for r in rows]


@router.get("/likes/ids")
def like_ids(u: User = Depends(current_user), db: Session = Depends(get_db)):
    return list(db.scalars(select(Like.track_id).where(Like.user_id == u.id)).all())


@router.post("/likes")
def like(t: TrackIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    tr = clean_track(t, db, u)
    if not db.scalar(select(Like).where(Like.user_id == u.id, Like.track_id == tr["id"])):
        db.add(Like(user_id=u.id, track_id=tr["id"], track=tr))
        db.commit()
    return {"liked": True}


@router.delete("/likes/{track_id}")
def unlike(track_id: str, u: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(Like).where(Like.user_id == u.id, Like.track_id == track_id))
    db.commit()
    return {"liked": False}


class SaveIn(BaseModel):
    kind: str
    id: str
    title: str
    subtitle: str | None = ""
    thumbnail: str | None = None


@router.get("/saved")
def saved(kind: str | None = None, u: User = Depends(current_user), db: Session = Depends(get_db)):
    q = select(SavedItem).where(SavedItem.user_id == u.id)
    if kind:
        q = q.where(SavedItem.kind == kind)
    return [r.item for r in db.scalars(q.order_by(desc(SavedItem.created_at))).all()]


@router.post("/saved")
def save(body: SaveIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.kind not in ("artist", "album", "playlist"):
        raise HTTPException(400, "kind must be artist, album or playlist")
    item = {"type": body.kind, "id": body.id, "title": body.title[:200], "subtitle": (body.subtitle or "")[:200],
            "thumbnail": body.thumbnail}
    if not db.scalar(select(SavedItem).where(SavedItem.user_id == u.id, SavedItem.kind == body.kind,
                                             SavedItem.item_id == body.id)):
        db.add(SavedItem(user_id=u.id, kind=body.kind, item_id=body.id, item=item))
        db.commit()
    return {"saved": True}


@router.delete("/saved/{kind}/{item_id}")
def unsave(kind: str, item_id: str, u: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(SavedItem).where(SavedItem.user_id == u.id, SavedItem.kind == kind,
                                       SavedItem.item_id == item_id))
    db.commit()
    return {"saved": False}


@router.get("/history")
def history(limit: int = 50, u: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(History).where(History.user_id == u.id).order_by(desc(History.played_at))
                      .limit(min(limit, 200))).all()
    return [{**r.track, "played_at": r.played_at.isoformat()} for r in rows]


@router.post("/history")
def add_history(t: TrackIn, u: User = Depends(current_user), db: Session = Depends(get_db)):
    if (u.settings or {}).get("private_history"):
        return {"recorded": False}
    tr = clean_track(t, db, u)
    last = db.scalar(select(History).where(History.user_id == u.id).order_by(desc(History.played_at)).limit(1))
    if not last or last.track_id != tr["id"]:
        db.add(History(user_id=u.id, track_id=tr["id"], track=tr))
        db.commit()
    return {"recorded": True}


@router.delete("/history")
def clear_history(u: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(History).where(History.user_id == u.id))
    db.commit()
    return {"ok": True}


@router.get("/summary")
def summary(u: User = Depends(current_user), db: Session = Depends(get_db)):
    from sqlalchemy import func
    from ..db import Playlist, Upload
    c = lambda m, *w: db.scalar(select(func.count(m.id)).where(m.user_id == u.id, *w))  # noqa: E731
    return {"likes": c(Like), "playlists": c(Playlist), "history": c(History),
            "uploads": c(Upload, Upload.status == "active"),
            "artists": c(SavedItem, SavedItem.kind == "artist"), "albums": c(SavedItem, SavedItem.kind == "album")}
