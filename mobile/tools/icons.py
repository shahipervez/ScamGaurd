"""Draws the app's icons from the same line-work as the site. Run from backend/:  python ../mobile/tools/icons.py"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, ".")
from core.drawing import rosette  # noqa: E402

OUT = Path(__file__).parent.parent / "assets"
PAPER, INK, VIOLET, THREAD, LAMP, GREEN, PINK = "#E6EFEA", "#17324D", "#5B3F8C", "#B0246B", "#1C1446", "#8DF5B5", "#FF9CCB"


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def layer(size, colour, paint):
    """One flat colour, four times too large first so that edges are smooth."""
    mask = np.zeros((size * 4, size * 4), np.uint8)
    paint(mask, size * 4)
    alpha = cv2.resize(mask, (size, size), interpolation=cv2.INTER_AREA)
    return Image.merge("RGBA", [Image.new("L", (size, size), v) for v in rgb(colour)] + [Image.fromarray(alpha)])


def ring(scale, lines=9, width=0.0085):
    def paint(m, n):
        for c in rosette("scamguard", lines=lines, points=720):
            cv2.polylines(m, [np.round((c * scale + 0.5) * n * 16).astype(np.int32)], True, 255, max(1, round(n * width)), cv2.LINE_AA, shift=4)
    return paint


def thread(height, width=0.085, pieces=5, gap=0.32):
    def paint(m, n):
        step = height / (pieces - gap)
        for i in range(pieces):
            top = 0.5 - height / 2 + i * step
            cv2.rectangle(m, (round((0.5 - width / 2) * n), round(top * n)), (round((0.5 + width / 2) * n), round((top + step * (1 - gap)) * n)), 255, -1)
    return paint


def circle(m, n):
    cv2.circle(m, (n // 2, n // 2), round(n * 0.39), 255, round(n * 0.075), cv2.LINE_AA)


def picture(size, back, line, mark, scale, height, name, width=0.0085, lines=9):
    im = Image.new("RGBA", (size, size), (*rgb(back), 255) if back else (0, 0, 0, 0))
    if line:
        im.alpha_composite(layer(size, line, ring(scale, lines, width)))
    im.alpha_composite(layer(size, mark, thread(height)))
    (im.convert("RGB") if back else im).save(OUT / name, optimize=True)


picture(1024, PAPER, VIOLET, THREAD, 0.46, 0.62, "icon.png")
picture(1024, None, VIOLET, THREAD, 0.30, 0.40, "adaptive.png")   # Android cuts everything outside the middle two thirds
picture(1024, None, "#FFFFFF", "#FFFFFF", 0.30, 0.40, "mono.png", lines=5)
picture(512, None, VIOLET, THREAD, 0.46, 0.62, "splash.png")
picture(512, None, GREEN, PINK, 0.46, 0.62, "splash-dark.png")
# The status bar shows this one at 24 dots, too small for fine lines.
small = layer(96, "#FFFFFF", circle)
small.alpha_composite(layer(96, "#FFFFFF", thread(0.44, width=0.12, pieces=3)))
small.save(OUT / "notify.png", optimize=True)
