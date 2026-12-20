import { test } from "node:test";
import assert from "node:assert/strict";
import { change, driverStats, needsMost } from "./analytics.ts";

const e = (driver_id: string, event_type: string, severity: string, day: string) => ({
  driver_id, event_type, severity, timestamp: `2026-12-${day}T08:00:00`,
});

test("score uses driving events, risk uses both, dates filter", () => {
  const camera = [e("A", "PHONE", "HIGH", "10"), e("A", "PHONE", "HIGH", "11"), e("A", "PHONE", "HIGH", "01")];
  const driving = [e("B", "SPEEDING", "MEDIUM", "10")];
  const [a, b] = driverStats(camera, driving, ["A", "B"], "2026-12-05", "2026-12-12");
  assert.equal(a.score, 100);
  assert.equal(a.risk, 20);
  assert.equal(a.total, 2);
  assert.equal(a.topType, "PHONE");
  assert.equal(b.score, 95);
  assert.deepEqual(needsMost([b, a]).map((s) => s.driver_id), ["A", "B"]);
});

test("change badge", () => {
  assert.deepEqual(change(3, 2), { label: "↑ 50%", good: false });
  assert.deepEqual(change(90, 100, true), { label: "↓ 10%", good: false });
  assert.deepEqual(change(2, 0), { label: "new", good: false });
  assert.equal(change(4, 4), null);
});
