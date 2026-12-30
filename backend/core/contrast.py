"""WCAG 2.x contrast. A theme with an unreadable pair cannot be saved."""
import re

HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

# "dark" is the site on a screen. "light" is the same site on printed paper.
DEFAULT_THEME = {
    "light": {"paper": "#FBF6F5", "sheet": "#FFFFFF", "ink": "#1D0F0E", "violet": "#8E1F16", "thread": "#C2190F",
              "high": "#A3201B", "careful": "#7A4B00", "clear": "#1F5E46"},
    "dark": {"paper": "#080506", "sheet": "#140D0E", "ink": "#F8F1EF", "violet": "#FF8A78", "thread": "#FF4336",
             "high": "#FF6A5C", "careful": "#FFC65C", "clear": "#7FE0A8"},
}


def _luminance(value):
    def channel(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4

    n = int(value[1:], 16)
    return 0.2126 * channel(n >> 16) + 0.7152 * channel(n >> 8 & 255) + 0.0722 * channel(n & 255)


def ratio(a, b):
    hi, lo = sorted((_luminance(a), _luminance(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


def check_theme(tokens):
    """Return (errors, pairs). Every text colour must reach 4.5:1 on both backgrounds, and on buttons."""
    errors, pairs = [], []
    for mode, defaults in DEFAULT_THEME.items():
        colours = {**defaults, **(tokens.get(mode) or {})}
        unknown = set(colours) - set(defaults)
        if unknown:
            errors.append(f"{mode}: unknown colour {', '.join(sorted(unknown))}.")
        bad = [k for k in defaults if not HEX.match(str(colours[k]))]
        if bad:
            errors.append(f"{mode}: use six-digit hex for {', '.join(bad)}.")
            continue
        # Buttons put sheet-coloured text on a filled colour, which is the same pair as text on a sheet.
        for fg in ("ink", "violet", "thread", "high", "careful", "clear"):
            for bg in ("paper", "sheet"):
                r = int(ratio(colours[fg], colours[bg]) * 100) / 100  # round down: 4.499 must not pass
                pairs.append({"mode": mode, "text": fg, "background": bg, "ratio": r, "ok": r >= 4.5})
                if r < 4.5:
                    errors.append(f"{mode}: {fg} on {bg} is {r}:1. WCAG AA needs 4.5:1.")
    return errors, pairs
