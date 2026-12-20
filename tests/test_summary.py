"""Check the driver summary with a fake key and a fake Gemini (nothing is sent)."""

import io
import json
import os
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import summary

camera = pd.DataFrame({"event_type": ["PHONE", "PHONE"], "severity": ["HIGH", "HIGH"], "snapshot": ["a.jpg", "b.jpg"]})
driving = pd.DataFrame({"event_type": ["SPEEDING"], "severity": ["LOW"]})
args = ("DRIVER_001", 98, "Excellent", camera, driving)

sent = []


def fake_urlopen(request, timeout):
    sent.append((request, timeout))
    return io.BytesIO(json.dumps({"candidates": [{"finishReason": "STOP", "content": {"parts": [{"text": "All good."}]}}]}).encode())


def offline(request, timeout):
    raise OSError("fake-key must not be shown")


summary.urllib.request.urlopen = fake_urlopen

# No key: rule-based text, nothing sent.
os.environ["GEMINI_API_KEY"] = ""
text, note = summary.summarize(*args)
assert "DRIVER_001" in text and "98/100" in text and "phone (2)" in text and "2 of them high" in text
assert note and not sent

# Most frequent is counted across severities.
mixed = pd.DataFrame({"event_type": ["YAWN"] * 4 + ["PHONE"] * 3, "severity": ["LOW", "LOW", "HIGH", "HIGH"] + ["HIGH"] * 3})
assert "yawn (4)" in summary.summarize("DRIVER_001", 98, "Excellent", mixed, driving.head(0))[0]

# Fake key: Gemini's text, key in the header only, pictures never sent.
os.environ["GEMINI_API_KEY"] = "fake-key"
assert summary.summarize(*args) == ("All good.", None)
request, timeout = sent[0]
assert timeout == summary.TIMEOUT_SECONDS
assert "fake-key" not in request.full_url and b".jpg" not in request.data

# No network: fallback, and the key is not in the message.
summary.urllib.request.urlopen = offline
text, note = summary.summarize(*args)
assert "98/100" in text and "OSError" in note and "fake-key" not in note

# A driver with no events.
assert "No safety events" in summary.summarize("DRIVER_002", 100, "Excellent", camera.head(0), driving.head(0))[0]

print("ok: summary")
