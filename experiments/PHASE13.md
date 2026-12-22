# Phase 13 synthetic evaluation

All inquiries and brochure fixtures are synthetic. No weights were trained here. Local CPU Ollama tags were qwen2.5:0.5b (a8b0c5157701) and qwen2.5:1.5b (65ec06548149). Use the API virtual environment from the repository root with both models installed. Generate reports under fresh names to preserve the originals.

```powershell
python experiments/synthetic13.py
python -m pytest experiments/test_phase13.py
foreach ($size in '0.5b','1.5b') {
    python experiments/phase13.py "qwen2.5:$size" "repeat-$size.json"
    python experiments/phase13.py "qwen2.5:$size" "repeat-transfer-$size.json" --transfer
    python experiments/phase13.py "qwen2.5:$size" "repeat-refined-$size.json" --transfer --refine
}
python verify.py --backend
```

The generator creates 1,152 distinct combinations from 72 templates for development. The actual evaluation uses 48 separately authored regression cases and 24 shorter paraphrases. Each set balances six intents across English, Hindi, Marathi and Hinglish. The filename phase13_holdout.json is historical. Developers saw these examples while writing rules. All 48 have a rule match. The paraphrases were added later and became visible during prompt evaluation. Neither set estimates production accuracy.

| Cases and method | 0.5B correct | Macro F1 | 1.5B correct | Macro F1 |
|---|---:|---:|---:|---:|
| Regression before Phase 13 | 9/48 | .085 | unmeasured | — |
| Regression with rules | 46/48 | .976 | 48/48 | 1.000 |
| Paraphrases with rules | 1/24 | .024 | 7/24 | .263 |
| Paraphrases with rules and optional intent pass | 11/24 | .416 | 18/24 | .720 |

baseline13.json records the old implementation at 0a9f578. The phase13_small/large and transfer_small/large reports include first-pass model output scores before rules. Raw regression intent was 10/48 and 22/48 respectively. Both hybrid models matched all annotated present spans for location (19), budget (8), configuration (9) and timeline (16). The smaller model added one spurious location and had two inference failures. Only intent is annotated on paraphrases. Failed calls count as misses.

intent_probe.py scored 19/24 with the dedicated prompt alone. refined_small.json and refined.json measure the application path, which preserves explicit rules and requires extraction to succeed. The smaller model failed once. The larger model got English 6/6, Hindi 4/6, Marathi 3/6 and Hinglish 5/6. Two callbacks became visits, three declines were misclassified and one complaint was missed. Keep human review. Median observed refined latency was 2.38s and 3.34s respectively. Concurrent local checks and variable model output limit timing comparisons.

The backend suite uses synthetic page-specific passages, local embeddings, pgvector and Ollama. It exercises multilingual amenity queries, citations, unsupported claims, instruction-like content, project isolation and failed replacement. It does not establish broad multilingual retrieval quality or OCR accuracy on real documents. Next freeze a separately authored evaluation before further tuning, including indirect refusals, ambiguous amounts, callbacks and Marathi complaints.
