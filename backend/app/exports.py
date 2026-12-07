"""Playlist export utilities: CSV, QR PNG and the original Frequencies Wave Code.

Wave Code: an original Frequencies design (not a Spotify Code). The playlist's
11-character share id (base64url, 66 bits) is encoded as 23 bars, 3 bits each
(8 height levels), framed by two full-height calibration bars. decode_wave()
reads the bars back from a clean PNG/screenshot so the in-app scanner can open
the playlist.
"""
from __future__ import annotations
import csv
import io
from typing import Iterable

import qrcode
from PIL import Image, ImageDraw, ImageFont, ImageOps

B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
N_BARS = 23
LEVELS = 8
BG = (10, 14, 20)
GREEN = (30, 215, 96)


def playlist_csv(name: str, tracks: Iterable[dict]) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf, quoting=csv.QUOTE_MINIMAL, lineterminator="\r\n")
    w.writerow(["#", "Title", "Artist", "Album", "Duration", "Duration (s)", "Source", "Track ID", "URL"])
    for i, t in enumerate(tracks, 1):
        d = t.get("duration")
        dur = f"{d // 60}:{d % 60:02d}" if isinstance(d, int) else ""
        url = f"https://music.youtube.com/watch?v={t['videoId']}" if t.get("videoId") else ""
        w.writerow([i, t.get("title", ""), ", ".join(a.get("name", "") for a in t.get("artists") or []),
                    (t.get("album") or {}).get("name", "") if t.get("album") else "", dur, d or "",
                    t.get("source", ""), t.get("id", ""), url])
    return ("\ufeff" + buf.getvalue()).encode("utf-8")  # BOM so Excel opens UTF-8 correctly


def _font(size: int):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
              "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"):
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            continue
    return ImageFont.load_default()


def qr_png(url: str, title: str) -> bytes:
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=20, border=4)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    W = img.width
    canvas = Image.new("RGB", (W, img.height + 170), "white")
    canvas.paste(img, (0, 0))
    d = ImageDraw.Draw(canvas)
    f1, f2 = _font(44), _font(28)
    t = title if len(title) <= 34 else title[:33] + "…"
    d.text((W // 2, img.height + 30), t, fill=(16, 16, 20), font=f1, anchor="mt")
    d.text((W // 2, img.height + 100), "Scan to open on Frequencies", fill=(30, 160, 80), font=f2, anchor="mt")
    out = io.BytesIO()
    canvas.save(out, "PNG", optimize=True)
    return out.getvalue()


def _levels(share_id: str) -> list[int]:
    sid = share_id[:11].ljust(11, "A")
    bits = "".join(f"{B64.index(c):06b}" for c in sid)  # 66 bits
    bits = bits.ljust(N_BARS * 3, "0")
    return [int(bits[i * 3:i * 3 + 3], 2) for i in range(N_BARS)]


def wave_png(share_id: str, title: str) -> bytes:
    W, H = 1600, 460
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    # brand disc (original mark: three bars inside a ring)
    cx, cy, r = 190, 190, 120
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=GREEN)
    for i, h in enumerate((70, 130, 90)):
        x = cx - 45 + i * 45
        d.rounded_rectangle((x - 13, cy - h // 2, x + 13, cy + h // 2), radius=13, fill=BG)
    # bars
    x0, bw, gap, mid = 380, 26, 22, 190
    unit, minh = 26, 40
    full = minh + (LEVELS - 1) * unit
    heights = [full] + [minh + lv * unit for lv in _levels(share_id)] + [full]
    for i, h in enumerate(heights):
        x = x0 + i * (bw + gap)
        d.rounded_rectangle((x, mid - h // 2, x + bw, mid + h // 2), radius=bw // 2, fill=GREEN)
    f1, f2 = _font(40), _font(26)
    t = title if len(title) <= 48 else title[:47] + "…"
    d.text((80, 360), t, fill=(240, 244, 248), font=f1)
    d.text((80, 410), "Frequencies Wave Code  ·  scan in the Frequencies app", fill=(140, 150, 160), font=f2)
    out = io.BytesIO()
    img.save(out, "PNG", optimize=True)
    return out.getvalue()


def decode_wave(data: bytes) -> str | None:
    """Decode a Wave Code from a PNG/JPEG (screenshot or the exported file)."""
    img = Image.open(io.BytesIO(data)).convert("RGB")
    if img.width > 2000:
        img = img.resize((2000, int(img.height * 2000 / img.width)))
    w, h = img.size
    px = img.load()
    mask = [[(lambda p: p[1] > 150 and p[1] > p[0] + 60 and p[1] > p[2] + 40)(px[x, y]) for x in range(w)]
            for y in range(h)]
    cols = [sum(mask[y][x] for y in range(h)) for x in range(w)]
    # group consecutive green columns into runs
    runs, start = [], None
    for x, c in enumerate(cols + [0]):
        if c > 2 and start is None:
            start = x
        elif c <= 2 and start is not None:
            runs.append((start, x - 1))
            start = None
    if len(runs) < N_BARS + 2:
        return None
    # the brand disc is the widest run; bars are the narrow runs to its right
    widths = [b - a + 1 for a, b in runs]
    narrow = sorted(widths)[len(widths) // 2]
    bars = [r for r in runs if (r[1] - r[0] + 1) <= narrow * 1.8]
    bars = bars[-(N_BARS + 2):]
    if len(bars) != N_BARS + 2:
        return None
    hs = []
    for a, b in bars:
        x = (a + b) // 2
        ys = [y for y in range(h) if mask[y][x]]
        hs.append(ys[-1] - ys[0] + 1 if ys else 0)
    full = (hs[0] + hs[-1]) / 2
    if full <= 0:
        return None
    # full = minh + 7*unit with minh = 40/26 unit -> scale-free decode
    unit = full / (40 / 26 + 7)
    minh = unit * 40 / 26
    lv = [max(0, min(7, round((v - minh) / unit))) for v in hs[1:-1]]
    bits = "".join(f"{v:03b}" for v in lv)[:66]
    return "".join(B64[int(bits[i:i + 6], 2)] for i in range(0, 66, 6))
