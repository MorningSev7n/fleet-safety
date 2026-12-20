"""Check the risk weights and the per-shift score."""

import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from scoring import calculate_driver_scores, driving_hours, event_points

assert event_points("HIGH", "EYES_CLOSED") == 15
assert event_points("HIGH", "PHONE") == 10
assert event_points("LOW", "PHONE") == 0
assert event_points("HIGH", "YAWN") == 0

events = pd.DataFrame({
    "timestamp": ["2026-11-01T08:00:00"] * 4,
    "driver_id": ["DRIVER_001"] * 4,
    "event_type": ["SPEEDING"] * 4,
    "severity": ["HIGH"] * 4,
})

assert calculate_driver_scores(events)["score"].iloc[0] == 60          # one shift
assert calculate_driver_scores(events, days=7)["score"].iloc[0] == 92  # 40 hours
assert driving_hours("DRIVER_006", 30) == 8

asleep = events.assign(event_type=["EYES_CLOSED", "SPEEDING", "SPEEDING", "SPEEDING"])
assert calculate_driver_scores(asleep, days=7)["score"].iloc[0] == 74   # capped under target
assert calculate_driver_scores(asleep.assign(severity="MEDIUM"), days=7)["score"].iloc[0] == 96

print("ok: scoring")
