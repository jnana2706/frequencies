from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool

from ..config import settings
from ..providers import get_provider
from ..security import limiter

router = APIRouter(prefix="/api/catalog", tags=["catalog"])


async def _call(request: Request, fn, *args):
    limiter.check(f"cat:{request.client.host if request.client else ''}", settings.rate_limit_per_min)
    try:
        return await run_in_threadpool(fn, *args)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(502, f"Music catalogue is unavailable right now ({type(e).__name__})")


@router.get("/search")
async def search(request: Request, q: str = Query(min_length=1, max_length=120), type: str | None = None,
                 limit: int = Query(20, ge=1, le=50)):
    if type not in (None, "", "all", "songs", "artists", "albums", "playlists"):
        raise HTTPException(400, "Unknown search type")
    return await _call(request, get_provider().search, q.strip(), None if type in (None, "", "all") else type, limit)


@router.get("/suggest")
async def suggest(request: Request, q: str = Query(min_length=1, max_length=80)):
    return await _call(request, get_provider().suggestions, q.strip())


@router.get("/home")
async def home(request: Request):
    return await _call(request, get_provider().home)


@router.get("/charts")
async def charts(request: Request, country: str = Query("IN", min_length=2, max_length=2)):
    return await _call(request, get_provider().charts, country.upper())


@router.get("/moods")
async def moods(request: Request):
    return await _call(request, get_provider().moods)


@router.get("/moods/{params}")
async def mood_playlists(request: Request, params: str):
    return await _call(request, get_provider().mood_playlists, params)


@router.get("/new-releases")
async def new_releases(request: Request):
    return await _call(request, get_provider().new_releases)


@router.get("/artist/{artist_id}")
async def artist(request: Request, artist_id: str):
    return await _call(request, get_provider().artist, artist_id)


@router.get("/album/{album_id}")
async def album(request: Request, album_id: str):
    return await _call(request, get_provider().album, album_id)


@router.get("/playlist/{playlist_id}")
async def playlist(request: Request, playlist_id: str, limit: int = Query(100, ge=1, le=300)):
    return await _call(request, get_provider().playlist, playlist_id, limit)


@router.get("/up-next/{video_id}")
async def up_next(request: Request, video_id: str, hint: str | None = Query(None, max_length=200)):
    return await _call(request, get_provider().up_next, video_id, hint)


@router.get("/lyrics/{video_id}")
async def lyrics(request: Request, video_id: str):
    return await _call(request, get_provider().lyrics, video_id)
