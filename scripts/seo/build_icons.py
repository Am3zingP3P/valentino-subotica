"""Generate the Valentino monogram (arch + classic serif "V") as SVG + PNG/ICO renders.

The V is the real Cormorant Garamond (OFL) glyph at weight 700, converted to a path so the SVG needs no font.
Outputs:
  src/app/icon.svg            favicon / browser icon (transparent, scales to any size)
  src/app/apple-icon.png      180x180 opaque tile for iOS home screens
  src/app/favicon.ico         16/32/48 legacy favicon
  public/icons/icon-192.png, icon-512.png, maskable-512.png   web manifest icons
Run: python3 scripts/seo/build_icons.py   (from the project root; needs Playwright Chromium in /opt/pw-browsers)
"""
import io
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "pyshim"))

from fontTools.ttLib import TTFont  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402
from fontTools.pens.svgPathPen import SVGPathPen  # noqa: E402
from fontTools.pens.transformPen import TransformPen  # noqa: E402
from fontTools.pens.boundsPen import BoundsPen  # noqa: E402
from PIL import Image  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
SAFFRON = "#E0A526"
ESPRESSO = "#2A211C"
GILT = "#B89456"


def v_path(cx: float, baseline: float, height: float) -> str:
    src = os.path.join(ROOT, "node_modules/@fontsource-variable/cormorant-garamond/files/cormorant-garamond-latin-wght-normal.woff2")
    font = TTFont(src)
    font.flavor = None
    font = instancer.instantiateVariableFont(font, {"wght": 700})
    gs = font.getGlyphSet()
    name = font.getBestCmap()[ord("V")]
    bp = BoundsPen(gs)
    gs[name].draw(bp)
    xmin, ymin, xmax, ymax = bp.bounds
    s = height / (ymax - ymin)
    w = (xmax - xmin) * s
    # font units are y-up; flip into SVG y-down and place: left = cx - w/2, bottom = baseline
    tx = cx - w / 2 - xmin * s
    ty = baseline + ymin * s
    pen = SVGPathPen(gs, ntos=lambda v: f"{v:.2f}".rstrip("0").rstrip("."))
    gs[name].draw(TransformPen(pen, (s, 0, 0, -s, tx, ty)))
    return pen.getCommands()


def arch(x0: float, x1: float, top: float, bottom: float) -> str:
    r = (x1 - x0) / 2
    return f"M{x0} {bottom}V{top + r}A{r} {r} 0 0 1 {x1} {top + r}V{bottom}Z"


def arch_line(x0: float, x1: float, top: float, bottom: float) -> str:
    r = (x1 - x0) / 2
    return f"M{x0} {bottom}V{top + r}A{r} {r} 0 0 1 {x1} {top + r}V{bottom}"


def favicon_svg() -> str:
    # 64-unit grid. Saffron arch (the salon's wall colour) with an espresso hairline frame and the serif V.
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <title>Valentino</title>
  <path d="{arch(7, 57, 1, 63)}" fill="{SAFFRON}"/>
  <path d="{arch_line(12, 52, 6, 63)}" fill="none" stroke="{ESPRESSO}" stroke-opacity=".38" stroke-width="1.4"/>
  <path d="{v_path(32, 53, 30)}" fill="{ESPRESSO}"/>
</svg>
"""


def tile_svg(size: int, scale: float) -> str:
    # Opaque square tile: espresso field (wood), saffron arch, gilt double frame, espresso V.
    c = size / 2
    aw = size * 0.50 * scale
    ah = size * 0.66 * scale
    x0, x1 = c - aw / 2, c + aw / 2
    top = c - ah / 2
    bottom = c + ah / 2
    g = size * 0.028 * scale  # gilt frame offset
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}">
  <rect width="{size}" height="{size}" fill="{ESPRESSO}"/>
  <path d="{arch(x0 - g, x1 + g, top - g, bottom + g)}" fill="none" stroke="{GILT}" stroke-width="{size * 0.006 * scale:.2f}"/>
  <path d="{arch(x0, x1, top, bottom)}" fill="{SAFFRON}"/>
  <path d="{arch_line(x0 + g * 1.4, x1 - g * 1.4, top + g * 1.4, bottom)}" fill="none" stroke="{ESPRESSO}" stroke-opacity=".3" stroke-width="{size * 0.008 * scale:.2f}"/>
  <path d="{v_path(c, bottom - ah * 0.16, ah * 0.46)}" fill="{ESPRESSO}"/>
</svg>
"""


def render(svg: str, size: int, transparent: bool) -> bytes:
    from playwright.sync_api import sync_playwright

    html = f"<html><body style='margin:0;background:transparent'><div style='width:{size}px;height:{size}px'>{svg.replace('<svg ', f'<svg width=\"{size}\" height=\"{size}\" ', 1) if 'width=' not in svg.split('>')[0] else svg}</div></body></html>"
    with sync_playwright() as p:
        b = p.chromium.launch()
        pg = b.new_page(viewport={"width": size, "height": size}, device_scale_factor=1)
        pg.set_content(html)
        png = pg.screenshot(omit_background=transparent, clip={"x": 0, "y": 0, "width": size, "height": size})
        b.close()
    return png


def main() -> None:
    fav = favicon_svg()
    with open(os.path.join(ROOT, "src/app/icon.svg"), "w") as f:
        f.write(fav)

    os.makedirs(os.path.join(ROOT, "public/icons"), exist_ok=True)
    with open(os.path.join(ROOT, "src/app/apple-icon.png"), "wb") as f:
        f.write(render(tile_svg(180, 1.0), 180, False))
    with open(os.path.join(ROOT, "public/icons/icon-192.png"), "wb") as f:
        f.write(render(tile_svg(192, 1.0), 192, False))
    with open(os.path.join(ROOT, "public/icons/icon-512.png"), "wb") as f:
        f.write(render(tile_svg(512, 1.0), 512, False))
    # maskable: keep the arch inside the 80% safe circle
    with open(os.path.join(ROOT, "public/icons/maskable-512.png"), "wb") as f:
        f.write(render(tile_svg(512, 0.78), 512, False))

    # favicon.ico from the transparent SVG, rendered at 256 then downsampled for crisp small sizes
    big = Image.open(io.BytesIO(render(fav, 256, True))).convert("RGBA")
    big.save(os.path.join(ROOT, "src/app/favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)])
    big.resize((512, 512), Image.LANCZOS)  # noqa: B018 (sanity: image is valid)
    print("icons written")


if __name__ == "__main__":
    main()
