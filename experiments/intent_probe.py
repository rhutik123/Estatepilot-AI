"""Diagnostic on synthetic paraphrases."""

import json
from pathlib import Path

from estatepilot.intent import classify
from phase13 import ModelSettings, Ollama, transfer_cases

if __name__ == "__main__":
    model = Ollama(ModelSettings(ollama_chat_model="qwen2.5:1.5b"))
    rows = [
        (lang, expected["intent"], classify(model, text))
        for lang, text, expected in transfer_cases()
    ]
    print(sum(a == b for _, a, b in rows), len(rows))
    Path(__file__).with_name("probe.json").write_text(json.dumps(rows, indent=2))
