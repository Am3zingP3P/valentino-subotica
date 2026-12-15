"""Build static TTF fonts for next/og (Satori cannot read WOFF2 or variable fonts reliably).

Source: the self-hosted @fontsource-variable packages already in node_modules (SIL OFL 1.1).
Output: src/lib/seo/fonts/*.ttf — static instances, latin + latin-ext merged (HU ő ű, SR č ć š ž đ).
Run:   python3 scripts/seo/build_og_fonts.py   (from the project root)
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "pyshim"))  # our brotli shim

from fontTools.ttLib import TTFont  # noqa: E402
from fontTools.varLib import instancer  # noqa: E402
from fontTools.merge import Merger  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "src", "lib", "seo", "fonts")
NM = os.path.join(ROOT, "node_modules", "@fontsource-variable")

JOBS = [
    # (output name, package, file stem, style, weight)
    ("CormorantGaramond-SemiBold.ttf", "cormorant-garamond", "cormorant-garamond", "normal", 600),
    ("CormorantGaramond-MediumItalic.ttf", "cormorant-garamond", "cormorant-garamond", "italic", 500),
    ("Onest-Medium.ttf", "onest", "onest", "normal", 500),
]


def static_instance(path: str, weight: int) -> str:
    font = TTFont(path)
    font.flavor = None
    inst = instancer.instantiateVariableFont(font, {"wght": weight}, updateFontNames=False)
    tmp = path.replace("/", "_")[-60:]
    out = os.path.join("/tmp", f"og-{tmp}-{weight}.ttf")
    inst.save(out)
    return out


def main() -> None:
    os.makedirs(OUT, exist_ok=True)
    for name, pkg, stem, style, weight in JOBS:
        parts = []
        for subset in ("latin", "latin-ext"):
            src = os.path.join(NM, pkg, "files", f"{stem}-{subset}-wght-{style}.woff2")
            parts.append(static_instance(src, weight))
        merged = Merger().merge(parts)
        dest = os.path.join(OUT, name)
        merged.save(dest)
        check = TTFont(dest)
        cmap = check.getBestCmap()
        needed = "őűŐŰčćšžđČĆŠŽĐáéíóöúü„”–·"
        missing = [ch for ch in needed if ord(ch) not in cmap]
        print(f"{name}: {os.path.getsize(dest)//1024} KB, glyphs={len(check.getGlyphOrder())}, missing={missing}")


if __name__ == "__main__":
    main()
