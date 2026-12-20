"""Plain-language driver summary: Gemini when it can, fixed rules when it can't."""

import json
import os
import urllib.request

MODEL = "gemini-3.5-flash-lite"
URL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"
TIMEOUT_SECONDS = 15

PROMPT = (
    "You help a fleet owner coach drivers. In at most 4 short sentences of plain English, "
    "no headings or lists, written to the owner about the driver (never say 'you'), summarise this driver's safety record and give one coaching tip. "
    "The score (0-100) is points per 8 hours driven, from camera and driving events. Use only the data given."
)


def _count(events):
    """{'PHONE HIGH': 2, ...} from a table with event_type and severity."""

    pairs = (events["event_type"] + " " + events["severity"]).value_counts()
    return {name: int(n) for name, n in pairs.items()}


def rule_summary(data):
    events = {**data["camera_events"], **data["driving_events"]}
    text = f"{data['driver_id']} has a safety score of {data['score']}/100 ({data['rating']})."

    if not events:
        return text + " No safety events are recorded."

    totals, high = {}, 0

    for key, n in events.items():
        name, severity = key.rsplit(" ", 1)
        totals[name] = totals.get(name, 0) + n
        high += n if severity == "HIGH" else 0

    name, count = max(totals.items(), key=lambda item: item[1])
    event = name.replace("_", " ").lower()

    return (
        f"{text} {sum(events.values())} events are recorded, {high} of them high severity. "
        f"The most frequent is {event} ({count}), so start coaching there."
    )


def summarize(driver_id, score, rating, camera_events, driving_events):
    """
    Return (text, note) for one driver's events. note is None when Gemini wrote the text.
    Only the driver id, score and event counts are sent: no names, pictures or times.
    """

    data = {
        "driver_id": driver_id,
        "score": int(score),
        "rating": rating,
        "camera_events": _count(camera_events),
        "driving_events": _count(driving_events),
    }

    key = os.environ.get("GEMINI_API_KEY", "").strip()

    if not key or key == "your-key-here":
        return rule_summary(data), "Basic summary: no GEMINI_API_KEY in .env."

    body = {
        "systemInstruction": {"parts": [{"text": PROMPT}]},
        "contents": [{"parts": [{"text": json.dumps(data)}]}],
        "generationConfig": {
            "maxOutputTokens": 500,
            "thinkingConfig": {"thinkingLevel": "MINIMAL"},
        },
    }

    try:
        request = urllib.request.Request(
            URL,
            data=json.dumps(body).encode(),
            headers={"Content-Type": "application/json", "x-goog-api-key": key},
        )

        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            candidate = json.load(response)["candidates"][0]

        text = "".join(part.get("text", "") for part in candidate["content"]["parts"]).strip()

        if not text or candidate.get("finishReason") != "STOP":
            raise ValueError("incomplete answer")

    except Exception as error:
        # Only the type and HTTP status: never echo anything that could hold the key.
        reason = f"{type(error).__name__} {getattr(error, 'code', '')}".strip()
        return rule_summary(data), f"Basic summary: Gemini was not available ({reason})."

    return text, None
