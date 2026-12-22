from collections import Counter

from phase13 import FIELDS, LABELS, cases, transfer_cases
from phase14 import InferenceError, cases14, evaluate, metrics
from synthetic13 import examples


def test_independent_cases():
    rows = cases14()
    texts = {r["text"].casefold() for r in rows}
    assert len(rows) == len(texts) == 56
    assert texts.isdisjoint(t.casefold() for _, t, _ in [*cases(), *transfer_cases()])
    assert texts.isdisjoint(r["text"].casefold() for r in examples())
    assert Counter(r["lang"] for r in rows) == dict.fromkeys(["en", "hi", "mr", "hinglish"], 14)
    for lang in ("en", "hi", "mr", "hinglish"):
        group = [r for r in rows if r["lang"] == lang]
        assert {r["intent"] for r in group} == set(LABELS)
        assert sum(r["stop"] for r in group) == 2
    for row in rows:
        assert all(row[f] is None or row[f] in row["text"] for f in FIELDS)


def test_failures_are_misses():
    class Offline:
        def generate(self, *args):
            raise InferenceError()

    result = metrics(evaluate(Offline(), cases14()))
    assert result["errors"] == 56
    assert result["stops"] == 8
    assert result["detected"] == result["intent_correct"] == 0
