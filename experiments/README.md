# Intent classification experiment

Synthetic English text only. Six labels in intents.json cover inventory requests, price questions, visits, complaints, requests to reconnect and general conversation. Each label has six training phrases, two validation phrases and two test phrases in that order. Three greeting variants per training phrase give 108 training examples. Evaluation has 12 examples per split. No real records, phone numbers or documents are used.

## Reproduction from repository root

```powershell
py -3.12 -m venv .venv/ml
.venv/ml/Scripts/python -m pip install -r ml-requirements.lock --extra-index-url https://download.pytorch.org/whl/cpu
New-Item -ItemType Directory -Force .venv/ml/bert
foreach ($name in 'vocab.txt','config.json','pytorch_model.bin') {
 Invoke-WebRequest "https://huggingface.co/prajjwal1/bert-tiny/resolve/6f75de8b60a9f8a2fdf7b69cbd86d9e64bcb3837/$name" -OutFile ".venv/ml/bert/$name"
}
.venv/ml/Scripts/python experiments/train.py
```

BERT-tiny on CPU, two threads, seed 42, AdamW 0.003, batch 12, 16 epochs, earliest highest validation accuracy. Both conditions train the newly initialized classification head. The adapter additionally trains query and value LoRA, rank 8, alpha 16, dropout 0.05. The training script verifies nonzero adapter weights and saves them to ignored .venv/ml/adapter. No changes to Ollama or live lead ranking.

| Condition | Epoch | Test accuracy | Macro F1 |
|---|---:|---:|---:|
| Frozen encoder | 3 | 4/12 | 0.269 |
| LoRA | 9 | 10/12 | 0.822 |

See results.json for per-class metrics and confusion matrices. Rows are true labels and columns are predictions in dataset order. Small templated vocabulary, a single seed and only two test examples per class make the estimate highly uncertain. Validate with a larger reviewed multilingual dataset before operational use. The pinned PEFT version warned that support for this Transformers release will end in a future version.

## Additional holdouts
Run .venv/ml/Scripts/python experiments/train.py --challenge to repeat training with unchanged splits and evaluate the selected weights on challenge.json. Eight distinct synthetic messages per class include colloquial English and Romanized Hindi. None exactly match the original sixty. The frozen encoder scored 16/48 (macro F1 0.309), LoRA 27/48 (0.549). See challenge_results.json for the confusion matrices. The original adapter is untouched. This harder set suggests limited generalization.

Run .venv/Scripts/python experiments/evaluate.py with local Ollama configured for an independent 12-message test of production-path extraction plus rules. Exact matches including correctly absent values were intent 5/12, location 12/12 and budget 11/12. See inquiries.json and extraction.json. These are synthetic checks, not customer accuracy estimates. Review intent labels before use.

## Phase 13
Run python experiments/synthetic13.py for 1,152 deterministic demo development rows (72 templates, four location and four budget variants each). Generated JSONL is ignored and reproducible. Locations represent hypothetical requests. These are neither verified inventory nor independent customer observations. No weights are trained by this script.

phase13_holdout.json contains 12 manually authored cases in each of English, Hindi, Marathi and Hinglish. Each language has two consecutive examples per label in phase13.LABELS order. The other columns are exact source spans for location, budget, configuration and timeline. Null denotes absent. Contact refusals use other. The cases are disjoint from generated messages, but visible during development. They are a regression benchmark.

On the original implementation at 194ce80, python experiments/phase13.py qwen2.5:0.5b baseline13.json measured 9/48 intents and macro F1 0.085 on CPU. Model a8b0c5157701. Test with python -m pytest experiments/test_phase13.py. Use a different output filename for subsequent runs.

The development benchmark now records model-only and assisted scores from the same inference. Errors are included in the denominator. The additional phase13_transfer.json contains one paraphrase per intent per language in label order, written after the first rule pass. Use --transfer to evaluate intent only. No tuning on that file was used in the first comparison.
