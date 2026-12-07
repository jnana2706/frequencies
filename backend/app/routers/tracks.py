"""Validation for tracks the client sends back (likes, playlists, history).

Catalogue tracks are stored as a snapshot of their metadata. Upload tracks are
only accepted when they belong to the user (or are referenced from a playlist
the user owns), so nobody can smuggle someone else's private upload.
"""
import re

from fastapi import HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..db import Upload, User

VID = re.compile(r"^[A-Za-z0-9_-]{11}$")


class ArtistIn(BaseModel):
    id: str | None = None
    name: str = Field(max_length=200)


class AlbumIn(BaseModel):
    id: str | None = None
    name: str | None = Field(default=None, max_length=200)


class TrackIn(BaseModel):
    id: str = Field(max_length=64)
    source: str
    videoId: str | None = None
    title: str = Field(max_length=300)
    artists: list[ArtistIn] = []
    album: AlbumIn | None = None
    duration: int | None = None
    thumbnail: str | None = Field(default=None, max_length=600)
    explicit: bool = False


def upload_track(up: Upload) -> dict:
    return {"id": f"up:{up.id}", "source": "upload", "uploadId": up.id, "title": up.title,
            "artists": [{"id": None, "name": up.artist or "Unknown artist"}],
            "album": {"id": None, "name": up.album} if up.album else None,
            "duration": up.duration, "thumbnail": None, "explicit": False, "mime": up.mime}


def clean_track(t: TrackIn, db: Session, u: User | None) -> dict:
    if t.source == "youtube":
        if not t.videoId or not VID.match(t.videoId) or t.id != f"yt:{t.videoId}":
            raise HTTPException(400, "Invalid catalogue track")
        d = t.model_dump()
        d["playable"] = True
        return d
    if t.source == "upload":
        try:
            uid = int(t.id.split(":", 1)[1])
        except (IndexError, ValueError):
            raise HTTPException(400, "Invalid upload track")
        up = db.get(Upload, uid)
        if not up or up.status != "active" or (u and up.user_id != u.id):
            raise HTTPException(404, "Upload not found")
        return upload_track(up)
    raise HTTPException(400, "Unknown track source")
