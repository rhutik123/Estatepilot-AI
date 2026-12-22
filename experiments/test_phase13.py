from collections import Counter

from phase13 import cases, score
from synthetic13 import examples


def test_splits():
    rows = list(examples())
    test = list(cases())
    assert len({r["text"] for r in rows}) == 1152
    assert len({s for _, s, _ in test}) == 48
    assert set(Counter((lang, y["intent"]) for lang, _, y in test).values()) == {2}
    assert not {s for _, s, _ in test}.intersection(r["text"] for r in rows)
    assert set(Counter((r["language"], r["intent"]) for r in rows).values()) == {48}


def test_metrics():
    rows = [{"expected": y, "predicted": y, "ms": 2} for _, _, y in cases()]
    assert score(rows)["macro_f1"] == 1
    rows[0]["predicted"] = {}
    assert score(rows)["errors"] == 1
    assert score(rows)["intent_correct"] == 47


def test_transfer_split():
    from phase13 import transfer_cases

    messages = {text for _, text, _ in transfer_cases()}
    assert len(messages) == 24
    assert messages.isdisjoint(text for _, text, _ in cases())
    assert messages.isdisjoint(r["text"] for r in examples())
