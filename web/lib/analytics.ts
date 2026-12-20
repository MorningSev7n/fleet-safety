// Per-driver figures for the Drivers page. Pure functions, no database.
import { calculateDriverScores, drivingHours, eventPoints, SHIFT_HOURS, type ScoreEvent } from "./scoring.ts";

export type Event = ScoreEvent & { driver_id: string; event_type: string; severity: string; timestamp: string };

export const METRIC_TYPES = ["PHONE", "EYES_CLOSED", "LOOK_AWAY", "YAWN", "FATIGUE", "SPEEDING", "HARSH_BRAKING", "HARSH_CORNERING"];

export type DriverStats = {
  driver_id: string;
  score: number;
  classification: string;
  counts: Record<string, number>;
  total: number;
  high: number;
  hours: number;
  /** Points per 8-hour shift, not capped at 100 like the score: who needs the owner most. */
  risk: number;
  topType: string;
  /** The behaviour costing the most points: what to coach first. */
  topRisk: string;
};

/** Inclusive "YYYY-MM-DD" bounds; leave both out for all time. */
export function driverStats(camera: Event[], driving: Event[], drivers: string[], from?: string, to?: string): DriverStats[] {
  const within = (e: Event) => (!from || e.timestamp.slice(0, 10) >= from) && (!to || e.timestamp.slice(0, 10) <= to);
  const all = [...camera, ...driving].filter(within);
  const dates = all.map((e) => e.timestamp.slice(0, 10)).sort();
  const first = from ?? dates[0];
  const last = to ?? dates.at(-1);
  const days = first && last ? Math.round((Date.parse(last) - Date.parse(first)) / 86_400_000) + 1 : 1;
  const hours = (driver: string) => drivingHours(driver, days);

  return calculateDriverScores(all, drivers, undefined, undefined, hours).map((s) => {
    const own = all.filter((e) => e.driver_id === s.driver_id);
    const counts: Record<string, number> = {};
    const points: Record<string, number> = {};
    for (const e of own) {
      counts[e.event_type] = (counts[e.event_type] ?? 0) + 1;
      points[e.event_type] = (points[e.event_type] ?? 0) + eventPoints(e.severity, e.event_type);
    }
    const biggest = (of: Record<string, number>) => Object.entries(of).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    return {
      driver_id: s.driver_id,
      score: s.score,
      classification: s.classification,
      counts,
      total: own.length,
      high: own.filter((e) => e.severity === "HIGH").length,
      hours: hours(s.driver_id),
      risk: (s.points_deducted * SHIFT_HOURS) / hours(s.driver_id),
      topType: biggest(counts),
      topRisk: biggest(points),
    };
  });
}

export const needsMost = (stats: DriverStats[]) =>
  [...stats].sort((a, b) => a.score - b.score || b.risk - a.risk || a.driver_id.localeCompare(b.driver_id));

/** Change against the previous period, as a plain number. null = no change. */
export function change(now: number, before: number, higherIsBetter = false) {
  if (now === before) return null;
  return { label: `${now > before ? "↑" : "↓"} ${Math.abs(now - before)}`, good: now > before === higherIsBetter };
}

export const PERIODS = [{ days: "7", label: "7 days" }, { days: "30", label: "30 days" }, { days: "all", label: "All time" }];

/** The selected period and the one before it. today is "YYYY-MM-DD". */
export function periodRange(param: unknown, today: string) {
  const days = PERIODS.find((p) => p.days === param)?.days ?? "30";
  const n = Number(days); // NaN for "all"
  const ago = (k: number) => new Date(Date.parse(`${today}T00:00:00Z`) - k * 86_400_000).toISOString().slice(0, 10);
  return {
    days,
    label: days === "all" ? "all time" : `last ${days} days`,
    from: n ? ago(n - 1) : undefined,
    to: n ? today : undefined,
    before: n ? { from: ago(2 * n - 1), to: ago(n) } : null,
  };
}

/** Events on each day from `from` to `to` inclusive, so quiet days show as zero. */
export function daily(events: { timestamp: string }[], from: string, to: string) {
  const counts = new Map<string, number>();
  for (const e of events) counts.set(e.timestamp.slice(0, 10), (counts.get(e.timestamp.slice(0, 10)) ?? 0) + 1);
  const days: { day: string; count: number }[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    days.push({ day, count: counts.get(day) ?? 0 });
  }
  return days;
}
