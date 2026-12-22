"""Generated PDF fixtures exercise real rendering and local OCR. No external data."""

import os
import subprocess

import pytest
from estatepilot.knowledge import isolated_pages, pages
from fastapi import HTTPException
from pdf_fixture import mixed_pdf, native_pdf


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


@pytest.mark.skipif(
    not os.environ.get("ESTATEPILOT_TESSDATA"), reason="optional local Indic OCR packs"
)
@pytest.mark.parametrize(
    ("lang", "reference"),
    [
        ("mr", "नमुना प्रकल्प वाचनालय मुख्य प्रवेशद्वाराजवळ आहे बाग इमारतीच्या मागे आहे"),
        ("hi", "नमूना परियोजना पुस्तकालय मुख्य प्रवेश द्वार के पास है बगीचा इमारत के पीछे है"),
    ],
)
def test_native_ocr(lang, reference):
    parts = isolated_pages(native_pdf(lang))
    assert parts[1] == [2, reference]


def test_devanagari_gate_ignores_stray_artifacts():
    from estatepilot.ocr import _has_meaningful_devanagari

    assert not _has_meaningful_devanagari("Amenities Vitrified Flooring Kitchen Platform हल र")
    assert not _has_meaningful_devanagari("Pure English brochure text")
    assert _has_meaningful_devanagari("वाचनालय मुख्य प्रवेशद्वाराजवळ आहे")
    assert _has_meaningful_devanagari("Project Info पुस्तकालय मुख्य प्रवेश द्वार")
