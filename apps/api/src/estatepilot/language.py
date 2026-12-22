"""Multilingual evidence for demo inquiries. Return source spans, never invented values."""

import re
import unicodedata

CONTACT = re.compile(r"\S+@\S+|(?<!\d)\+?\d(?:[\s().-]*\d){9,}(?!\d)")
PLACES = re.compile(
    r"(?<!\w)(?:Navi Mumbai|Mumbai|Pune|Thane|Nashik|Nagpur|Baner|Kharadi|Wakad|Dadar|Vashi|"
    r"Panvel|Kothrud|Aundh|Kalyan|Pimpri|Delhi|Bengaluru|Hyderabad|Noida|Jaipur|Goa)(?!\w)"
    r"|नवी मुंबई|मुंबई|पुणे|पुण्यात|ठाणे|नाशिक|नागपूर|बाणेर|खराडी|वाकड|दादर|वाशी|पनवेल|कोथरूड|औंध|कल्याण|पिंपरी|दिल्ली",
    re.IGNORECASE,
)
AMOUNT = r"\d+(?:[,.]\d+)*"
CURRENCY = r"(?:lakhs?|lacs?|crores?|cr|inr|लाख|करोड़|करोड|कोटी|रुपये|रुपए)"
SLOTS = {
    "budget": re.compile(
        rf"(?<!\w){AMOUNT}\s*{CURRENCY}(?![a-z])|(?:₹|INR|Rs\.?)\s*{AMOUNT}(?:\s*{CURRENCY})?",
        re.IGNORECASE,
    ),
    "configuration": re.compile(
        r"(?<!\w)(?:\d+(?:\.\d+)?\s*(?:b\s*h\s*k|r\s*k|बी\s*एच\s*के|आर\s*के)|studio|स्टुडिओ|स्टूडियो)(?![a-z])",
        re.IGNORECASE,
    ),
    "timeline": re.compile(
        r"\b(?:next (?:week|month|year)|today|tomorrow|within \d+ (?:days?|weeks?|months?)|kal|aaj|baad mei?n)\b|अगले (?:हफ्ते|महीने)|पुढच्या (?:आठवड्यात|महिन्यात)|उद्या|आज|बाद में|नंतर|(?<!\w)कल(?!\w)",
        re.IGNORECASE,
    ),
    "property_type": re.compile(
        r"\b(?:flat|apartment|office|shop|villa|house|residential|commercial)\b|फ्ल[ॅै]ट|घर|दुकान|ऑफिस|कार्यालय|सदनिका|व्यावसायिक|निवासी",
        re.IGNORECASE,
    ),
    "purpose": re.compile(
        r"\b(?:investment|self[- ]use|rental income|invest|khud ke liye)\b|निवेश|गुंतवणूक|स्वतःसाठी|रहने के लिए",
        re.IGNORECASE,
    ),
}
STOP = re.compile(
    r"\b(?:do not|don't|never|no more)\s+(?:call|contact|message|text)|\b(?:unsubscribe|stop|opt out)\b|(?:call|phone|message) mat|(?:फोन|कॉल|संपर्क|मैसेज)\s*(?:मत|नको|करू नका)|संपर्क न करें",
    re.IGNORECASE,
)
NEGATIVE_VISIT = re.compile(
    r"(?:no|don't want (?:a )?|cancel (?:the )?)\s*(?:site )?(?:visit|tour|viewing)|visit nahi|भेट नको|साइट नहीं",
    re.IGNORECASE,
)

# Strong evidence takes precedence over weak cues like a currency amount.
INTENTS = [
    (
        "complaint",
        r"\b(?:complain\w*|rude|disappointed|unhappy|ignored|missed|awful|unacceptable|upset|shikayat|kharab|bekaar)\b|khush nahi|गलत|शिकायत|खराब|नाराज़|तक्रार|त्रास|दुर्लक्ष|वाईट|उशीर",
    ),
    (
        "site_visit_request",
        r"\b(?:visit|tour|viewing|walkthrough|in person|dekhna|dikhao)\b|देखना|दिखा|साइट देख|साइट विजिट|पाहायला|बघाय|भेट ठर|दाखवा",
    ),
    (
        "follow_up_request",
        r"\b(?:call|phone|ring|callback|contact|remind\w*|follow[ -]?up|get back|wapas)\b|फोन|कॉल|संपर्क|याद दिला|आठवण",
    ),
    (
        "pricing_inquiry",
        r"\b(?:prices?|pricing|costs?|rates?|quote|discounts?|charges?|fees?|how much|kitn\w*|bhav)\b|कीमत|किंमत|किती|कितन|रेट|दर |दाम|भाव",
    ),
    (
        "property_inquiry",
        r"\b(?:details?|amenities|floor plans?|looking for|chahiye|want|need|parking|balcon\w*|flats?|apartments?|offices?|shops?|homes?)\b|जानकारी|नक्शा|चाहिए|माहिती|हवे|तपशील",
    ),
    (
        "other",
        r"\b(?:thanks|thank you|good (?:morning|afternoon|evening|night)|shukriya|dhanyavaad|hello|okay)\b|धन्यवाद|नमस्कार|आभारी|शुक्रिया",
    ),
]


def clean_text(message):
    return CONTACT.sub("[redacted]", unicodedata.normalize("NFC", message))


def resolve(clean, model_facts):
    facts = model_facts.copy()
    for k, v in facts.items():
        if k != "intent" and (
            not v
            or "[redacted]" in v
            or not re.search(r"(?<!\w)" + re.escape(v) + r"(?!\w)", clean, re.IGNORECASE)
        ):
            facts[k] = None
    for name, pattern in SLOTS.items():
        matches = list(pattern.finditer(clean))
        facts[name] = (
            matches[0][0]
            if len(matches) == 1
            else (facts[name] if not matches and name == "purpose" else None)
        )
    places = list(PLACES.finditer(clean))
    if places:
        facts["location"] = places[0][0] if len(places) == 1 else None
    elif facts["location"] and (
        any(re.search(p, facts["location"]) for p in SLOTS.values())
        or any(re.search(p, facts["location"], re.IGNORECASE) for _, p in INTENTS)
    ):
        facts["location"] = None
    blocked = bool(STOP.search(clean))
    source = "model"
    if blocked:
        facts["intent"] = "other"
        source = "stop"
    else:
        for intent, pattern in INTENTS:
            if intent == "site_visit_request" and NEGATIVE_VISIT.search(clean):
                continue
            if re.search(pattern, clean, re.IGNORECASE):
                facts["intent"] = intent
                source = "rule"
                break
    if NEGATIVE_VISIT.search(clean) and facts["intent"] == "site_visit_request":
        facts["intent"] = "other"
        source = "rule"
    return facts, source
