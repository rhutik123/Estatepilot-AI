import pytest
from estatepilot.language import clean_text, resolve
from estatepilot.qualification import Facts, qualify


class LocalStub:
    def generate(self, prompt, schema):
        assert "[redacted]" not in prompt or "invalid" not in prompt
        return Facts(
            name=None,
            location=None,
            budget=None,
            configuration=None,
            timeline=None,
            purpose=None,
            property_type=None,
            intent="other",
        )


@pytest.mark.parametrize(
    ("query", "label", "location", "amount"),
    [
        ("कल ठाणे में ३ बीएचके दिखाएं, ९० लाख तक", "site_visit_request", "ठाणे", "९० लाख"),
        ("वाकड येथे १ कोटी पर्यंत फ्लॅट हवे", "property_inquiry", "वाकड", "१ कोटी"),
        ("2 bhk ka price kya hai in Panvel?", "pricing_inquiry", "Panvel", None),
        ("Please call about Kharadi, ₹45,00,000", "follow_up_request", "Kharadi", "₹45,00,000"),
        ("My complaint about the tour is unresolved", "complaint", None, None),
    ],
)
def test_script_and_intent(query, label, location, amount):
    result = qualify(query, LocalStub())["facts"]
    assert (result["intent"], result["location"], result["budget"]) == (label, location, amount)


@pytest.mark.parametrize(
    "message", ["Do not call", "फोन मत करना", "फोन करू नका", "Please call mat karo"]
)
def test_refusal_is_not_a_hot_lead(message):
    result = qualify(message + " tomorrow, 80 lakh", LocalStub())
    assert result["intent_source"] == "stop"
    assert result["priority"] == "normal"


def test_ambiguity_and_privacy():
    result = qualify("Pune or Mumbai, 2 BHK or 3 BHK, 45 lakh or 60 lakh", LocalStub())["facts"]
    assert result["configuration"] is result["location"] is result["budget"] is None
    assert clean_text("१" * 10 + " demo@example.invalid") == "[redacted] [redacted]"
    assert qualify("No visit, call later", LocalStub())["facts"]["intent"] == "follow_up_request"


def test_unfamiliar_location_keeps_grounded_model_evidence():
    facts = LocalStub().generate("", Facts).model_dump()
    facts.update(location="Alibag", intent="property_inquiry")
    resolved, source = resolve("Alibag?", facts)
    assert source == "model"
    assert resolved["location"] == "Alibag"
    assert resolve("AlibagWest", facts)[0]["location"] is None
