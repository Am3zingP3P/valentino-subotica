#!/usr/bin/env python3
"""WCAG 2.2 contrast check for every text/background pair the site uses. Run: python3 scripts/images/contrast.py"""

P = dict(
    ivory="#faf5ea", butter="#f6e7bf", saffron="#e0a526", ochre="#c9861a", saffron_deep="#8a5a0c",
    umber="#4a3418", green="#3e5a2b", green_deep="#2c4220", lime="#a6c43b", leaf="#cfe08a",
    gilt="#b89456", gilt_deep="#7a5c26", walnut="#5b4636", espresso="#2a211c", charcoal="#1c1b1a",
)

# (text, background, minimum) — 4.5 normal text, 3.0 large text / UI components
PAIRS = [
    ("charcoal", "saffron", 4.5), ("espresso", "saffron", 4.5), ("umber", "saffron", 4.5),
    ("ivory", "espresso", 4.5), ("butter", "espresso", 4.5), ("saffron", "espresso", 4.5), ("gilt", "espresso", 4.5),
    ("ivory", "green", 4.5), ("butter", "green", 4.5), ("leaf", "green", 4.5), ("green_deep", "butter", 4.5),
    ("charcoal", "ivory", 4.5), ("walnut", "ivory", 4.5), ("green", "ivory", 4.5), ("gilt_deep", "ivory", 4.5),
    ("saffron_deep", "ivory", 4.5), ("charcoal", "butter", 4.5), ("walnut", "butter", 4.5), ("green", "butter", 4.5),
    ("gilt_deep", "butter", 4.5), ("espresso", "lime", 4.5), ("ivory", "walnut", 4.5), ("saffron", "charcoal", 4.5),
    ("ivory", "green_deep", 4.5), ("leaf", "green_deep", 4.5),
]


def lum(h: str) -> float:
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]


def ratio(a: str, b: str) -> float:
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)


if __name__ == "__main__":
    bad = 0
    for fg, bg, need in PAIRS:
        r = ratio(P[fg], P[bg])
        ok = r >= need
        bad += not ok
        print(f"{'OK ' if ok else 'BAD'} {fg:13s} on {bg:10s} {r:5.2f} (≥ {need})")
    raise SystemExit(1 if bad else 0)
