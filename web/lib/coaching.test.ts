import { test } from "node:test";
import assert from "node:assert/strict";
import { driverStats, METRIC_TYPES } from "./analytics.ts";
import { COACHING, ruleCoaching } from "./coaching.ts";

const e = (event_type: string, day: string, severity = "LOW") => ({ driver_id: "A", event_type, severity, timestamp: `2026-12-${day}T08:00:00` });

test("every behaviour has help and an action; advice targets the worst three", () => {
  for (const t of METRIC_TYPES) assert.ok(COACHING[t]?.help && COACHING[t].action, t);
  const camera = [e("PHONE", "01", "HIGH"), e("PHONE", "02", "HIGH"), e("YAWN", "03"), e("LOOK_AWAY", "04"), e("FATIGUE", "05")];
  const [a] = driverStats(camera, [], ["A"]);
  const c = ruleCoaching(a);
  assert.equal(c.actions.length, 3);
  assert.equal(c.actions[0], COACHING.PHONE.action);
  const [idle] = driverStats([], [], ["A"]);
  assert.equal(ruleCoaching(idle).actions.length, 1);
});
