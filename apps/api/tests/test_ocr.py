"""Generated PDF fixtures exercise real rendering and local OCR. No external data."""

import subprocess

import pypdfium2 as pdfium
import pytest
from estatepilot.knowledge import isolated_pages, pages
from fastapi import HTTPException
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


def test_mixed_page_alignment():
    parts = isolated_pages(mixed_pdf("Demo library has a quiet reading room."))
    assert [p for p, _ in parts] == [1, 2, 3]
    assert "north lobby" in parts[0][1]
    assert "reading room" in parts[1][1].lower()
    assert "cycle storage" in parts[2][1]


def test_unreadable_middle_page_fails_whole_document():
    with pytest.raises(HTTPException, match="Page 2") as error:
        isolated_pages(mixed_pdf(None))
    assert error.value.status_code == 422


@pytest.mark.parametrize("response", [b"", b"{}", b"garbage", None])
def test_ocr_failure_is_reviewable(monkeypatch, response):
    data = mixed_pdf("Synthetic scan")

    def simulate(*args, **kwargs):
        if response is None:
            raise subprocess.TimeoutExpired("ocr", 90)
        return subprocess.CompletedProcess([], 0, stdout=response)

    monkeypatch.setattr(subprocess, "run", simulate)
    with pytest.raises(HTTPException, match="OCR failed") as error:
        pages(data)
    assert error.value.status_code == 422
