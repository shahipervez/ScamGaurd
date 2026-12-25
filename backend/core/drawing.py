"""Text and line-work for share images.

Bangla letters join and reorder, so text goes through HarfBuzz first and the shaped outlines are filled here.
That gives the same picture on every computer, whatever Pillow was built with.
"""
import math
import re
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
import uharfbuzz as hb
from PIL import Image

ASSETS = Path(__file__).parent / "assets"
FACES = {"title": ("Anek-Latin-700.ttf", "Anek-Bangla-700.ttf"), "body": ("HindSiliguri-Latin-400.ttf", "HindSiliguri-Bangla-400.ttf"),
         "strong": ("HindSiliguri-Latin-600.ttf", "HindSiliguri-Bangla-600.ttf")}
BANGLA = re.compile(r"[\u0964\u0965\u0980-\u09ff\u200c\u200d]")
SS = 4  # drawn four times too large, then shrunk for smooth edges


@lru_cache
def _font(name):
    face = hb.Face(hb.Blob.from_file_path(str(ASSETS / name)))
    return hb.Font(face), face.upem


def _runs(text):
    """Split into [(is_bangla, text)]; spaces and digits stay with the run before them."""
    runs = []
    for ch in text:
        bangla = bool(BANGLA.match(ch))
        if ch == " " and runs:
            bangla = runs[-1][0]
        if runs and runs[-1][0] == bangla:
            runs[-1][1] += ch
        else:
            runs.append([bangla, ch])
    return runs


def _loops(points):
    """Cut an outline that crosses itself into simple loops. Filled in one go, its overlap would become a hole."""
    n = len(points)
    for i in range(n - 2):
        p, d = points[i], points[i + 1] - points[i]
        for j in range(i + 2, n if i else n - 1):
            q, e = points[j], points[(j + 1) % n] - points[j]
            cross = d[0] * e[1] - d[1] * e[0]
            if abs(cross) < 1e-9:
                continue
            w = q - p
            t, u = (w[0] * e[1] - w[1] * e[0]) / cross, (w[0] * d[1] - w[1] * d[0]) / cross
            if 1e-6 < t < 1 - 1e-6 and 1e-6 < u < 1 - 1e-6:
                x = p + t * d
                return _loops(np.vstack([x, points[i + 1:j + 1]])) + _loops(np.vstack([points[:i + 1], x, points[j + 1:]]))
    return [points] if n > 2 else []


@lru_cache(maxsize=2048)
def _outline(font_name, gid):
    """Flattened contours of one glyph in font units."""
    font, _ = _font(font_name)
    contours = []

    def move(x, y, _):
        contours.append([(x, y)])

    def line(x, y, _):
        contours[-1].append((x, y))

    def quad(cx, cy, x, y, _):
        x0, y0 = contours[-1][-1]
        for i in range(1, 9):
            t = i / 8
            u = 1 - t
            contours[-1].append((u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y))

    def cubic(ax, ay, bx, by, x, y, _):
        x0, y0 = contours[-1][-1]
        for i in range(1, 11):
            t = i / 10
            u = 1 - t
            contours[-1].append((u**3 * x0 + 3 * u * u * t * ax + 3 * u * t * t * bx + t**3 * x,
                                 u**3 * y0 + 3 * u * u * t * ay + 3 * u * t * t * by + t**3 * y))
    funcs = hb.DrawFuncs()
    funcs.set_move_to_func(move)
    funcs.set_line_to_func(line)
    funcs.set_quadratic_to_func(quad)
    funcs.set_cubic_to_func(cubic)
    funcs.set_close_path_func(lambda _: None)
    font.draw_glyph(gid, funcs, None)
    return [loop for c in contours if len(c) > 2 for loop in _loops(np.array(c, dtype=np.float64))]


def _shape(text, face, size):
    """[(font, glyph, x, y)] in pixels, and the total width."""
    out, pen = [], 0.0
    for bangla, part in _runs(text):
        name = FACES[face][1 if bangla else 0]
        font, upem = _font(name)
        buf = hb.Buffer()
        buf.add_str(part)
        buf.guess_segment_properties()
        hb.shape(font, buf)
        k = size / upem
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions, strict=True):
            out.append((name, info.codepoint, pen + pos.x_offset * k, pos.y_offset * k))
            pen += pos.x_advance * k
    return out, pen


def text_width(text, face, size):
    return _shape(text, face, size)[1]


def wrap(text, face, size, width, max_lines=None):
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if line and text_width(trial, face, size) > width:
            lines.append(line)
            line = word
        else:
            line = trial
    lines.append(line)
    if max_lines and len(lines) > max_lines:
        lines = lines[:max_lines]
        while lines[-1] and text_width(lines[-1] + "...", face, size) > width:
            lines[-1] = lines[-1].rpartition(" ")[0]
        lines[-1] += "..."
    return lines


def draw_text(image, xy, text, face, size, colour):
    """Draw one line with its baseline at xy. Returns the width."""
    glyphs, width = _shape(text, face, size)
    x0, y0 = xy
    left, top = math.floor(x0) - 8, math.floor(y0 - size * 1.3)
    w, h = math.ceil(width) + 24, math.ceil(size * 2)
    if w <= 0:
        return 0
    # Outlines in these fonts overlap, so count windings instead of letting an overlap punch a hole.
    winding = np.zeros((h * SS, w * SS), np.int8)
    for name, gid, gx, gy in glyphs:
        k = size / _font(name)[1]
        for c in _outline(name, gid):
            xs, ys = (x0 - left + gx + c[:, 0] * k) * SS, (y0 - top - gy - c[:, 1] * k) * SS
            area = float(np.dot(xs, np.roll(ys, 1)) - np.dot(ys, np.roll(xs, 1)))
            shape = np.zeros_like(winding, np.uint8)
            cv2.fillPoly(shape, [np.round(np.stack([xs, ys], axis=1) * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
            winding += shape.astype(np.int8) if area > 0 else -shape.astype(np.int8)
    mask = np.where(winding != 0, 255, 0).astype(np.uint8)
    small = cv2.resize(mask, (w, h), interpolation=cv2.INTER_AREA)
    image.paste(Image.new("RGB", (w, h), colour), (left, top), Image.fromarray(small))
    return width


def draw_block(image, xy, text, face, size, colour, width, leading=1.32, max_lines=None):
    """Draw wrapped text from a first baseline. Returns the y of the next line."""
    x, y = xy
    for line in wrap(text, face, size, width, max_lines):
        draw_text(image, (x, y), line, face, size, colour)
        y += size * leading
    return y


# --- guilloche --------------------------------------------------------------------------------------------------
# The same numbers as web/app/lib/guilloche.ts, so a case keeps its pattern on the site and in shared pictures.

def _random(seed):
    h = 2166136261
    for b in seed.encode():
        h = ((h ^ b) * 16777619) & 0xFFFFFFFF

    def nxt():
        nonlocal h
        h = (h + 0x6D2B79F5) & 0xFFFFFFFF
        t = ((h ^ (h >> 15)) * (h | 1)) & 0xFFFFFFFF
        t = (t ^ (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF))) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return nxt


def rosette(seed, lines=16, points=361):
    """Interleaved waves around a circle, in a square from -1 to 1. Returns arrays of points."""
    r = _random(seed)
    k1, k2 = 6 + int(r() * 9), 3 + int(r() * 6)
    a, b, base = 0.13 + r() * 0.09, 0.05 + r() * 0.07, 0.7 - r() * 0.08
    turn = r() * math.tau
    theta = np.linspace(0, math.tau, points)
    curves = []
    for i in range(lines):
        p = i / lines * math.tau
        radius = base + a * np.sin(k1 * theta + p + turn) + b * np.sin(k2 * theta - 2 * p)
        curves.append(np.stack([radius * np.cos(theta), radius * np.sin(theta)], axis=1))
    return curves


def draw_rosette(image, centre, radius, seed, colour, opacity=0.55, lines=18):
    size = int(radius * 2)
    mask = np.zeros((size * 2, size * 2), np.uint8)
    for curve in rosette(seed, lines, 721):
        pts = np.round((curve + 1) * size * 16).astype(np.int32)
        cv2.polylines(mask, [pts], False, int(255 * opacity), 2, cv2.LINE_AA, shift=4)
    mask = cv2.resize(mask, (size, size), interpolation=cv2.INTER_AREA)
    image.paste(Image.new("RGB", (size, size), colour), (int(centre[0] - radius), int(centre[1] - radius)), Image.fromarray(mask))
