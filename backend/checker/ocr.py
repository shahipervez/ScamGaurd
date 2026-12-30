"""Reads text from a screenshot with Tesseract, on our own server. Nothing is sent anywhere or kept."""
import csv
import io
import subprocess
from dataclasses import dataclass
from functools import lru_cache

from django.conf import settings
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import serializers

Image.MAX_IMAGE_PIXELS = 40_000_000
FORMATS = ["JPEG", "PNG", "WEBP"]


class BadImage(Exception):
    pass


@dataclass
class Word:
    text: str
    x: int
    y: int
    w: int
    h: int
    line: tuple
    conf: float


def _command(*args):
    extra = ["--tessdata-dir", settings.TESSDATA_DIR] if settings.TESSDATA_DIR else []
    return [settings.TESSERACT_CMD, *args, *extra]


@lru_cache(maxsize=4)
def _languages(cmd, data_dir):
    try:
        out = subprocess.run(_command("--list-langs"), capture_output=True, text=True, timeout=10, check=True).stdout  # noqa: S603
    except (OSError, subprocess.SubprocessError):
        return ()
    return tuple(line.strip() for line in out.splitlines()[1:] if line.strip())


def languages():
    """Installed languages, or an empty tuple when Tesseract is not connected."""
    return _languages(settings.TESSERACT_CMD, settings.TESSDATA_DIR)


def status():
    have = languages()
    if "eng" not in have:
        return "not_connected", "Tesseract is not installed."
    if "ben" not in have:
        return "partial", "English only: the Bangla language file is missing."
    return "connected", "Bangla and English"


def open_image(data: bytes) -> Image.Image:
    """Check that this really is a picture, then rebuild it from pixels so nothing hidden in the file survives."""
    try:
        with Image.open(io.BytesIO(data), formats=FORMATS) as probe:  # other decoders never see the file
            probe.verify()
        with Image.open(io.BytesIO(data), formats=FORMATS) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            clean = Image.new("RGB", im.size)
            clean.paste(im)
            return clean
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError, Image.DecompressionBombError) as e:
        raise BadImage("We could not open that picture. Use a JPG, PNG or WebP file.") from e


def read_words(image: Image.Image) -> list[Word]:
    have = languages()
    langs = "+".join(code for code in ("ben", "eng") if code in have)
    if not langs:
        return []
    # Phone screenshots read best at about 1600 px; tiny ones are enlarged, huge ones shrunk to save time.
    scale = min(3.0, max(0.4, 1600 / max(image.size)))
    small = ImageOps.autocontrast(ImageOps.grayscale(image.resize((max(1, round(image.width * scale)), max(1, round(image.height * scale))))))
    if sum(small.resize((1, 1)).tobytes()) < 110:  # dark mode: Tesseract expects dark text on light
        small = ImageOps.invert(small)
    buf = io.BytesIO()
    small.save(buf, "PNG")
    try:
        out = subprocess.run(_command("stdin", "stdout", "-l", langs, "--psm", "6", "tsv"), input=buf.getvalue(), capture_output=True, timeout=20,  # noqa: S603
                             check=True).stdout.decode("utf-8", "replace")
    except (OSError, subprocess.SubprocessError):
        return []
    words = []
    for row in csv.DictReader(io.StringIO(out), delimiter="\t", quoting=csv.QUOTE_NONE):
        text = (row.get("text") or "").strip()
        if text and float(row["conf"]) >= 25:
            words.append(Word(text, *(round(int(row[k]) / scale) for k in ("left", "top", "width", "height")),
                              (row["block_num"], row["par_num"], row["line_num"]), float(row["conf"])))
    return words


def lines_of(words):
    lines = {}
    for w in words:
        lines.setdefault(w.line, []).append(w)
    return list(lines.values())


def read_text(image: Image.Image) -> str:
    return "\n".join(" ".join(w.text for w in line) for line in lines_of(read_words(image)))


def read_upload(file) -> str:
    """The words in an uploaded screenshot, or a clear reason why not. Every page that accepts a screenshot uses this."""
    if status()[0] == "not_connected":
        raise serializers.ValidationError({"image": "Reading screenshots is not connected on this server yet. Type or paste the words instead."})
    try:
        text = read_text(open_image(file.read()))
    except BadImage as e:
        raise serializers.ValidationError({"image": str(e)}) from e
    if len(text.strip()) < 4:
        raise serializers.ValidationError({"image": "We could not read any words in that picture. Try a clearer one, or paste the text."})
    return text
