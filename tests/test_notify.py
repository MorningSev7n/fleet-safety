"""Check the Telegram alert rules with fake values (nothing is sent)."""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import notify

sent = []
notify._post = lambda token, chat_id, text: sent.append((token, chat_id, text))

# No config: silent no-op.
os.environ["TELEGRAM_BOT_TOKEN"] = ""
os.environ["TELEGRAM_CHAT_ID"] = ""
assert notify.notify_owner("DRIVER_001", "PHONE", now=1000) is False

os.environ["TELEGRAM_BOT_TOKEN"] = "fake-token"
os.environ["TELEGRAM_CHAT_ID"] = "fake-chat"
assert notify.notify_owner("DRIVER_001", "EYES_CLOSED", now=1000) is True
assert notify.notify_owner("DRIVER_001", "PHONE", now=1030) is False  # under a minute
assert notify.notify_owner("DRIVER_001", "LOOK_AWAY", now=1061) is True

import time
time.sleep(0.2)  # let the background threads finish
assert len(sent) == 2
assert "DRIVER_001" in sent[0][2] and "eyes closed for 2+ seconds" in sent[0][2]

assert set(notify.MESSAGES) == {"EYES_CLOSED", "PHONE", "LOOK_AWAY", "FATIGUE"}
print("ok: notify")
