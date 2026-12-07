# Frequencies

**Play. Discover. Feel the Music.**

Frequencies is a music streaming platform: a responsive website and an Android app (APK) that share one backend, one account system and one library.

| Layer | Tech |
|---|---|
| Website | React 18 + TypeScript + Vite + Tailwind CSS, Zustand state, React Router |
| Android | Capacitor 7 (WebView shell around the same web app, native share / files / back button / status bar / splash) |
| Backend | FastAPI (Python 3.12), SQLAlchemy (SQLite locally, PostgreSQL in production), JWT auth |
| Catalogue | [sigma67/ytmusicapi](https://github.com/sigma67/ytmusicapi) through a provider adapter (`backend/app/providers/`) |
| Playback | Official YouTube IFrame Player API for catalogue tracks; HTML5 audio for user uploads |

## What's real (no fake data)

* **Search** – songs, artists, albums, playlists, plus live suggestions (ytmusicapi `search`, `get_search_suggestions`).
* **Discovery** – home shelves (`get_home`), charts by country (`get_charts`), new releases (`get_explore`), moods & genres (`get_mood_categories` / `get_mood_playlists`).
* **Pages** – artist (`get_artist`), album (`get_album`), catalogue playlist (`get_playlist`), lyrics where available (`get_lyrics`), up-next radio (`get_watch_playlist`, falling back to a related-songs search).
* **Player** – persistent across pages: play/pause, next/previous, seek, volume/mute, shuffle, repeat off/all/one, queue (play next, add, remove, jump), expanded "Now Playing" view, lock-screen/media keys via the Media Session API, queue restored after reload.
* **Accounts** – email + password (PBKDF2-hashed), JWT sessions, sign out everywhere, change password, delete account. Google sign-in and password-recovery email switch on automatically when `GOOGLE_CLIENT_ID` / `SMTP_*` are set; otherwise those buttons are hidden, never dead.
* **Library** – Liked Songs, followed artists, saved albums and playlists, Recently Played (with a private-listening switch).
* **Playlists** – create, rename, describe, public/private, custom artwork, add/remove, reorder, duplicate, delete, public share link `/p/<id>`.
* **Exports** – CSV (UTF-8 with BOM, opens cleanly in Excel), high-res QR PNG, and the original **Frequencies Wave Code** (23-bar sound-wave code encoding the playlist's share id). "Scan a Code" decodes a Wave Code image back to the playlist.
* **Uploads** – MP3, WAV, FLAC, M4A, OGG, AAC; magic-byte validation, size limit and per-user quota, tag reading (mutagen), progress bars, edit metadata, delete, private streaming with HTTP range support.
* **Admin** – users (promote/demote, disable), upload moderation, playlist moderation, plays/users stats, top tracks, storage, provider health check, server error log. The first account (or any email in `ADMIN_EMAILS`) is admin.
* **Guests** can browse and search everything; listening, liking, playlists and uploads require an account.

## Playback and licensing

ytmusicapi supplies **metadata only**. Frequencies never downloads, rips or re-hosts YouTube audio. Catalogue tracks play inside the official YouTube embedded player (visible in the player bar and Now Playing view, as YouTube's embed rules require). Some tracks are blocked from embedded playback by their rights holders; the player shows the reason and skips to the next track. User uploads must be audio the uploader owns or has rights to, and admins can remove any upload.

## Run locally

```bash
# backend
cd backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000          # http://localhost:8000/api/docs

# website (dev server proxies /api to :8000)
cd ../web
npm install
npm run dev                                         # http://localhost:5173
```

Production-style single server: `cd web && npx vite build && cp -r dist ../backend/static`, then run uvicorn; the backend serves the site and the API on one port.

Tests: `bash backend/smoke.sh` (end-to-end API check) and `cd web && npm test`.

## Deploy (Render, free tier)

`render.yaml` is a Blueprint: a Docker web service (builds the site, then serves site + API) and a PostgreSQL database.

1. New → Blueprint → pick this repo.
2. Set `PUBLIC_URL` to the service URL (e.g. `https://frequencies-music.onrender.com`) and optionally `ADMIN_EMAILS`.
3. Deploy. Health check: `/api/health`.

Free-tier caveats: the service sleeps after ~15 min idle (first request takes ~30–60 s to wake); Render's free Postgres expires after 30 days unless upgraded; uploaded audio lives on the container disk and is lost on redeploy/restart unless you attach a persistent disk (paid) and point `UPLOAD_DIR` at it.

## Android APK

The app loads the deployed site (`server.url` in `web/capacitor.config.ts`), so website and app are always the same version on the same backend. An offline screen is bundled.

```bash
cd web
npm install && npx vite build
FREQ_SERVER_URL=https://your-service.onrender.com npx cap sync android
cd android && ./gradlew assembleRelease     # needs JDK 17+ and Android SDK 35
```

Signing: create `web/android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) – it's git-ignored. If you change the domain, also update `server_host` in `android/app/src/main/res/values/strings.xml` so `/p/<id>` links open in the app.

Native features: Android share sheet, saving exports to Documents/Frequencies, hardware back button (closes Now Playing, then navigates back, then minimises), status-bar theming, splash screen, camera capture for Wave Code scanning, deep links for shared playlists.

Known Android limits: background playback of YouTube catalogue tracks stops when the app is backgrounded or the screen is off (YouTube's embedded player pauses in background WebViews; continuing it would break YouTube's terms). Uploaded tracks use HTML5 audio. Test on a real device before publishing.

## Project layout

```
backend/app/main.py            FastAPI app, SPA fallback, security headers, error log
backend/app/providers/         CatalogueProvider contract + ytmusicapi adapter (swap providers here)
backend/app/routers/           auth, catalog, library, playlists (+ exports, scan), uploads, admin
backend/app/exports.py         CSV, QR, Wave Code encode/decode
web/src/player/engine.ts       YouTube IFrame + HTML5 audio engine
web/src/store/                 auth, player, library, ui, toast stores
web/src/pages/                 every screen
web/android/                   Capacitor Android project
```
