#!/usr/bin/env python3
"""
Derive the 3D textures from the real salon photos (assets/salon-originals/).

Usage:  python3 scripts/three/make-textures.py
Output: public/textures/*.jpg + *.webp (<= 1600 px, warm graded, watermark-free crops)

Re-run after the professional photo shoot: point SOURCES at the new files, keep the
output names, and the 3D scenes + fallbacks pick them up without code changes
(see docs/3D.md, "Swapping the texture").
"""
from __future__ import annotations

import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "assets", "salon-originals")
OUT = os.path.join(ROOT, "public", "textures")

# name -> (source file, crop box (l, t, r, b) in source px or None, output size (w, h), grade strength)
SOURCES = {
    # The room: vaulted arch onto the green back room, dark wood beam, the cassette boombox on its
    # wooden shelf, a gilded mirror with etched glass, a tulip-glass sconce, black studded chairs.
    # (Contains one staff member, unnamed. Publication consent to confirm, see docs/IMAGES.md.)
    "hero-room": ("barber-standing-arch-boombox.png", (100, 0, 1536, 1900), (1200, 1600), 1.0),
    # People-free alternative: the vaulted arch onto the lime-green room, the beam, the saffron wall.
    "arch-interior": ("team-group-under-arch.png", (690, 0, 1538, 640), (848, 640), 1.0),
}


def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c: np.ndarray) -> np.ndarray:
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def warm_grade(img: Image.Image, strength: float = 1.0) -> Image.Image:
    """Consistent warm 'lamp-light' grade: neutralise the fluorescent green cast, warm the
    highlights towards saffron, deepen shadows towards espresso, gentle S-curve."""
    a = np.asarray(img.convert("RGB"), dtype=np.float32) / 255.0
    lin = srgb_to_linear(a)

    # 1) white balance: pull green down a touch, push red up (phone shots under tubes read green-yellow)
    wb = np.array([1.075, 0.975, 0.84], dtype=np.float32)
    lin = lin * (1 + (wb - 1) * strength)

    # 2) luminance-dependent split tone: shadows -> espresso/walnut, highlights -> warm cream
    lum = (0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2])[..., None]
    shadow_tint = np.array([1.06, 0.97, 0.88], dtype=np.float32)
    high_tint = np.array([1.03, 1.0, 0.94], dtype=np.float32)
    w = np.clip(lum * 2.2, 0, 1)
    tint = shadow_tint * (1 - w) + high_tint * w
    lin = lin * (1 + (tint - 1) * strength)

    s = linear_to_srgb(lin)

    # 3) gentle S-curve in display space (adds depth without crushing the low-res phone shadows)
    k = 0.10 * strength
    s = s + k * np.sin((s - 0.5) * np.pi) * 0.5 * (1 - np.abs(2 * s - 1)) * 2

    # 4) soften saturation of the over-saturated saffron a hair, keep skin natural
    gray = s.mean(axis=2, keepdims=True)
    s = gray + (s - gray) * (1 - 0.06 * strength)

    s = np.clip(s, 0, 1)
    return Image.fromarray((s * 255 + 0.5).astype(np.uint8), "RGB")


def make(name: str, src: str, box, size, strength: float) -> None:
    im = Image.open(os.path.join(SRC, src)).convert("RGB")
    if box:
        im = im.crop(box)
    # never upscale beyond the source: fit inside `size` keeping aspect
    tw, th = size
    scale = min(tw / im.width, th / im.height, 1.0)
    out_size = (round(im.width * scale), round(im.height * scale))
    if out_size != im.size:
        im = im.resize(out_size, Image.LANCZOS)
    im = warm_grade(im, strength)
    # a whisper of unsharp to counter phone softness after resampling
    im = im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=40, threshold=2))
    os.makedirs(OUT, exist_ok=True)
    jpg = os.path.join(OUT, f"{name}.jpg")
    webp = os.path.join(OUT, f"{name}.webp")
    im.save(jpg, "JPEG", quality=82, optimize=True, progressive=True, subsampling="4:2:0")
    im.save(webp, "WEBP", quality=80, method=6)
    print(f"{name}: {im.size[0]}x{im.size[1]}  jpg {os.path.getsize(jpg)//1024} KB  webp {os.path.getsize(webp)//1024} KB")


def main() -> int:
    for name, (src, box, size, strength) in SOURCES.items():
        make(name, src, box, size, strength)
    return 0


if __name__ == "__main__":
    sys.exit(main())
