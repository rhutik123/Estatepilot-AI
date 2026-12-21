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
