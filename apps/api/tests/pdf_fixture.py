"""Synthetic brochure with a raster-only middle page."""

import pypdfium2 as pdfium
from fpdf import FPDF


def mixed_pdf(second_line):
    raster = FPDF()
    raster.add_page()
    raster.set_font("Helvetica", size=20)
    if second_line:
        raster.cell(text=second_line)
    with pdfium.PdfDocument(bytes(raster.output())) as reader:
        bitmap = reader[0].render(scale=2)
        image = bitmap.to_pil().copy()
        bitmap.close()
    document = FPDF()
    document.set_font("Helvetica", size=13)
    document.add_page()
    document.cell(text="Demo reception is inside the north lobby.")
    document.add_page()
    document.image(image, x=0, y=0, w=210)
    document.add_page()
    document.cell(text="Demo cycle storage is beside reception.")
    return bytes(document.output())


def native_pdf(lang):
    from pathlib import Path

    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", size=13)
    pdf.cell(text="Synthetic project information for evaluation only.")
    pdf.add_page()
    pdf.image(str(Path(__file__).with_name(lang + ".png")), x=0, y=0, w=210)
    return bytes(pdf.output())
