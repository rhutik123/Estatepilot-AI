# Phase 14 evaluation

Run in the API environment from the repository root with local Ollama qwen2.5:1.5b installed. Use fresh filenames under experiments. Run each command separately.

```powershell
python -m pytest -q experiments/test_phase14.py
python experiments/phase14.py repeat-development.json
python experiments/phase14.py repeat-independent.json --unseen
python verify.py --beat --restore
```

## Design

The first 56 cases were committed at 0c9d86c before changing qualification. Each language has 14 inquiries, including explicit contact refusals, offer declines, complaints, callbacks, property details, prices and visits. Labels include verbatim spans for location, budget, configuration and timeline. Conflicting amounts have a null budget. A model failure counts as an intent miss. The stop metric counts only explicit contact refusal flags.

The first set was visible during rule development and therefore measures regression coverage. The second set of 32 new messages was authored after the changes and frozen with the classifier at 9cb22b3. It has eight messages per language including two explicit stops, one decline and all six intents. It focuses on intent and refusals with no positive slot labels. Tests check exact text separation from Phase 13 and between splits. The same developer authored both sets. They cannot establish population performance, linguistic independence or real consent.

## Development results

The first-pass baseline in phase14_before.json scored 36/56 intents, Marathi 7/14, macro F1 0.607 and 0/8 stops. The revised pipeline in phase14_after.json scored 56/56, Marathi 14/14, macro F1 1.000 and 8/8 stops. Neither run had a false stop or inference error. The revised run recovered all 13 locations, four budgets and six configurations but only six of seven timelines. It added two spurious locations. Do not use these scores to authorize automation.

## OCR and evidence

Tests generate a three-page synthetic PDF with an English image between searchable pages. They verify page alignment, blank middle page rejection, timeout and malformed OCR output, a failed replacement followed by successful retrieval of the earlier version, citations from four query languages and abstention on unsupported details. Count tests distinguish amenity quantities from unrelated numbers. The scanned source language here is English. Native Marathi and Hindi scan recognition remains unverified.

## Independent result at 03cebc8

phase14_final.json records the one-time run before adding promotion-stop patterns. Intent was correct on 28/32 (87.5%, macro F1 0.900). English scored 8/8, Marathi 7/8, Hindi 6/8 and Hinglish 7/8. Only 4/8 stop requests were detected, one per language. There were zero false stops, three spurious locations and zero model errors. A correct other label can still miss a refusal. Every report includes the normalized source file digest and predictions in fixture order.

The four missed requests concerned ceasing communication or ending promotional messages. A subsequent rule change covers these expressions. The deterministic regression check in test_phase14.py now detects all 16 labelled refusals and zero false positives across the 88 examples. It assumes extraction succeeded and reuses seen examples. This is not a new independent estimate. Keep the original report for comparison and collect new blind examples before estimating generalization again.
