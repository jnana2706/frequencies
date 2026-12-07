import logging
import traceback

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import settings
from .db import ErrorLog, SessionLocal, init_db
from .routers import admin, auth, catalog, library, playlists, uploads

log = logging.getLogger("frequencies")
app = FastAPI(title="Frequencies API", version="1.0.0", docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=False,
                   allow_methods=["*"], allow_headers=["*"], expose_headers=["Content-Disposition"])


@app.on_event("startup")
def _startup():
    init_db()
    settings.upload_dir.mkdir(parents=True, exist_ok=True)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    try:
        resp = await call_next(request)
    except Exception as e:  # log unexpected errors for the admin dashboard
        log.exception("unhandled")
        with SessionLocal() as db:
            db.add(ErrorLog(path=str(request.url.path)[:300], message=f"{e}\n{traceback.format_exc()[-1500:]}"))
            db.commit()
        return JSONResponse({"detail": "Something went wrong on our side"}, status_code=500)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return resp


for r in (auth.router, catalog.router, library.router, playlists.router, playlists.scan_router, uploads.router,
          admin.router):
    app.include_router(r)


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/config")
def config():
    return {"googleClientId": settings.google_client_id or None, "emailRecovery": settings.email_enabled,
            "publicUrl": settings.public_url, "maxUploadMb": settings.max_upload_mb,
            "provider": settings.catalogue_provider}


# ---- single-page app (built web frontend) --------------------------------
STATIC = settings.static_dir
if (STATIC / "assets").exists():
    app.mount("/assets", StaticFiles(directory=STATIC / "assets"), name="assets")


@app.exception_handler(StarletteHTTPException)
async def spa_fallback(request: Request, exc: StarletteHTTPException):
    if exc.status_code == 404 and not request.url.path.startswith("/api") and (STATIC / "index.html").exists():
        f = STATIC / request.url.path.lstrip("/")
        if request.url.path != "/" and f.is_file() and STATIC in f.resolve().parents:
            return FileResponse(f)
        return FileResponse(STATIC / "index.html", headers={"Cache-Control": "no-cache"})
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=getattr(exc, "headers", None))
