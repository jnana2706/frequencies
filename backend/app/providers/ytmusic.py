"""YouTube Music catalogue adapter built on sigma67/ytmusicapi.

ytmusicapi supplies METADATA only (search, artists, albums, playlists, charts,
moods, lyrics, up-next). Frequencies never downloads or re-streams YouTube
audio. Playback of catalogue tracks happens client-side through the official
YouTube IFrame Player API using the videoId, which YouTube permits for embeds.
"""
from __future__ import annotations
import threading
import time
from typing import Any

from ytmusicapi import YTMusic

from .base import CatalogueProvider


def _thumb(item: dict[str, Any], size: int = 544) -> str | None:
    th = item.get("thumbnails") or item.get("thumbnail") or []
    if isinstance(th, dict):
        th = th.get("thumbnails", [])
    if not th:
        return None
    url = th[-1].get("url")
    if url and "googleusercontent.com" in url and "=w" in url:
        url = url.split("=w")[0] + f"=w{size}-h{size}-l90-rj"
    return url


def _secs(item: dict[str, Any]) -> int | None:
    if item.get("duration_seconds"):
        return int(item["duration_seconds"])
    d = item.get("duration") or item.get("length")
    if isinstance(d, str) and ":" in d:
        parts = [int(p) for p in d.split(":") if p.isdigit()]
        total = 0
        for p in parts:
            total = total * 60 + p
        return total
    return None


def _artists(item: dict[str, Any]) -> list[dict[str, Any]]:
    out = []
    for a in item.get("artists") or []:
        if a and a.get("name"):
            out.append({"id": a.get("id"), "name": a["name"]})
    if not out and item.get("artist"):
        a = item["artist"]
        if isinstance(a, list):
            out = [{"id": x.get("id"), "name": x.get("name")} for x in a]
        elif isinstance(a, str):
            out = [{"id": None, "name": a}]
    return out


def track(item: dict[str, Any], album: dict[str, Any] | None = None, thumb: str | None = None) -> dict[str, Any] | None:
    vid = item.get("videoId")
    if not vid:
        return None
    alb = item.get("album")
    return {
        "id": f"yt:{vid}",
        "source": "youtube",
        "videoId": vid,
        "title": item.get("title") or "Untitled",
        "artists": _artists(item),
        "album": ({"id": alb.get("id"), "name": alb.get("name")} if isinstance(alb, dict) else album),
        "duration": _secs(item),
        "thumbnail": _thumb(item, 226) or thumb or f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
        "explicit": bool(item.get("isExplicit")),
        "playable": item.get("isAvailable", True) is not False,
    }


def collection(item: dict[str, Any], kind: str | None = None) -> dict[str, Any] | None:
    if kind is None:
        if item.get("playlistId") and not item.get("browseId", "").startswith("MPRE"):
            kind = "playlist"
        elif str(item.get("browseId", "")).startswith("MPRE"):
            kind = "album"
        elif str(item.get("browseId", "")).startswith("UC"):
            kind = "artist"
        else:
            return None
    cid = item.get("playlistId") if kind == "playlist" else item.get("browseId")
    if kind == "playlist" and not cid and item.get("browseId", "").startswith("VL"):
        cid = item["browseId"][2:]
    if not cid:
        return None
    sub = item.get("description") or item.get("subscribers") or item.get("year") or item.get("type") or ""
    if kind == "album" and item.get("artists"):
        sub = ", ".join(a["name"] for a in _artists(item))
    if kind == "playlist" and item.get("author"):
        au = item["author"]
        sub = au if isinstance(au, str) else ", ".join(a.get("name", "") for a in au if a)
    if kind == "artist" and item.get("subscribers"):
        sub = f"{item['subscribers']} subscribers"
    return {
        "type": kind,
        "id": cid,
        "title": item.get("title") or item.get("artist") or "",
        "subtitle": str(sub)[:120],
        "thumbnail": _thumb(item),
    }


def _any(item: dict[str, Any]) -> dict[str, Any] | None:
    if item.get("videoId") and item.get("resultType") not in ("album", "playlist", "artist"):
        return track(item)
    rt = item.get("resultType")
    if rt in ("album", "playlist", "artist"):
        if rt == "artist" and not item.get("title"):
            name = item.get("artist") or (item.get("artists") or [{}])[0].get("name")
            bid = item.get("browseId") or (item.get("artists") or [{}])[0].get("id")
            item = {**item, "title": name, "browseId": bid}
        return collection(item, rt)
    return collection(item)


class _TTLCache:
    def __init__(self, ttl: int):
        self.ttl, self.data, self.lock = ttl, {}, threading.Lock()

    def get(self, key):
        with self.lock:
            v = self.data.get(key)
            if v and v[0] > time.time():
                return v[1]
            return None

    def set(self, key, value):
        with self.lock:
            if len(self.data) > 2000:
                self.data.clear()
            self.data[key] = (time.time() + self.ttl, value)


class YTMusicProvider(CatalogueProvider):
    name = "youtube-music (ytmusicapi)"

    def __init__(self, language: str = "en", location: str = "IN"):
        self.language, self.location = language, location
        self._local = threading.local()
        self.cache = _TTLCache(600)
        self.last_error: str | None = None

    @property
    def yt(self) -> YTMusic:
        if not hasattr(self._local, "yt"):
            self._local.yt = YTMusic(language=self.language, location=self.location)
        return self._local.yt

    def _cached(self, key, fn):
        v = self.cache.get(key)
        if v is not None:
            return v
        try:
            v = fn()
            self.last_error = None
        except Exception as e:  # provider failures surface as 502 upstream
            self.last_error = f"{type(e).__name__}: {e}"[:300]
            raise
        self.cache.set(key, v)
        return v

    # --- search -----------------------------------------------------------
    def search(self, q, kind=None, limit=20):
        filt = {"songs": "songs", "artists": "artists", "albums": "albums",
                "playlists": "community_playlists", "videos": "videos"}.get(kind or "")

        def run():
            raw = self.yt.search(q, filter=filt, limit=limit) if filt else self.yt.search(q, limit=limit)
            out: dict[str, list] = {"top": [], "songs": [], "artists": [], "albums": [], "playlists": []}
            for r in raw:
                n = _any(r)
                if not n:
                    continue
                if r.get("category") == "Top result":
                    out["top"].append(n)
                    continue
                key = {"song": "songs", "video": "songs", "artist": "artists", "album": "albums",
                       "playlist": "playlists"}.get(r.get("resultType", ""), None)
                if key:
                    out[key].append(n)
            if not filt:
                # mixed search omits song artists; take songs from the songs-filtered search
                songs = [x for x in (track(r) for r in self.yt.search(q, filter="songs", limit=limit)) if x]
                if songs:
                    out["songs"] = songs
            return out
        return self._cached(("s", q.lower(), kind, limit), run)

    def suggestions(self, q):
        return self._cached(("sg", q.lower()), lambda: self.yt.get_search_suggestions(q)[:8])

    # --- discovery ----------------------------------------------------------
    def home(self):
        def run():
            secs = []
            for s in self.yt.get_home(limit=8):
                items = [x for x in (_any(c) for c in s.get("contents", [])) if x]
                if items:
                    secs.append({"title": s.get("title", ""), "items": items[:12]})
            return secs
        return self._cached(("home",), run)

    def charts(self, country="IN"):
        def run():
            ch = self.yt.get_charts(country)
            vids = ch.get("videos")
            vids = vids if isinstance(vids, list) else (vids or {}).get("items", [])
            arts = ch.get("artists")
            arts = arts if isinstance(arts, list) else (arts or {}).get("items", [])
            return {
                "playlists": [x for x in (collection(v, "playlist") for v in vids) if x],
                "artists": [x for x in (collection({**a, "subscribers": a.get("subscribers")}, "artist") for a in arts) if x][:20],
            }
        return self._cached(("charts", country), run)

    def moods(self):
        def run():
            out = []
            for group, cats in self.yt.get_mood_categories().items():
                for c in cats:
                    out.append({"group": group, "title": c["title"], "params": c["params"]})
            return out
        return self._cached(("moods",), run)

    def mood_playlists(self, params):
        return self._cached(("mood", params), lambda: [x for x in (collection(p, "playlist") for p in self.yt.get_mood_playlists(params)) if x])

    def new_releases(self):
        def run():
            ex = self.yt.get_explore()
            return [x for x in (collection(a, "album") for a in ex.get("new_releases", [])) if x]
        return self._cached(("new",), run)

    # --- entities -----------------------------------------------------------
    def artist(self, artist_id):
        def run():
            a = self.yt.get_artist(artist_id)
            songs = [x for x in (track(s) for s in (a.get("songs") or {}).get("results", [])) if x]
            albums = [x for x in (collection(al, "album") for al in (a.get("albums") or {}).get("results", [])) if x]
            singles = [x for x in (collection(al, "album") for al in (a.get("singles") or {}).get("results", [])) if x]
            related = [x for x in (collection(r, "artist") for r in (a.get("related") or {}).get("results", [])) if x]
            return {"id": artist_id, "name": a.get("name"), "description": a.get("description"),
                    "thumbnail": _thumb(a, 800), "subscribers": a.get("subscribers"),
                    "songs": songs, "albums": albums, "singles": singles, "related": related}
        return self._cached(("artist", artist_id), run)

    def album(self, album_id):
        def run():
            a = self.yt.get_album(album_id)
            thumb = _thumb(a)
            alb = {"id": album_id, "name": a.get("title")}
            tracks = [x for x in (track(t, alb, thumb) for t in a.get("tracks", [])) if x]
            for t in tracks:
                t["thumbnail"] = thumb or t["thumbnail"]
                if not t["artists"]:
                    t["artists"] = _artists(a)
            return {"id": album_id, "title": a.get("title"), "artists": _artists(a), "year": a.get("year"),
                    "type": a.get("type"), "thumbnail": thumb, "description": a.get("description"),
                    "trackCount": a.get("trackCount"), "duration": a.get("duration"), "tracks": tracks}
        return self._cached(("album", album_id), run)

    def playlist(self, playlist_id, limit=100):
        def run():
            p = self.yt.get_playlist(playlist_id, limit=limit)
            au = p.get("author")
            return {"id": playlist_id, "title": p.get("title"), "description": p.get("description"),
                    "author": au.get("name") if isinstance(au, dict) else au, "thumbnail": _thumb(p),
                    "trackCount": p.get("trackCount"),
                    "tracks": [x for x in (track(t) for t in p.get("tracks", [])) if x]}
        return self._cached(("pl", playlist_id, limit), run)

    def up_next(self, video_id, hint: str | None = None):
        def run():
            try:
                w = self.yt.get_watch_playlist(videoId=video_id, limit=25)
                tracks = [x for x in (track(t) for t in w.get("tracks", [])) if x]
                if len(tracks) > 1:
                    return tracks
            except Exception as e:
                self.last_error = f"watch_playlist: {type(e).__name__}"
            # Fallback radio: songs related by artist/title search (still real catalogue data)
            if not hint:
                return []
            res = self.yt.search(hint, filter="songs", limit=25)
            return [x for x in (track(r) for r in res) if x and x["videoId"] != video_id]
        return self._cached(("next", video_id, hint), run)

    def lyrics(self, video_id):
        def run():
            try:
                w = self.yt.get_watch_playlist(videoId=video_id, limit=1)
            except Exception:
                return {"text": None, "source": None, "unavailable": True}
            if not w.get("lyrics"):
                return {"text": None, "source": None}
            ly = self.yt.get_lyrics(w["lyrics"])
            return {"text": ly.get("lyrics"), "source": ly.get("source")}
        return self._cached(("ly", video_id), run)

    def status(self):
        t0 = time.time()
        try:
            self.yt.get_search_suggestions("music")
            return {"provider": self.name, "ok": True, "latency_ms": int((time.time() - t0) * 1000),
                    "last_error": self.last_error}
        except Exception as e:
            return {"provider": self.name, "ok": False, "error": str(e)[:300]}
