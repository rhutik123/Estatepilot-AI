# Phase 15 synthetic benchmarks

Run from the repository root using the API virtual environment and the local Qwen 2.5 1.5B tag. The test suite needs the setup in README.md and the original local chat and embedding models. Use separate runs on memory-constrained PCs.

```powershell
python -m pytest -q experiments/test_phase14.py
python experiments/phase14.py repeat15.json --phase15
python experiments/phase14.py repeat-transfer15.json --transfer15
./experiments/setup_ocr.ps1
python verify.py --beat --restore
```

## Qualification

The 32 synthetic inquiries in phase15.json were frozen at 378a613 before editing the language rules. They cover all six intents in English, Marathi, Hindi and Hinglish with one stop request per language. Scoring uses exact source spans. Each group contains competing places and competing dates whose correct output is null. The generated reports include a SHA-256 digest of newline-normalized input, predictions, language breakdowns and inference failures. The before15.json and after15.json digests agree. No training occurred.

| Metric | Before | Revised |
|---|---:|---:|
| Correct present locations | 8/12 | 12/12 |
| Correct present timelines | 1/9 | 9/9 |
| Extra locations | 0 | 0 |
| Extra timelines | 1 | 0 |
| Intent | 32/32 | 32/32 |
| Contact refusals | 4/4 | 4/4 |
| Model errors | 0 | 0 |

These development cases were visible when changing the rules. A separate 16-case test in phase15_transfer.json was frozen at fbf320d after the changes. This set focuses on extraction, with eight places, twelve time spans and four competing dates. Neither set represents real customer traffic.

## OCR and retrieval

experiments/render15.ps1 draws synthetic Marathi and Hindi pages using Windows Nirmala UI. The committed raster images are placed on the second page of separate PDFs with a searchable first page. No OCR input includes the reference transcription. The OCR tests compare every recognized word against the original text after whitespace normalization. The scanned pages both matched exactly. Retrieval uses the original page content for quotes. Tests check native and English library questions, exact filename, version and page, absent hours and cross-project isolation.

The sample is limited to one clean rendering per language. It does not establish performance on unfamiliar fonts, stamps, columns, skew, blur, compression or handwriting. The optional packs are from [Tesseract fast data 4.1.0](https://github.com/tesseract-ocr/tessdata_fast/tree/4.1.0). Setup verifies the downloaded files by SHA-256.

## Post-change evaluation

transfer15.json records 15/16 correct intents, 6/8 locations and 9/12 timelines, without spurious locations or timelines. All four conflicting date pairs stayed unset. The missing locations were औरंगाबाद and भोपाल. Missing spans were “in a fortnight”, “पुढील महिन्यात” and “Ek mahine baad”. One indirect request to talk was labelled other. No inference failures occurred. Only three intent classes appear here, so the six-class macro F1 includes three absent classes and should not be compared with the development score. No rules were changed after this run.
