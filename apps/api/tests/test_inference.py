import pytest
from estatepilot.inference import InferenceError, ModelSettings, Ollama
from estatepilot.qualification import Facts, qualify


class Example:
    def generate(self, prompt, schema):
        assert "example.invalid" not in prompt
        return Facts(
            name="Invented",
            location="Pune",
            configuration=None,
            budget="80 lakh",
            timeline=None,
            purpose=None,
            property_type=None,
            intent="other",
        )


def test_grounding():
    result = qualify("Visit Pune, 80 lakh, test@example.invalid", Example())
    assert result["facts"]["name"] is None
    assert result["facts"]["location"] == "Pune"
    assert result["priority"] == "high"


def test_local_only(monkeypatch):
    with pytest.raises(InferenceError):
        Ollama(ModelSettings(database_url="unused", ollama_base_url="http://example.invalid"))
    llm = Ollama(ModelSettings(database_url="unused", ollama_base_url="http://localhost"))
    monkeypatch.setattr(llm, "_post", lambda *a, **kw: {"response": "{}", "embeddings": [[]]})
    with pytest.raises(InferenceError):
        llm.embed(["demo"])
    with pytest.raises(InferenceError):
        llm.generate("demo", Facts)


def test_fields():
    facts = qualify("2 BHK in Pune next week", Example())["facts"]
    assert facts["configuration"] == "2 BHK"
    assert facts["timeline"] == "next week"
    assert facts["budget"] is None


def test_scan():
    from estatepilot.knowledge import pages
    from fastapi import HTTPException
    from fpdf import FPDF

    pdf = FPDF()
    pdf.add_page()
    with pytest.raises(HTTPException, match="OCR"):
        pages(bytes(pdf.output()))


def test_image_only_pdf():
    import pypdfium2 as pdfium
    from estatepilot.knowledge import pages
    from fpdf import FPDF

    source = FPDF()
    source.add_page()
    source.set_font("Helvetica", size=19)
    source.cell(text="Demo garden has a tennis court and pool")
    source.ln(20)
    source.cell(text="El parque tiene una piscina y jardines")
    with pdfium.PdfDocument(bytes(source.output())) as reader:
        image = reader[0].render(scale=2).to_pil().copy()
    scan = FPDF()
    scan.add_page()
    scan.image(image, x=0, y=0, w=210)
    content = pages(bytes(scan.output()))[0][1].lower()
    assert "tennis" in content and "piscina" in content
