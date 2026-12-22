# Phase 23 — Real Brochure OCR Evaluation (Local, Redacted)

Evaluated three real-world developer brochures locally in-place (read-only) using `estatepilot.ocr.recognize()` with `ESTATEPILOT_TESSDATA` configured (`tesserocr` + `mar+hin+eng` packs, fallback to `RapidOCR`).

> [!IMPORTANT]
> Raw PDFs are **not** committed to the repository. Contact phone numbers observed in OCR output were redacted before recording this summary.

## 1. File characteristics vs current upload limits

| Brochure (anonymized/short label) | Size | Pages | Native text chars | Passes 5 MB cap? |
|---|---:|---:|---:|---|
| Sai Saraswati Apartment (`10106...pdf`) | 29.79 MB | 2 | 0 / 0 | **No (blocked)** |
| Sai Amrut Brochure (`SAI AMRUT...pdf`) | 19.76 MB | 2 | 0 / 0 | **No (blocked)** |
| Audumber CHS (`AUDUMBER CHS...pdf`) | 35.95 MB | 2 | 0 / 0 | **No (blocked)** |

All three real brochures are **image-only print PDFs** between **19.76 MB and 35.95 MB** — all would be rejected by the current 5 MB API/upload cap (`knowledge.py` & `guard.py`) unless compressed or the limit is raised.

## 2. Observed `estatepilot.ocr.recognize()` results

| Brochure | OCR time (2 pp.) | Page 1 chars / words | Page 2 chars / words | Key issues observed |
|---|---:|---:|---:|---|
| Sai Saraswati Apartment | 24.79 s | 175 / 21 | 847 / 143 | MahaRERA registration ID garbled (`PF a»`). Decorative borders misread as stray Devanagari characters (`गडड`), bypassing RapidOCR. Amenities on p. 2 partially readable with typos (`Vettifed`, `kithchen`, `WIE`). |
| Sai Amrut Brochure | 13.57 s | 438 / 90 | 1,316 / 210 | Border rules misread as `= —` and stray Devanagari (`एतत`, `क्ल`). Floor-plan dimensions mixed into prose; amenities heading and items readable. |
| Audumber CHS | 18.27 s | 229 / 40 | **0 / 0** | Decorative art triggered Devanagari regex; p. 2 fell below `MeanTextConf() >= 75` and returned **empty string** instead of falling back to RapidOCR, blocking indexing. |

## 3. Root-cause findings & recommended fixes

1. **Tesseract Devanagari gate (`apps/api/src/estatepilot/ocr.py` lines 32–37):**
   - Currently, *any* single Devanagari codepoint (`re.search(r"[\u0900-\u097f]", text)`) triggers Tesseract-only mode and returns `""` if `MeanTextConf() < 75`.
   - On English print brochures with decorative icons or floor-plan line art, Tesseract hallucinates stray Devanagari glyphs and silently drops entire pages (Audumber CHS p. 2).
   - **Fix:** Only trust the Tesseract Devanagari branch when Devanagari letters exceed a meaningful share of detected text (or fall back to RapidOCR instead of returning `""` when confidence is low).
2. **Upload size limit (5 MB vs 20–36 MB real print brochures):**
   - Document a PDF optimization step (e.g., Ghostscript/web-optimized export down to 150 DPI) or consider a configurable upload cap for admins.
3. **PII inside brochures:**
   - Real brochures contain booking phone numbers and email addresses. Review policy in `docs/RETENTION_POLICY.md` §4 before exposing raw RAG excerpts to external channels.
4. **Decorative/low-contrast typography:**
   - Do **not** rely on OCR for legal identifiers such as MahaRERA registration numbers or unit prices — keep structured DB fields as source of truth and verify RERA numbers manually.

## 4. Follow-up fix verified (`ocr.py` Devanagari ratio gate)

Added `_has_meaningful_devanagari(text, min_ratio=0.15)` in `apps/api/src/estatepilot/ocr.py` so stray border glyphs in English brochures fall through to `RapidOCR` while genuine Marathi/Hindi pages continue using Tesseract (`MeanTextConf() >= 75`).

| Brochure / Page | Before (chars / words) | After (chars / words) |
|---|---:|---:|
| Sai Saraswati p. 1 | 175 / 21 | **910 / 122** |
| Sai Saraswati p. 2 | 847 / 143 | **1,347 / 151** |
| Audumber CHS p. 1 | 229 / 40 | **800 / 109** |
| Audumber CHS p. 2 | 0 / 0 (dropped) | **1,698 / 243** |

- `apps/api/tests/test_ocr.py`: **9 passed** (including native Marathi & Hindi synthetic scans and stray-artifact gate test).
- `OLLAMA_QUALIFICATION_MODEL=qwen2.5:1.5b` enabled in local ignored `.env`.
- Remaining gap: 5 MB upload cap still blocks raw 20–36 MB print PDFs unless compressed or raised.
