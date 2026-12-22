"""Run from root with the API environment and an installed local Ollama tag."""

import argparse
import json
import statistics
import time
from pathlib import Path

from estatepilot.inference import InferenceError, ModelSettings, Ollama
from estatepilot.qualification import qualify

ROOT = Path(__file__).parent
LABELS = [
    "property_inquiry",
    "pricing_inquiry",
    "site_visit_request",
    "complaint",
    "follow_up_request",
    "other",
]
FIELDS = ["location", "budget", "configuration", "timeline"]


def cases():
    groups = json.loads((ROOT / "phase13_holdout.json").read_text(encoding="utf8"))
    for lang, rows in groups.items():
        assert len(rows) == 2 * len(LABELS)
        for n, (message, *values) in enumerate(rows):
            assert all(v is None or v in message for v in values)
            yield (
                lang,
                message,
                {"intent": LABELS[n // 2], **dict(zip(FIELDS, values, strict=True))},
            )


def score(rows):
    labels = {}
    for label in LABELS:
        actual = sum(r["expected"]["intent"] == label for r in rows)
        predicted = sum(r["predicted"].get("intent") == label for r in rows)
        hits = sum(r["predicted"].get("intent") == label == r["expected"]["intent"] for r in rows)
        labels[label] = {
            "precision": hits / max(predicted, 1),
            "recall": hits / max(actual, 1),
            "f1": 2 * hits / max(actual + predicted, 1),
        }
    fields = {}
    for field in FIELDS:
        present = [r for r in rows if r["expected"][field]]
        fields[field] = {
            "present": len(present),
            "correct_present": sum(
                r["predicted"].get(field) == r["expected"][field] for r in present
            ),
            "spurious": sum(
                bool(r["predicted"].get(field)) and not r["expected"][field] for r in rows
            ),
        }
    return {
        "cases": len(rows),
        "intent_correct": sum(
            r["expected"]["intent"] == r["predicted"].get("intent") for r in rows
        ),
        "macro_f1": statistics.mean(v["f1"] for v in labels.values()),
        "classes": labels,
        "slots": fields,
        "errors": sum(not r["predicted"] for r in rows),
        "median_ms": statistics.median(r["ms"] for r in rows),
    }


def benchmark(tag, dest):
    llm = Ollama(ModelSettings(ollama_chat_model=tag))
    rows = []
    for lang, message, expected in cases():
        start = time.monotonic()
        try:
            result = qualify(message, llm)["facts"]
            prediction = {k: result[k] for k in expected}
        except InferenceError:
            prediction = {}
        rows.append(
            {
                "lang": lang,
                "expected": expected,
                "predicted": prediction,
                "ms": round(1000 * (time.monotonic() - start)),
            }
        )
        if len(rows) % 12 == 0:
            print(tag, lang, len(rows), flush=True)
    report = {
        "model": tag,
        "total": score(rows),
        "languages": {
            l: score([r for r in rows if r["lang"] == l]) for l in sorted({r["lang"] for r in rows})
        },
        "predictions": [r["predicted"] for r in rows],
    }
    (ROOT / dest).write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf8")
    print(report["total"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("model")
    parser.add_argument("report")
    args = parser.parse_args()
    benchmark(args.model, args.report)
