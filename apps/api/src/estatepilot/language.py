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
# Advisory signals only. A declined offer does not imply a contact opt-out.
STOP = re.compile(
    r"\b(?:cease|end|halt|stop)\s+(?:all\s+)?(?:communication[s]?|contact|promotions?|marketing|ads|offers)\b"
    r"|\b(?:promo[s]?|ads|offers|messages?|updates?)\s+(?:bhejna\s+)?band\s+(?:karo|kijiye|karna)\b"
    r"|(?:जाहिराती?|विज्ञापन|प्रचार|ऑफर|संदेश|मेसेज)\s*(?:पाठवणे|पाठवणं|भेजना)?\s*(?:थांबवा|बंद करा|बंद कर)"
    r"|"
    r"\b(?:unsubscribe|opt[ -]?out)\b|^\s*(?:please\s+)?stop\b|"
    r"\bstop\s+(?:sending|contacting|texting|calling|messaging|messages|calls|updates)\b"
    r"|\b(?:do not|don['’]t|never|no more|no further)\s+(?:call|contact|message|text|whatsapp|email|updates)"
    r"|\b(?:remove|delete|drop|take)\s+(?:me|my (?:number|contact))\s+(?:off|from)\b"
    r"|\b(?:call|phone|message|msg|contact|whatsapp|sms)\s+(?:mat|nako)\b"
    r"|\b(?:number|contact|list)\b.{0,24}\b(?:hata|nikaal|nikal|delete|kadha)\b"
    r"|(?:फोन|कॉल|संपर्क|मैसेज|संदेश|मेसेज|एसएमएस|व्हॉट्सअॅप)\s*"
    r"(?:(?:करू|कर|करना|पाठवू|भेजना|भेजें|पाठवणे)\s*)?(?:मत|नको|नका|नये|बंद|न\s+(?:कर|भेज))"
    r"|(?:नंबर|क्रमांक|संपर्क|यादी|सूची).{0,24}(?:हटा|निकाल|काढा|वगळा|हटवा)",
    re.IGNORECASE,
)
DECLINE = re.compile(
    r"\b(?:not interested|no longer interested|no thanks|i['’]ll pass|no interest|interest nahi|nahi lena|nahi chahiye)\b"
    r"|(?:रस|गरज|इच्छा|स्वारस्य|रुचि|दिलचस्पी|रुची|जरूरत|ज़रूरत)\s*(?:आता |ही )?(?:नाही|नहीं)"
    r"|(?:विचार|बेत) (?:सोडला|रद्द)|(?:फिलहाल|अभी) नहीं|(?:घर|फ्लॅट|सदनिका) नको",
    re.IGNORECASE,
)
NEGATIVE_VISIT = re.compile(
    r"(?:no|skip (?:the )?|don't want (?:a )?|cancel (?:the )?)\s*(?:site )?(?:visit|tour|viewing)|visit (?:nahi|cancel)|भेट (?:नको|रद्द)|साइट नहीं",
    re.IGNORECASE,
)

# Strong evidence takes precedence over weak cues like a currency amount.
INTENTS = [
    (
        "complaint",
        r"\b(?:complain\w*|rude|disappointed|unhappy|ignored|missed|awful|unacceptable|upset|shikayat|kharab|bekaar)\b|khush nahi|गलत|शिकायत|खराब|नाराज़|चुकीची माहिती|फसवणूक|दिशाभूल|गैरवर्तन|अपमान|असभ्य|बदतमीजी|खोटे आश्वासन|(?:उत्तर|प्रतिसाद|जवाब).{0,16}(?:नाही|नहीं)|galat|dhokha|jawab nahi|conflicting information|nobody responded|no response|misled|misleading|तक्रार|त्रास|दुर्लक्ष|वाईट|उशीर",
    ),
    (
        "site_visit_request",
        r"\b(?:visit|tour|viewing|walkthrough|in person|dekhna|dikhao)\b|देखना|दिखा|साइट देख|साइट विजिट|पाहायला|बघाय|भेट ठर|दाखवा|प्रत्यक्ष (?:पाहणी|भेट)|दाखवू|पाहणी कर|भेट द्याय|walk around|dekh sakte",
    ),
    (
        "follow_up_request",
        r"\b(?:call|phone|ring|callback|contact|remind\w*|follow[ -]?up|get back|wapas)\b|फोन|कॉल|संपर्क|याद दिला|आठवण|बोलू|बोलता ये|परत कळवा|बात (?:कर|कीजिए)|baat kar|speak to me|reach out",
    ),
    (
        "pricing_inquiry",
        r"\b(?:prices?|pricing|costs?|rates?|quote|discounts?|charges?|fees?|how much|kitn\w*|bhav|rebate|payable|final amount|what would i pay)\b|सवलत|खर्च|छूट|कीमत|किंमत|किती|कितन|रेट|दर |दाम|भाव",
    ),
    (
        "property_inquiry",
        r"\b(?:details?|amenities|floor plans?|looking for|chahiye|want|need|parking|balcon\w*|flats?|apartments?|offices?|shops?|homes?|layout|bhk)\b|जानकारी|नक्शा|चाहिए|माहिती|हवे|तपशील|आराखडा|सदनिका|शोधतोय",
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
    if blocked or DECLINE.search(clean):
        facts["intent"] = "other"
        source = "stop" if blocked else "decline"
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
