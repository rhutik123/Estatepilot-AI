"""Evaluate frozen synthetic inquiries without changing application state."""

import argparse
import hashlib
import json
import time
from pathlib import Path

from phase13 import FIELDS, InferenceError, ModelSettings, Ollama, qualify, score

DATA = Path(__file__).with_suffix(".json")


def cases14(dataset=DATA):
    return json.loads(dataset.read_text(encoding="utf8"))


def evaluate(model, cases):
    rows = []
    for case in cases:
        started = time.monotonic()
        expected = {key: case[key] for key in ["intent", *FIELDS]}
        predicted = {}
        stopped = False
        try:
            result = qualify(case["text"], model, refine=True)
            predicted = {key: result["facts"][key] for key in expected}
            stopped = result["intent_source"] == "stop"
        except InferenceError:
            pass
        rows.append(
            {
                "lang": case["lang"],
                "expected": expected,
                "predicted": predicted,
                "stop": case["stop"],
                "flag": stopped,
                "ms": round(1000 * (time.monotonic() - started)),
            }
        )
    return rows


def metrics(rows):
    return {
        **score(rows),
        "stops": sum(r["stop"] for r in rows),
        "detected": sum(r["stop"] and r["flag"] for r in rows),
        "false_alarms": sum(not r["stop"] and r["flag"] for r in rows),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output")
    parser.add_argument("--model", default="qwen2.5:1.5b")
    split = parser.add_mutually_exclusive_group()
    split.add_argument("--unseen", action="store_true")
    split.add_argument("--phase15", action="store_true")
    split.add_argument("--transfer15", action="store_true")
    args = parser.parse_args()
    model = Ollama(ModelSettings(ollama_chat_model=args.model))
    dataset = DATA.with_name("phase14_unseen.json") if args.unseen else DATA
    if args.phase15:
        dataset = DATA.with_name("phase15.json")
    if args.transfer15:
        dataset = DATA.with_name("phase15_transfer.json")
    rows = evaluate(model, cases14(dataset))
    report = {
        "model": args.model,
        "sha256": hashlib.sha256(dataset.read_text(encoding="utf8").encode()).hexdigest(),
        "total": metrics(rows),
        "languages": {
            lang: metrics([r for r in rows if r["lang"] == lang])
            for lang in sorted({r["lang"] for r in rows})
        },
        "predictions": [[r["predicted"], r["flag"]] for r in rows],
    }
    DATA.with_name(args.output).write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf8"
    )
    print(report["total"])
