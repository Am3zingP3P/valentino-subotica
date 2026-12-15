#!/usr/bin/env python3
"""
Valentino — art-directed crops + consistent warm grade for the real salon photos.

Source:  assets/salon-originals/*.png  (phone photos supplied 2026-12-15)
Output:  public/images/salon/<id>.jpg   (graded masters; next/image serves AVIF/WebP from them)
         src/components/site/salon-images.generated.ts  (dimensions + tiny blur placeholders)

Rules (docs/PLAN.md): never upscale beyond ~1.25x, crop out the Samsung watermark, keep the
grade consistent (saffron walls, deep lime room, espresso shadows), add a light film grain.
Run:  python3 scripts/images/build_salon_images.py
"""
from __future__ import annotations

import base64
import io
import json
import os
from dataclasses import dataclass, field

import cv2
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "assets", "salon-originals")
OUT = os.path.join(ROOT, "public", "images", "salon")
TS_OUT = os.path.join(ROOT, "src", "components", "site", "salon-images.generated.ts")

rng = np.random.default_rng(7)


@dataclass
class Spec:
    id: str
    src: str
    box: tuple[int, int, int, int] | None  # x0, y0, x1, y1 in source pixels
    category: str  # "salon" | "people"
    people: bool
    max_w: int = 1600
    upscale: float = 1.0  # <= 1.25 only
    # per-image correction before the shared grade
    exposure: float = 1.0
    wb: tuple[float, float, float] = (1.0, 1.0, 1.0)
    wall_strength: float = 0.6
    green_strength: float = 0.5
    vignette: float = 0.18
    grain: float = 3.2
    sharpen: float = 0.0
    blur_boxes: list[tuple[int, int, int, int]] = field(default_factory=list)  # in source px


SPECS: list[Spec] = [
    # --- people (publication consent to confirm; never name anyone) ---
    Spec("people-under-arch", "team-group-under-arch.png", (150, 0, 1538, 1850), "people", True,
         max_w=1388, wall_strength=0.35, green_strength=0.35, vignette=0.14),
    Spec("people-under-arch-wide", "team-group-under-arch.png", (0, 420, 1538, 1573), "people", True,
         max_w=1538, wall_strength=0.35, green_strength=0.35, vignette=0.12),
    Spec("people-thumbs-up", "team-thumbs-up-front-room.png", (0, 0, 1600, 898), "people", True,
         max_w=1600, exposure=1.04, wall_strength=0.65, green_strength=0.6, vignette=0.14,
         # name badge on the white coat: obscured so nobody is named from it
         blur_boxes=[(525, 535, 595, 575)]),
    Spec("people-selfie", "barber-selfie-with-client.png", (0, 0, 720, 960), "people", True,
         max_w=720, wb=(1.04, 1.0, 0.94), wall_strength=0.75, green_strength=0.5, vignette=0.16),
    Spec("barber-in-the-room", "barber-standing-arch-boombox.png", (0, 0, 1536, 1960), "people", True,
         max_w=1536, exposure=1.03, wall_strength=0.7, green_strength=0.5, vignette=0.14),
    Spec("regular-by-the-mirrors", "barber-client-mirrors-watermark.png", (0, 0, 640, 990), "people", True,
         max_w=640, exposure=0.97, wall_strength=0.6, vignette=0.14),
    Spec("hood-dryer", "team-thumbs-up-front-room.png", (262, 150, 470, 470), "people", True,
         max_w=260, upscale=1.2, wall_strength=0.5, green_strength=0.7, vignette=0.2, grain=3.6),
    # --- salon details (no people) ---
    Spec("arch-and-beam", "team-group-under-arch.png", (860, 70, 1538, 610), "salon", False,
         max_w=678, wall_strength=0.35, green_strength=0.35, vignette=0.16),
    Spec("arch-and-beam-tall", "team-group-under-arch.png", (880, 60, 1440, 640), "salon", False,
         max_w=560, wall_strength=0.35, green_strength=0.35, vignette=0.16),
    Spec("yellow-wall-arch", "barber-standing-arch-boombox.png", (0, 0, 600, 600), "salon", False,
         max_w=600, exposure=1.03, wall_strength=0.75, green_strength=0.5, vignette=0.18),
    Spec("gilded-mirror", "barber-standing-arch-boombox.png", (1040, 400, 1536, 1110), "salon", False,
         max_w=496, exposure=1.02, wall_strength=0.75, vignette=0.18),
    Spec("mirror-and-sconce", "team-thumbs-up-front-room.png", (1250, 80, 1600, 560), "salon", False,
         max_w=420, upscale=1.2, wall_strength=0.7, vignette=0.2, grain=3.6),
    Spec("boombox-shelf", "team-thumbs-up-front-room.png", (1030, 140, 1262, 340), "salon", False,
         max_w=290, upscale=1.25, wall_strength=0.7, vignette=0.2, grain=3.8, sharpen=0.4),
    Spec("studded-chair", "barber-standing-arch-boombox.png", (1220, 1240, 1536, 1820), "salon", False,
         max_w=316, upscale=1.2, wall_strength=0.6, vignette=0.2, grain=3.6),
    Spec("sink-and-tiles", "barber-standing-arch-boombox.png", (1110, 1050, 1536, 1300), "salon", False,
         max_w=532, upscale=1.25, wall_strength=0.6, vignette=0.2, grain=3.6),
    Spec("wall-clock", "team-group-under-arch.png", (20, 0, 250, 220), "salon", False,
         max_w=280, upscale=1.2, wall_strength=0.3, vignette=0.18, grain=3.6),
    Spec("waiting-chairs", "team-group-under-arch.png", (0, 1240, 330, 2048), "salon", False,
         max_w=330, wall_strength=0.3, vignette=0.2),
    Spec("green-room", "team-thumbs-up-front-room.png", (290, 0, 600, 280), "salon", False,
         max_w=372, upscale=1.2, wall_strength=0.5, green_strength=0.85, vignette=0.24, grain=3.8),
]


def hue_weight(h: np.ndarray, center: float, half: float) -> np.ndarray:
    d = np.abs(h - center)
    d = np.minimum(d, 180 - d)
    return np.clip(1 - (d / half) ** 2, 0, 1)


def grade(img: Image.Image, s: Spec) -> Image.Image:
    a = np.asarray(img).astype(np.float32) / 255.0
    # white balance + exposure
    a = a * np.array(s.wb, dtype=np.float32) * s.exposure
    a = np.clip(a, 0, 1)

    # selective colour in HSV (OpenCV ranges: H 0..180, S/V 0..1 for float)
    hsv = cv2.cvtColor(a, cv2.COLOR_RGB2HSV)  # H in degrees 0..360 for float input
    h, sat, val = hsv[..., 0] / 2.0, hsv[..., 1], hsv[..., 2]

    # 1) walls → saffron (H≈20, i.e. 40°); spare skin tones (H<14) and greys
    w = hue_weight(h, 22, 11) * np.clip((sat - 0.12) / 0.25, 0, 1) * s.wall_strength
    w *= np.clip((h - 13) / 4, 0, 1)
    h = h + (20.5 - h) * w * 0.8
    sat = sat + (np.maximum(sat, 0.78) - sat) * w * 0.85
    val = val + (np.clip(val * 1.06, 0, 0.92) - val) * w * 0.6

    # 2) neon lime room → deeper, softer lime (H≈38)
    g = hue_weight(h, 44, 12) * np.clip((sat - 0.15) / 0.25, 0, 1) * s.green_strength
    h = h + (38 - h) * g * 0.7
    sat = sat * (1 - 0.18 * g)
    val = val * (1 - 0.16 * g)

    hsv = np.stack([h * 2.0, np.clip(sat, 0, 1), np.clip(val, 0, 1)], -1)
    a = cv2.cvtColor(hsv.astype(np.float32), cv2.COLOR_HSV2RGB)

    # 3) filmic curve: gentle S, lifted warm blacks, soft shoulder
    x = np.clip(a, 0, 1)
    x = x + 0.10 * np.sin(np.pi * x) * (x - 0.5) * 2 * 0.5  # mild S
    lift = np.array([0.045, 0.035, 0.028], dtype=np.float32)  # espresso-tinted blacks
    x = lift + x * (1 - lift)
    x = 1 - (1 - x) ** 1.06  # soft highlight roll-off
    # split tone: shadows → espresso, highlights → butter
    lum = (0.2126 * x[..., 0] + 0.7152 * x[..., 1] + 0.0722 * x[..., 2])[..., None]
    sh = np.clip(1 - lum * 2, 0, 1)
    hi = np.clip(lum * 2 - 1, 0, 1)
    x = x + sh * np.array([0.018, 0.006, -0.012]) + hi * np.array([0.012, 0.006, -0.016])
    a = np.clip(x, 0, 1)

    # 4) vignette
    if s.vignette:
        hh, ww = a.shape[:2]
        yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
        r = np.sqrt(((xx - ww / 2) / (ww / 2)) ** 2 + ((yy - hh / 2) / (hh / 2)) ** 2) / np.sqrt(2)
        v = 1 - s.vignette * np.clip((r - 0.45) / 0.55, 0, 1) ** 1.6
        a = a * v[..., None]

    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def add_grain(img: Image.Image, amount: float) -> Image.Image:
    if amount <= 0:
        return img
    a = np.asarray(img).astype(np.float32)
    n = rng.normal(0, amount, a.shape[:2]).astype(np.float32)
    n = cv2.GaussianBlur(n, (0, 0), 0.6)
    lum = a.mean(-1, keepdims=True) / 255.0
    weight = 0.6 + 0.8 * lum * (1 - lum) * 2  # more grain in mid-tones
    a = a + n[..., None] * weight
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def blur_placeholder(img: Image.Image) -> str:
    t = img.copy()
    t.thumbnail((10, 10))
    buf = io.BytesIO()
    t.save(buf, "WEBP", quality=40, method=6)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    manifest = []
    for s in SPECS:
        assert s.upscale <= 1.25, s.id
        im = Image.open(os.path.join(SRC, s.src)).convert("RGB")
        # privacy blur (badge) before cropping
        for (x0, y0, x1, y1) in s.blur_boxes:
            region = im.crop((x0, y0, x1, y1)).filter(ImageFilter.GaussianBlur(7))
            im.paste(region, (x0, y0))
        if s.box:
            im = im.crop(s.box)
        w, h = im.size
        target_w = min(s.max_w, int(w * s.upscale))
        if target_w != w:
            im = im.resize((target_w, round(h * target_w / w)), Image.LANCZOS)
        im = grade(im, s)
        if s.sharpen:
            im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=int(60 * s.sharpen * 2), threshold=2))
        im = add_grain(im, s.grain)
        path = os.path.join(OUT, f"{s.id}.jpg")
        im.save(path, "JPEG", quality=86, optimize=True, progressive=True, subsampling="4:2:0")
        kb = os.path.getsize(path) / 1024
        print(f"{s.id:26s} {im.size[0]:5d}x{im.size[1]:<5d} {kb:6.0f} KB  <- {s.src} {s.box}")
        manifest.append({
            "id": s.id,
            "src": f"/images/salon/{s.id}.jpg",
            "width": im.size[0],
            "height": im.size[1],
            "category": s.category,
            "people": s.people,
            "blurDataURL": blur_placeholder(im),
        })

    ts = [
        "/* AUTO-GENERATED by scripts/images/build_salon_images.py — do not edit by hand. */",
        "export const salonImageData = " + json.dumps({m["id"]: m for m in manifest}, indent=2) + " as const;",
        "",
    ]
    with open(TS_OUT, "w") as f:
        f.write("\n".join(ts))
    print("wrote", os.path.relpath(TS_OUT, ROOT))


if __name__ == "__main__":
    main()
