"""Join the Latin and Bangla files into one font per weight for PDFs: python core/assets/make_pdf_fonts.py

A PDF paragraph can mix scripts only inside one font. The joined font also needs a name of its own, because
ReportLab keeps fonts by their internal name and both source files carry the same one. The OFL allows this;
"Hind Siliguri" is not a reserved name.
"""
from pathlib import Path

from fontTools.merge import Merger

HERE = Path(__file__).parent
for weight, family in (("400", "HindSiliguri"), ("600", "HindSiliguri"), ("700", "Anek")):
    font = Merger().merge([str(HERE / f"{family}-{script}-{weight}.ttf") for script in ("Bangla", "Latin")])
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16):
            record.string = f"ScamGuardPDF-{weight}"
    font.save(HERE / f"pdf-{weight}.ttf")
