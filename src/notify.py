"""Telegram owner alert: text only, rate limited, never blocks the camera loop."""

import json
import os
import threading
import time
import urllib.request
from datetime import datetime
from pathlib import Path

# Same .env reading as db.py; an already-set variable wins.
ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
if ENV_FILE.exists():
    for line in ENV_FILE.read_text().splitlines():
        key, sep, value = line.partition("=")
        if sep and not line.lstrip().startswith("#"):
            os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))

MIN_GAP_SECONDS = 60
TIMEOUT_SECONDS = 5
_last_sent = None

# Sent when an alert reaches HIGH, so the seconds match severity.py.
MESSAGES = {
    "EYES_CLOSED": "eyes closed for 2+ seconds",
    "PHONE": "using a phone for 3+ seconds",
    "LOOK_AWAY": "looking away for 4+ seconds",
    "FATIGUE": "showing signs of fatigue, needs a break",
}


def _post(token, chat_id, text):
    try:
        req = urllib.request.Request(
            f"https://api.telegram.org/bot{token}/sendMessage",
            data=json.dumps({"chat_id": chat_id, "text": text}).encode(),
            headers={"Content-Type": "application/json"},
        )
        urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS).close()
    except Exception as e:
        # Print only the error type: the message can contain the token URL.
        print(f"Telegram alert failed ({type(e).__name__})")


def notify_owner(driver_id, event_type, now=None):
    """Start a background send. Returns True if one was started."""
    global _last_sent
    token = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.environ.get("TELEGRAM_CHAT_ID", "").strip()
    if not token or not chat_id:
        return False
    now = time.monotonic() if now is None else now
    if _last_sent is not None and now - _last_sent < MIN_GAP_SECONDS:
        return False
    _last_sent = now
    when = f"{datetime.now():%I:%M %p}".lstrip("0")
    text = f"⚠️ {driver_id}: {MESSAGES[event_type]} ({when})\nPlease check on your driver."
    threading.Thread(target=_post, args=(token, chat_id, text), daemon=True).start()
    return True
