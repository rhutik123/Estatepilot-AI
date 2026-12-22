"""Deterministic synthetic development data. No customer or inventory records."""

import json
from itertools import product
from pathlib import Path

LABELS = (
    "property_inquiry",
    "pricing_inquiry",
    "site_visit_request",
    "complaint",
    "follow_up_request",
    "other",
)
# Three distinct phrasings per intent. Names of localities are query preferences only.
TEMPLATES = {
    "en": [
        ["Show me homes", "Any apartments for sale?", "Looking for a family flat"],
        ["Send pricing", "What is the asking price?", "How much per square foot?"],
        ["Arrange a tour", "Schedule a site visit", "I want to view the property"],
        ["My complaint is unresolved", "Your team was rude", "I am unhappy with the service"],
        ["Contact me later", "Please call back", "Remind me next month"],
        ["Good afternoon", "Many thanks", "Understood"],
    ],
    "hi": [
        ["घर चाहिए", "फ्लैट की जानकारी दें", "क्या कोई अपार्टमेंट है?"],
        ["दाम बताएं", "क्या भाव है?", "कीमत पूछनी है"],
        ["साइट विजिट तय करें", "फ्लैट देखना है", "घर दिखाइए"],
        ["शिकायत दर्ज करें", "बुरा अनुभव रहा", "सेवा खराब थी"],
        ["बाद में कॉल करें", "दोबारा फोन करें", "मुझे याद दिलाएं"],
        ["नमस्कार", "शुक्रिया", "समझ गया"],
    ],
    "mr": [
        ["मला घर हवे", "सदनिकेचा तपशील हवा", "फ्लॅटची माहिती द्या"],
        ["भाव सांगा", "किंमत सांगा", "किती रुपये लागतील?"],
        ["भेट ठरवायची आहे", "साइट बघायची आहे", "घर दाखवा"],
        ["तक्रार नोंदवा", "सेवा वाईट होती", "खूप उशीर झाला"],
        ["परत कॉल करा", "नंतर फोन करा", "आठवण करून द्या"],
        ["नमस्कार मंडळी", "आभारी आहे", "समजले"],
    ],
    "hinglish": [
        ["Flat chahiye", "Property ka detail do", "Ghar dhund raha hoon"],
        ["Price batao", "Kya bhav hai?", "Kitna paisa lagega?"],
        ["Visit fix karo", "Site dikhao", "Ghar dekhne aana hai"],
        ["Bekaar service thi", "Meri shikayat hai", "Bahut delay hua"],
        ["Call back kijiye", "Phir phone karna", "Later contact karo"],
        ["Samajh gaya", "Dhanyavaad", "Good evening ji"],
    ],
}
CONTEXT = {
    "en": (["Kharadi", "Vashi", "Aundh", "Dadar"], ["40 lakh", "1 cr", "85 lac", "2 crore"]),
    "hinglish": (
        ["Kothrud", "Vashi", "Dadar", "Panvel"],
        ["48 lakh", "70 lac", "1.4 cr", "2 crore"],
    ),
    "hi": (["वाशी", "दादर", "पनवेल", "औंध"], ["४० लाख", "७० लाख", "१ करोड़", "२ करोड़"]),
    "mr": (["कोथरूड", "दादर", "पनवेल", "औंध"], ["४५ लाख", "६० लाख", "१ कोटी", "२ कोटी"]),
}


def examples():
    for language, groups in TEMPLATES.items():
        for intent, phrases in zip(LABELS, groups, strict=True):
            for phrase, location, budget in product(phrases, *CONTEXT[language]):
                # Neutral context is identical across classes and cannot identify the label.
                yield {
                    "language": language,
                    "text": f"{location} | {budget} | {phrase}",
                    "intent": intent,
                    "location": location,
                    "budget": budget,
                }


if __name__ == "__main__":
    rows = list(examples())
    assert len({r["text"] for r in rows}) == len(rows) == 1152
    target = Path(__file__).with_name("synthetic13.jsonl")
    target.write_text(
        "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf8"
    )
    print(len(rows), "synthetic examples")
