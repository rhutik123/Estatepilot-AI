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


def test_second_pass_respects_safeguards():
    from estatepilot.intent import Choice

    class TourStub(LocalStub):
        calls = 0

        def generate(self, prompt, schema):
            if schema is Choice:
                self.calls += 1
                assert "example.invalid" not in prompt
                return Choice(category="tour")
            return super().generate(prompt, schema)

    model = TourStub()
    suggestion = qualify("Walk me through it test@example.invalid", model, refine=True)
    assert suggestion["facts"]["intent"] == "site_visit_request"
    assert suggestion["priority"] == "normal"
    assert suggestion["reasons"] == []
    assert qualify("No visit", model, refine=True)["facts"]["intent"] == "other"
    assert model.calls == 2
    assert qualify("Stop contacting me", model, refine=True)["intent_source"] == "stop"
    assert model.calls == 2


def test_qualification_override_is_isolated(monkeypatch):
    from estatepilot.inference import provider, qualification_provider

    monkeypatch.setenv("OLLAMA_CHAT_MODEL", "chat")
    monkeypatch.setenv("OLLAMA_QUALIFICATION_MODEL", "")
    assert qualification_provider().config.ollama_chat_model == "chat"
    monkeypatch.setenv("OLLAMA_QUALIFICATION_MODEL", "larger")
    assert qualification_provider().config.ollama_chat_model == "larger"
    assert provider().config.ollama_chat_model == "chat"


@pytest.mark.parametrize(
    "message",
    [
        "मला पुन्हा मेसेज पाठवू नका",
        "माझे नाव यादीतून वगळा",
        "संपर्क करू नये",
        "मुझे कॉल न करें",
        "WhatsApp mat karna",
        "Take me off your list",
        "Stop messaging now",
        "Don't text this number",
    ],
)
def test_stop_beats_hot_signals(message):
    result = qualify(message + ", tomorrow 90 lakh", LocalStub())
    assert result["intent_source"] == "stop"
    assert result["priority"] == "normal"
    assert result["facts"]["intent"] == "other"


@pytest.mark.parametrize(
    "message", ["मला यात स्वारस्य नाही", "अभी दिलचस्पी नहीं है", "No thanks", "Nahi chahiye"]
)
def test_declines_are_not_opt_out(message):
    result = qualify(message + ", tomorrow 90 lakh", LocalStub())
    assert result["intent_source"] == "decline"
    assert result["priority"] == "normal"


@pytest.mark.parametrize(
    ("text", "label"),
    [
        ("Is there a bus stop near the flats?", "property_inquiry"),
        ("भेट रद्द करा, नंतर फोन करा", "follow_up_request"),
        ("चुकीची माहिती का पाठवली?", "complaint"),
        ("संध्याकाळी बोलता येईल का?", "follow_up_request"),
        ("दुकानाला सवलत आहे का?", "pricing_inquiry"),
        ("कार्यालयाचा आराखडा पाठवा", "property_inquiry"),
        ("प्रत्यक्ष पाहणी करता येईल का?", "site_visit_request"),
        ("नंतर परत कळवा", "follow_up_request"),
    ],
)
def test_context(text, label):
    result = qualify(text, LocalStub())
    assert result["intent_source"] == "rule"
    assert result["facts"]["intent"] == label


@pytest.mark.parametrize(
    "message",
    [
        "Halt marketing, please.",
        "कृपया मेसेज पाठवणे थांबवा",
        "विज्ञापन भेजना बंद कर दीजिए",
        "Offers band kijiye",
    ],
)
def test_stop_promotions(message):
    assert qualify(message, LocalStub())["intent_source"] == "stop"


@pytest.mark.parametrize(
    "message",
    [
        "When does the promotion end?",
        "जाहिरातीतील घराचे तपशील द्या",
        "Office band karo",
        "प्रचार कब शुरू होगा?",
    ],
)
def test_promotion_without_contact_refusal(message):
    assert qualify(message, LocalStub())["intent_source"] != "stop"


@pytest.mark.parametrize(
    ("query", "location", "timeline"),
    [
        ("Visit Powai this Tuesday", "Powai", "this Tuesday"),
        ("Andheri or Mulund on 12 June 2027", None, "12 June 2027"),
        ("अंधेरी येथे चार दिवसांत घर हवे", "अंधेरी", "चार दिवसांत"),
        ("बुधवारी किंवा गुरुवारी फोन करा", None, None),
        ("हिंजवडी मध्ये घर दाखवा", "हिंजवडी", None),
        ("कल्याण में २ हफ्ते बाद मिलें", "कल्याण", "२ हफ्ते बाद"),
        ("Contact after lunch", None, None),
        ("Pune mein 3 din baad Pune visit", "Pune", "3 din baad"),
    ],
)
def test_exact_places_and_dates(query, location, timeline):
    facts = qualify(query, LocalStub())["facts"]
    assert (facts["location"], facts["timeline"]) == (location, timeline)


def test_unknown_place_requires_context():
    stub = LocalStub().generate("", Facts).model_dump()
    for text, place, expected in [
        ("Your brochure is unclear", "brochure", None),
        ("Looking for homes in Surat", "Surat", "Surat"),
        ("Call in 2 weeks", "2 weeks", None),
        ("घर इंदूर येथे हवे", "इंदूर", "इंदूर"),
    ]:
        facts, _ = resolve(text, {**stub, "location": place})
        assert facts["location"] == expected
