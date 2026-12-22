from collections import Counter

from phase13 import FIELDS, LABELS, cases, transfer_cases
from phase14 import DATA, InferenceError, cases14, evaluate, metrics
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


def test_unseen_split():
    rows = cases14(DATA.with_name("phase14_unseen.json"))
    texts = {r["text"].casefold() for r in rows}
    assert len(texts) == len(rows) == 32
    assert texts.isdisjoint(r["text"].casefold() for r in cases14())
    assert texts.isdisjoint(t.casefold() for _, t, _ in [*cases(), *transfer_cases()])
    assert texts.isdisjoint(r["text"].casefold() for r in examples())
    for lang in ("en", "hi", "mr", "hinglish"):
        group = [r for r in rows if r["lang"] == lang]
        assert len(group) == 8
        assert {r["intent"] for r in group} == set(LABELS)
        assert sum(r["stop"] for r in group) == 2


def test_post_evaluation_refusal_regression():
    """Exercise only the deterministic signal, independent of model success."""
    from estatepilot.language import STOP, clean_text

    for row in cases14() + cases14(DATA.with_name("phase14_unseen.json")):
        assert bool(STOP.search(clean_text(row["text"]))) == row["stop"]


def test_phase15():
    rows = cases14(DATA.with_name("phase15.json"))
    prior = cases14() + cases14(DATA.with_name("phase14_unseen.json"))
    texts = {r["text"].casefold() for r in rows}
    assert len(rows) == len(texts) == 32
    assert texts.isdisjoint(r["text"].casefold() for r in prior)
    assert texts.isdisjoint(t.casefold() for _, t, _ in [*cases(), *transfer_cases()])
    assert texts.isdisjoint(r["text"].casefold() for r in examples())
    for row in rows:
        assert all(row[k] is None or row[k] in row["text"] for k in FIELDS)
    for lang in ["en", "hi", "mr", "hinglish"]:
        group = [r for r in rows if r["lang"] == lang]
        assert len(group) == 8
        assert {r["intent"] for r in group} == set(LABELS)


def test_phase15_transfer():
    rows = cases14(DATA.with_name("phase15_transfer.json"))
    texts = {r["text"].casefold() for r in rows}
    assert len(rows) == len(texts) == 16
    for name in ("phase14.json", "phase14_unseen.json", "phase15.json"):
        assert texts.isdisjoint(r["text"].casefold() for r in cases14(DATA.with_name(name)))
    assert texts.isdisjoint(t.casefold() for _, t, _ in [*cases(), *transfer_cases()])
    assert texts.isdisjoint(r["text"].casefold() for r in examples())
    for row in rows:
        assert all(row[k] is None or row[k] in row["text"] for k in FIELDS)
    assert Counter(r["lang"] for r in rows) == dict.fromkeys(["en", "mr", "hi", "hinglish"], 4)
