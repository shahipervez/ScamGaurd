"""Voice notes to text, on our own server. The recording is never sent to anyone and never kept.

Optional: `pip install -r requirements-voice.txt` and set VOICE_MODEL. Without it the page asks the person to type what they heard.
"""
import logging
import tempfile
from functools import lru_cache
from importlib.util import find_spec
from pathlib import Path

from django.conf import settings

log = logging.getLogger(__name__)
MAX_SECONDS = 180
UNSURE = 0.55  # a word the model heard with less confidence is marked for the person to check
KINDS = {b"OggS": ".ogg", b"ID3": ".mp3", b"\xff\xfb": ".mp3", b"\xff\xf3": ".mp3", b"\xff\xf1": ".aac", b"RIFF": ".wav", b"fLaC": ".flac", b"\x1aE\xdf\xa3": ".webm"}


class BadSound(Exception):
    pass


def connected():
    return bool(settings.VOICE_MODEL) and find_spec("faster_whisper") is not None


def kind_of(data):
    if data[4:8] == b"ftyp":
        return ".m4a"
    return next((ext for magic, ext in KINDS.items() if data.startswith(magic)), None)


@lru_cache(maxsize=1)
def _model(name):
    from faster_whisper import WhisperModel
    return WhisperModel(name, device="cpu", compute_type="int8")


def transcribe(data, language=None):
    """Returns {"text", "unsure": [[start, end]], "language"}. Positions are in the text."""
    ext = kind_of(data)
    if not ext:
        raise BadSound("Use a voice note in OGG, MP3, M4A, WAV or WebM.")
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / f"note{ext}"
        path.write_bytes(data)
        try:
            segments, info = _model(settings.VOICE_MODEL).transcribe(str(path), language=language, word_timestamps=True, vad_filter=True)
            if info.duration > MAX_SECONDS:
                raise BadSound("Use a voice note shorter than 3 minutes.")
            text, unsure = "", []
            for segment in segments:
                for w in segment.words or []:
                    word = w.word if text else w.word.lstrip()
                    if w.probability < UNSURE:
                        unsure.append([len(text) + len(word) - len(word.lstrip()), len(text) + len(word)])
                    text += word
                text += "\n"
        except BadSound:
            raise
        except Exception as e:  # a damaged file, or a model that did not load
            log.warning("speech adapter: %s", type(e).__name__)
            raise BadSound("We could not read that recording. Type what you heard instead.") from e
    return {"text": text.strip(), "unsure": unsure, "language": info.language}
