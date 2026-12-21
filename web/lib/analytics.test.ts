import { test } from "node:test";
import assert from "node:assert/strict";
import { change, daily, dayFacts, driverStats, needsMost, periodRange, ruleDay, worstDay } from "./analytics.ts";

const e = (driver_id: string, event_type: string, severity: string, day: string) => ({
  driver_id, event_type, severity, timestamp: `2026-12-${day}T08:00:00`,
});

test("score counts camera and driving events, dates filter", () => {
  const camera = [e("A", "PHONE", "HIGH", "10"), e("A", "PHONE", "HIGH", "11"), e("A", "PHONE", "HIGH", "01")];
  const driving = [e("B", "SPEEDING", "MEDIUM", "10")];
  const [a, b] = driverStats(camera, driving, ["A", "B"], "2026-12-05", "2026-12-12");
  assert.equal(a.score, 97); // 20 points over 46 hours
  assert.equal(Math.round(a.risk), 3);
  assert.equal(a.hours, 46); // 40 h a week over 8 days
  assert.equal(a.total, 2);
  assert.equal(a.topType, "PHONE");
  assert.equal(b.score, 99);
  assert.deepEqual(needsMost([b, a]).map((s) => s.driver_id), ["A", "B"]);
});

test("change badge", () => {
  assert.deepEqual(change(3, 2), { label: "↑ 1", good: false });
  assert.deepEqual(change(90, 100, true), { label: "↓ 10", good: false });
  assert.equal(change(4, 4), null);
});

test("period and the one before it do not overlap", () => {
  const p = periodRange("7", "2026-12-21");
  assert.deepEqual([p.from, p.to, p.before], ["2026-12-15", "2026-12-21", { from: "2026-12-08", to: "2026-12-14" }]);
  assert.equal(periodRange("junk", "2026-12-21").days, "30");
  assert.equal(periodRange("all", "2026-12-21").before, null);
});

test("daily fills quiet days", () => {
  const d = daily([e("A", "PHONE", "LOW", "02"), e("A", "PHONE", "LOW", "02")], "2026-12-01", "2026-12-03");
  assert.deepEqual(d.map((x) => x.count), [0, 2, 0]);
});

test("daily splits by severity, worst day is most high then most events", () => {
  const d = daily([e("A", "PHONE", "LOW", "01"), e("A", "PHONE", "LOW", "01"), e("A", "PHONE", "LOW", "01"), e("B", "SPEEDING", "HIGH", "02"), e("A", "PHONE", "MEDIUM", "02")], "2026-12-01", "2026-12-03");
  assert.deepEqual(d.map((x) => [x.count, x.LOW, x.MEDIUM, x.HIGH]), [[3, 3, 0, 0], [2, 0, 1, 1], [0, 0, 0, 0]]);
  assert.equal(worstDay(d)?.day, "2026-12-02");
  assert.equal(worstDay(daily([], "2026-12-01", "2026-12-03")), undefined);
});

test("day facts and the fallback summary name the worst driver", () => {
  const rows = [e("A", "PHONE", "HIGH", "05"), e("A", "PHONE", "HIGH", "05"), e("B", "EYES_CLOSED", "LOW", "05"), e("B", "EYES_CLOSED", "LOW", "05"), e("B", "YAWN", "LOW", "05"), e("A", "PHONE", "HIGH", "06")];
  const f = dayFacts(rows, "2026-12-05");
  assert.equal(f.total, 5);
  assert.deepEqual(f.drivers.map((d) => d.driver_id), ["A", "B"]);
  assert.equal(ruleDay(f), "5 events, 2 high severity. Most common: eyes closed (2). A had the most high-severity events (2), mostly phone (2).");
  assert.equal(ruleDay(dayFacts(rows, "2026-12-09")), "No safety events on this day.");
});
