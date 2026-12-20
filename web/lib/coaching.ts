// What each behaviour means and what the owner can do about it. Also the advice used when Gemini is unavailable.
import { nice } from "./labels.ts";
import type { DriverStats } from "./analytics.ts";

export const COACHING: Record<string, { help: string; action: string }> = {
  PHONE: { help: "Phone held near the face while driving.", action: "Agree a no-phone rule: phone stays in a holder or the glovebox until parked." },
  EYES_CLOSED: { help: "Eyes shut for over a second. A sign of drowsiness.", action: "Ask about sleep and shift length; require a rest stop at the first alarm." },
  LOOK_AWAY: { help: "Head turned away from the road.", action: "Set mirrors and navigation before leaving; pull over to handle anything else." },
  YAWN: { help: "Yawning, an early sign of tiredness.", action: "Schedule a short break before long or late trips." },
  FATIGUE: { help: "Eyes closed often within one minute.", action: "Stop the trip for a rest and review this driver's schedule." },
  SPEEDING: { help: "Faster than the speed limit.", action: "Review the speeding times together and plan trips with more time." },
  HARSH_BRAKING: { help: "Stopping suddenly and hard.", action: "Coach a longer following distance, at least 3 seconds." },
  HARSH_CORNERING: { help: "Taking turns too fast.", action: "Coach slowing down before the turn, not during it." },
};

export type Coaching = { summary: string; actions: string[] };

export function ruleCoaching(d: DriverStats): Coaching {
  if (!d.total) return { summary: `${d.driver_id} has no safety events in this period.`, actions: ["Tell the driver they had a clean period."] };
  const points = (t: string) => (t === d.topRisk ? 1 : 0);
  const worst = Object.keys(d.counts).filter((t) => COACHING[t]).sort((a, b) => points(b) - points(a) || d.counts[b] - d.counts[a]).slice(0, 3);
  return {
    summary: `${d.driver_id} scores ${d.score}/100 (${d.classification}) with ${d.total} events, ${d.high} high severity. The biggest risk is ${nice(d.topRisk).toLowerCase()}; review its snapshot with the driver.`,
    actions: worst.map((t) => COACHING[t].action),
  };
}
