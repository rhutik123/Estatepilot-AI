"""Separate CPU experiment. Run from repository root."""

import json
from copy import deepcopy
from pathlib import Path

import torch
from peft import LoraConfig, TaskType, get_peft_model
from transformers import BertForSequenceClassification, BertTokenizer

root = Path(__file__).parent
base = Path(".venv/ml/bert")
dataset = json.loads((root / "intents.json").read_text())
labels = list(dataset)
torch.set_num_threads(2)
tokenizer = BertTokenizer.from_pretrained(str(base), local_files_only=True)
assert len({s for rows in dataset.values() for s in rows}) == 60


def split(start, end, prefixes):
    samples = [
        (p + s, y)
        for y, rows in enumerate(dataset.values())
        for s in rows[start:end]
        for p in prefixes
    ]
    return tokenizer([x for x, _ in samples], padding=True, return_tensors="pt"), torch.tensor(
        [y for _, y in samples]
    )


train, y = split(0, 6, ["", "Hi, ", "Hello team, "])
val, vy = split(6, 8, [""])
test, ty = split(8, 10, [""])


def metrics(pred, ty=ty):
    matrix = torch.bincount(ty * 6 + pred, minlength=36).reshape(6, 6)
    result = {}
    for i, name in enumerate(labels):
        hits = matrix[i, i].item()
        precision = hits / max(1, matrix[:, i].sum().item())
        recall = hits / matrix[i].sum().item()
        result[name] = {
            "precision": precision,
            "recall": recall,
            "f1": 2 * precision * recall / max(1e-10, precision + recall),
        }
    return {
        "accuracy": (pred == ty).float().mean().item(),
        "macro_f1": sum(r["f1"] for r in result.values()) / 6,
        "classes": result,
        "confusion": matrix.tolist(),
    }


def fit(adapter, challenge=False):
    torch.manual_seed(42)
    model = BertForSequenceClassification.from_pretrained(
        str(base), num_labels=6, local_files_only=True, weights_only=True
    )
    if adapter:
        model = get_peft_model(
            model,
            LoraConfig(
                task_type=TaskType.SEQ_CLS,
                r=8,
                lora_alpha=16,
                target_modules=["query", "value"],
                lora_dropout=0.05,
            ),
        )
    else:
        model.bert.requires_grad_(False)
    optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=0.003)
    best = -1
    for epoch in range(16):
        model.train()
        for idx in torch.randperm(len(y)).split(12):
            loss = model(**{k: v[idx] for k, v in train.items()}, labels=y[idx]).loss
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
        model.eval()
        with torch.no_grad():
            count = (model(**val).logits.argmax(1) == vy).sum().item()
        if count > best:
            best = count
            chosen = deepcopy(model.state_dict())
            selected = epoch + 1
    model.load_state_dict(chosen)
    if adapter:
        assert any("lora_B" in n and p.abs().sum() > 0 for n, p in model.named_parameters())
        if not challenge:
            model.save_pretrained(".venv/ml/adapter")
    if challenge:
        extra = json.loads((root / "challenge.json").read_text())
        assert list(extra) == labels
        texts = [s for rows in extra.values() for s in rows]
        assert len(set(texts)) == 48 and not set(texts).intersection(
            s for rows in dataset.values() for s in rows
        )
        targets = torch.tensor([y for y, rows in enumerate(extra.values()) for _ in rows])
        with torch.no_grad():
            inputs = tokenizer(texts, padding=True, return_tensors="pt")
            return {"epoch": selected, **metrics(model(**inputs).logits.argmax(1), targets)}
    with torch.no_grad():
        return {
            "epoch": selected,
            "validation_correct": best,
            **metrics(model(**test).logits.argmax(1)),
        }


if __name__ == "__main__":
    assert metrics(ty)["macro_f1"] == 1
    import sys

    challenge = "--challenge" in sys.argv
    results = {"frozen": fit(False, challenge), "lora": fit(True, challenge)}
    (root / ("challenge_results.json" if challenge else "results.json")).write_text(
        json.dumps(results, indent=2)
    )
    for name, run in results.items():
        print(name, run["epoch"], run["accuracy"], run["macro_f1"])
