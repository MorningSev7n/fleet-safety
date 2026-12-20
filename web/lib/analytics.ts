// Per-driver figures for the Drivers page. Pure functions, no database.
import { calculateDriverScores, type ScoreEvent } from "./scoring.ts";

export type Event = ScoreEvent & { driver_id: string; event_type: string; severity: string; timestamp: string };

export const METRIC_TYPES = ["PHONE", "EYES_CLOSED", "LOOK_AWAY", "YAWN", "FATIGUE", "SPEEDING", "HARSH_BRAKING", "HARSH_CORNERING"];

export type DriverStats = {
  driver_id: string;
  score: number;
  classification: string;
  counts: Record<string, number>;
  total: number;
  high: number;
  /** Severity points from camera and driving events: who needs the owner most. */
  risk: number;
  topType: string;
};

/** Inclusive "YYYY-MM-DD" bounds; leave both out for all time. */
export function driverStats(camera: Event[], driving: Event[], drivers: string[], from?: string, to?: string): DriverStats[] {
  const within = (e: Event) => (!from || e.timestamp.slice(0, 10) >= from) && (!to || e.timestamp.slice(0, 10) <= to);
  const all = [...camera, ...driving].filter(within);
  const risk = calculateDriverScores(all, drivers);

  return calculateDriverScores(driving, drivers, from, to).map((s) => {
    const own = all.filter((e) => e.driver_id === s.driver_id);
    const counts: Record<string, number> = {};
    for (const e of own) counts[e.event_type] = (counts[e.event_type] ?? 0) + 1;
    return {
      driver_id: s.driver_id,
      score: s.score,
      classification: s.classification,
      counts,
      total: own.length,
      high: own.filter((e) => e.severity === "HIGH").length,
      risk: risk.find((r) => r.driver_id === s.driver_id)!.points_deducted,
      topType: Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "",
    };
  });
}

export const needsMost = (stats: DriverStats[]) =>
  [...stats].sort((a, b) => b.risk - a.risk || a.score - b.score || a.driver_id.localeCompare(b.driver_id));

/** Change against the previous period. null = nothing to show. */
export function change(now: number, before: number, higherIsBetter = false) {
  if (now === before) return null;
  const good = now > before === higherIsBetter;
  if (before === 0) return { label: "new", good };
  return { label: `${now > before ? "↑" : "↓"} ${Math.round((Math.abs(now - before) / before) * 100)}%`, good };
}
