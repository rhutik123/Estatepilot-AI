"""Run with the API environment, synthetic texts only."""

import json
from pathlib import Path

from estatepilot.qualification import provider, qualify

root = Path(__file__).parent
model = provider()
cases = json.loads((root / "inquiries.json").read_text())
keys = ["intent", "location", "budget"]
outputs = []
for text, *expected in cases:
    facts = qualify(text, model)["facts"]
    outputs.append({key: facts[key] for key in keys})
scores = {
    key: sum(out[key] == case[i + 1] for case, out in zip(cases, outputs, strict=True))
    for i, key in enumerate(keys)
}
report = {
    "model": model.config.ollama_chat_model,
    "examples": len(cases),
    "exact_matches": scores,
    "outputs": outputs,
}
print(scores)
(root / "extraction.json").write_text(json.dumps(report, indent=2))
