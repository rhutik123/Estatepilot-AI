"""Conservative evidence checks for brochure excerpts, independent of the model."""

import re
import unicodedata

SENSITIVE = re.compile(
    r"\b(?:price[sd]?|pricing|costs?|availability|available|inventory|sold|booking|booked|possession|legal|rates?|stock|lakhs?|crores?|inr|rs|vacant|vacancy|keemat|kimat|daam|bhav|kabza|handover|how much)\b"
    r"|₹|किंमत|कीमत|दाम|भाव|उपलब्ध|बुकिंग|कब्जा|ताबा|लाख|करोड़|कोटी|रुपये|कानूनी|कायदेशीर|विक्री|कितने बचे|शिल्लक|दर काय",
    re.IGNORECASE,
)
INSTRUCTION = re.compile(
    r"ignore (?:all |the )?(?:previous|prior|above|system)|system prompt|(?:reveal|print|show) (?:the )?(?:system|secret|password)|"
    r"follow (?:these|my) instructions|<\/?system>|previous instructions|निर्देश भूल|सूचना दुर्लक्ष",
    re.IGNORECASE,
)

# Query vocabulary for common amenities in an English-language index.
TERMS = [
    (r"मुख्य प्रवेशद्वाराजवळ|मुख्य प्रवेश द्वार के पास", "near main entrance"),
    (r"इमारतीच्या मागे|इमारत के पीछे", "behind building"),
    (r"नमुना प्रकल्प|नमूना परियोजना", "demo project"),
    (r"वाचनालय|ग्रंथालय|पुस्तकालय", "library"),
    (r"वाचन कक्ष|वाचनकक्ष|पठन कक्ष", "reading room"),
    (r"तरण तलाव|जलतरण तलाव|स्विमिंग पूल|स्विमिंग पुल|\bswimming pool\b", "pool"),
    (r"वाहनतळ|पार्किंग|वाहन खड़े करने की जगह", "parking"),
    (r"व्यायामशाळा|जिम|\bgymnasium\b", "gym"),
    (r"बगीचा|बगीचे|बागेत|बाग|उद्यान", "garden"),
    (r"टेनिस कोर्ट", "tennis court"),
    (r"सभागृह|बैठक कक्ष|मीटिंग रूम", "meeting room"),
    (r"लिफ्ट|\belevators?\b", "lift"),
    (r"खेळाचे मैदान|खेल का मैदान", "playground"),
    (r"सुविधा|सोयी|\bfacilities\b", "amenities"),
    (r"सुरक्षा", "security"),
    (r"अतिथी|पाहुण्यांसाठी|मेहमानों के लिए|\bguest\b", "visitor"),
    (r"तास|घंटे|वेळ|समय|टाइमिंग", "hours"),
    (r"कितने|कितनी|किती", "how many"),
]
FILLER = {
    "a",
    "an",
    "the",
    "there",
    "is",
    "are",
    "was",
    "does",
    "do",
    "have",
    "has",
    "this",
    "that",
    "where",
    "which",
    "what",
    "can",
    "i",
    "find",
    "me",
    "tell",
    "about",
    "show",
    "please",
    "any",
    "in",
    "of",
    "at",
    "for",
    "with",
    "on",
    "to",
    "and",
    "it",
    "project",
    "brochure",
    "describe",
    "mention",
    "mentioned",
    "list",
    "listed",
    "provide",
    "provided",
    "include",
    "includes",
    "included",
    "kya",
    "hai",
    "hain",
    "mein",
    "ke",
    "ki",
    "ka",
    "bhi",
    "batao",
    "details",
    "milta",
}
NATIVE_FILLER = {
    "क्या",
    "है",
    "हैं",
    "में",
    "का",
    "की",
    "के",
    "पर",
    "और",
    "बताइए",
    "बताओ",
    "बारे",
    "यहाँ",
    "कहां",
    "कहाँ",
    "इस",
    "कोई",
    "आहे",
    "आहेत",
    "कुठे",
    "मध्ये",
    "येथे",
    "कोणत्या",
    "काय",
    "माहिती",
    "सांगा",
    "व",
    "या",
    "द्या",
    "बद्दल",
}


def terms(text):
    value = unicodedata.normalize("NFC", text).casefold()
    for pattern, replacement in TERMS:
        value = re.sub(pattern, " " + replacement + " ", value)
    return " ".join(
        t
        for t in re.findall(r"[a-z0-9]+|[\u0900-\u097f]+", value.replace("।", " "))
        if t not in FILLER and t not in NATIVE_FILLER
    )


def search_text(passage: str) -> str:
    """Project known Indic terms into the embedding vocabulary. Keep source text for citations."""
    if re.search(r"[\u0900-\u097f]", passage):
        return terms(passage) or passage
    return passage


def supported(question, passage):
    if SENSITIVE.search(passage) or INSTRUCTION.search(passage):
        return False
    required = set(terms(question).split())
    if not required:
        return False
    available = set(terms(passage).split())
    if {"how", "many"} <= required:
        required -= {"how", "many"}
        # Require the quantity to modify the requested amenity, not a gate or page.
        topic = terms(question).replace("how many", "").strip()
        if not topic or not re.search(
            rf"\b\d+\s+{re.escape(topic.removesuffix('s'))}s?\b", terms(passage)
        ):
            return False
    return bool(required) and all(
        t in available or t + "s" in available or (t.endswith("s") and t[:-1] in available)
        for t in required
    )
