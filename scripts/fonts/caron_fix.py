"""Cormorant Garamond's lowercase caron (č š ž) is a very tall, deep wedge: at display sizes "Zakažite" reads
as if the caron floats high above the letter. This builds a tiny override font with only č/š/ž whose caron is
shortened to 60% of its height (foot unchanged) (same weight axis, same metrics), loaded after @fontsource's latin-ext face so the
browser takes these three glyphs from it (see src/styles/tokens.css, "caron fix").

    python3 scripts/fonts/caron_fix.py   ->  public/fonts/cormorant-caron-fix-{normal,italic}.woff2

No brotli wheel here: WOFF2 (de)compression goes through Node's zlib.
"""
import subprocess, sys, types
from pathlib import Path

_DEC = "const z=require('zlib');const c=[];process.stdin.on('data',d=>c.push(d));process.stdin.on('end',()=>process.stdout.write(z.brotliDecompressSync(Buffer.concat(c))));"
_ENC = "const z=require('zlib');const c=[];process.stdin.on('data',d=>c.push(d));process.stdin.on('end',()=>process.stdout.write(z.brotliCompressSync(Buffer.concat(c),{params:{[z.constants.BROTLI_PARAM_QUALITY]:11}})));"
shim = types.ModuleType("brotli")
shim.decompress = lambda data: subprocess.run(["node", "-e", _DEC], input=data, stdout=subprocess.PIPE, check=True).stdout
shim.compress = lambda data, *a, **k: subprocess.run(["node", "-e", _ENC], input=data, stdout=subprocess.PIPE, check=True).stdout
shim.MODE_FONT, shim.MODE_GENERIC, shim.MODE_TEXT = 2, 0, 1
sys.modules["brotli"] = shim

from fontTools.ttLib import TTFont  # noqa: E402
from fontTools import subset  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "node_modules/@fontsource-variable/cormorant-garamond/files"
OUT = ROOT / "public/fonts"
GLYPHS = {"ccaron": 0x10D, "scaron": 0x161, "zcaron": 0x17E}
SCALE = 0.6  # keep 60% of the caron's height, anchored at its foot (just above the x-height)


def patch(style: str) -> None:
    font = TTFont(SRC / f"cormorant-garamond-latin-ext-wght-{style}.woff2")
    glyf, gvar = font["glyf"], font["gvar"]
    for name in GLYPHS:
        g = glyf[name]
        start = g.endPtsOfContours[-2] + 1  # the caron is the last contour
        idx = range(start, g.endPtsOfContours[-1] + 1)
        base = min(g.coordinates[i][1] for i in idx)
        for i in idx:
            x, y = g.coordinates[i]
            g.coordinates[i] = (x, round(base + (y - base) * SCALE))
        for tv in gvar.variations.get(name, []):
            for i in idx:
                d = tv.coordinates[i]
                if d is not None:
                    tv.coordinates[i] = (d[0], round(d[1] * SCALE))
        g.recalcBounds(glyf)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=list(GLYPHS.values()))
    sub.subset(font)
    font.flavor = "woff2"
    out = OUT / f"cormorant-caron-fix-{style}.woff2"
    font.save(out)
    print(out, out.stat().st_size, "bytes")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for s in ("normal", "italic"):
        patch(s)
