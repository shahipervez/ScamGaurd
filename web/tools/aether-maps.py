"""Makes AETHER's two textures from its portrait. Run again only when the portrait changes.

    python web/tools/aether-maps.py portrait.png

aether.webp       the portrait, web size
aether-map.png    red and green: which way each strand runs; blue: how near it is; one small picture
aether-still.webp a crop for cards, and for phones that cannot draw the living version
"""
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

OUT = Path(__file__).parents[1] / "app/aether"
im = Image.open(sys.argv[1]).convert("RGB")
W, H = im.size
im.resize((1280, round(1280 * H / W)), Image.LANCZOS).save(OUT / "aether.webp", quality=80, method=6)

# Where things are, in fractions of the portrait. The shader uses the same numbers.
CORE = (0.5165, 0.5)
w, h = 512, round(512 * H / W)
rgb = np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
X, Y = xx / w, yy / h

# Strand direction: the axis along which brightness changes least (structure tensor).
g = cv2.GaussianBlur(gray, (0, 0), 1.2)
gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3)
s = 5
jxx, jyy, jxy = (cv2.GaussianBlur(v, (0, 0), s) for v in (gx * gx, gy * gy, gx * gy))
angle = 0.5 * np.arctan2(2 * jxy, jxx - jyy) + np.pi / 2
coherence = np.sqrt((jxx - jyy) ** 2 + 4 * jxy**2) / (jxx + jyy + 1e-5)
vx, vy = np.cos(angle), np.sin(angle)

# An axis has no head or tail. Everything flows away from the core, except the spirals, which turn.
rx, ry = (X - CORE[0]), (Y - CORE[1]) * h / w
r = np.sqrt(rx**2 + ry**2) + 1e-4
guide_x, guide_y = rx / r, ry / r + 0.25
for cx, cy, turn, size in ((0.29, 0.245, 1, 0.13), (0.355, 0.02, -1, 0.14), (0.79, 0.335, 1, 0.04)):
    dx, dy = X - cx, (Y - cy) * h / w
    d = np.sqrt(dx**2 + dy**2) + 1e-4
    k = np.exp(-((d / size) ** 2) * 1.2) * 2.4
    guide_x += -dy / d * turn * k
    guide_y += dx / d * turn * k
n = np.sqrt(guide_x**2 + guide_y**2)
dot = (vx * guide_x + vy * guide_y) / n
sure = np.clip(np.abs(dot) * 2.2, 0, 1) * np.clip(coherence * 1.6, 0.12, 1)
fx = cv2.GaussianBlur(vx * np.sign(dot) * sure, (0, 0), 3)
fy = cv2.GaussianBlur(vy * np.sign(dot) * sure, (0, 0), 3)

# How near: background 0, planets a little, the figure and its roots most.
near = np.zeros((h, w), np.uint8)
P = lambda pts: np.array([[int(a * w), int(b * h)] for a, b in pts], np.int32)  # noqa: E731
cv2.fillPoly(near, [P([(.46, .2), (.53, .13), (.6, .2), (.62, .33), (.67, .4), (.75, .52), (.66, .56), (.62, .66), (.74, .8), (.82, 1), (.2, 1), (.32, .78), (.42, .64),
                       (.3, .55), (.38, .42), (.44, .34)])], 205)
cv2.ellipse(near, (int(.522 * w), int(.25 * h)), (int(.07 * w), int(.1 * h)), 0, 0, 360, 255, -1)
near = cv2.GaussianBlur(near.astype(np.float32), (0, 0), 17)
for cx, cy, rad in ((.914, .448, .056), (.816, .552, .024)):
    m = np.zeros((h, w), np.float32)
    cv2.circle(m, (int(cx * w), int(cy * h)), int(rad * w), 110, -1)
    near = np.maximum(near, cv2.GaussianBlur(m, (0, 0), 3))
near = np.clip(near + gray * 26 * (near > 40), 0, 255)

flow = np.dstack([np.clip(fx * 0.5 + 0.5, 0, 1) * 255, np.clip(fy * 0.5 + 0.5, 0, 1) * 255, cv2.GaussianBlur(near, (0, 0), 2)])
Image.fromarray(flow.round().astype(np.uint8)).resize((256, round(256 * H / W)), Image.BILINEAR).save(OUT / "aether-map.png", optimize=True)
im.crop((int(.27 * W), int(.1 * H), int(.79 * W), int(.62 * H))).resize((520, 493), Image.LANCZOS).save(OUT / "aether-still.webp", quality=78, method=6)

big = np.asarray(im).astype(np.float32).sum(2)
for name, (x0, y0, x1, y1) in {"left eye": (680, 285, 745, 350), "right eye": (748, 285, 815, 350), "core": (690, 620, 800, 740)}.items():
    part = np.clip(big[y0:y1, x0:x1] - np.percentile(big[y0:y1, x0:x1], 92), 0, None)
    ys, xs = np.mgrid[y0:y1, x0:x1]
    print(name, round((xs * part).sum() / part.sum() / W, 4), round((ys * part).sum() / part.sum() / H, 4))
