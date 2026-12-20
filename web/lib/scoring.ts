// Port of src/scoring.py. Keep the two in step: same deductions, same thresholds.

export const SEVERITY_DEDUCTIONS = { LOW: 2, MEDIUM: 5, HIGH: 10 } as const;

export const ATTENTION_SCORE = 75;
const DROWSY = ["EYES_CLOSED", "FATIGUE"];

// The score is points per 8-hour shift. Hours are simulated: a real fleet would take them from trip logs.
export const SHIFT_HOURS = 8;
export const DEMO_DRIVER = "DRIVER_006"; // the live demo driver: always one shift, so one event visibly moves the score
const WEEKLY_HOURS: Record<string, number> = { DRIVER_001: 40, DRIVER_002: 45, DRIVER_003: 30, DRIVER_004: 50, DRIVER_005: 35 };

export const drivingHours = (driver: string, days: number) =>
  driver === DEMO_DRIVER ? SHIFT_HOURS : Math.max(SHIFT_HOURS, Math.round(((WEEKLY_HOURS[driver] ?? 40) * days) / 7));

/** Drowsiness weighs more. A yawn, or a phone seen for under a second, is recorded but costs nothing. */
export function eventPoints(severity: string, type?: string) {
  if (type === "YAWN" || (type === "PHONE" && severity === "LOW")) return 0;
  const base = SEVERITY_DEDUCTIONS[severity as keyof typeof SEVERITY_DEDUCTIONS] ?? 0;
  return DROWSY.includes(type ?? "") ? base * 1.5 : base;
}

export type ScoreEvent = {
  timestamp: string | null;
  driver_id: string | null;
  severity: string | null;
  event_type?: string;
};

export type DriverScore = {
  driver_id: string;
  total_events: number;
  low_events: number;
  medium_events: number;
  high_events: number;
  points_deducted: number;
  score: number;
  classification: string;
};

export function getScoreClassification(score: number): string {
  if (score >= 90) return "Excellent";
  if (score >= 75) return "Good";
  if (score >= 60) return "Needs Improvement";
  return "Poor";
}

// pd.to_datetime(..., errors="coerce").dt.date for the ISO text the app stores; null = NaT.
function eventDate(timestamp: string | null): string | null {
  if (!timestamp || Number.isNaN(Date.parse(timestamp))) return null;
  return timestamp.slice(0, 10);
}

/**
 * Scores from the supplied driving events only. Drivers listed in `drivers`
 * with no events in the period keep 100. Dates are inclusive "YYYY-MM-DD".
 */
export function calculateDriverScores(
  drivingEvents: ScoreEvent[],
  drivers?: (string | null)[],
  startDate?: string,
  endDate?: string,
  hours: (driver: string) => number = () => SHIFT_HOURS,
): DriverScore[] {
  let events = drivingEvents.map((e) => ({
    date: eventDate(e.timestamp),
    driver: e.driver_id,
    severity: (e.severity ?? "").toUpperCase(),
    type: e.event_type,
  }));

  // Driver list comes before date filtering so idle drivers still get 100.
  const source = drivers ?? events.map((e) => e.driver);
  const driverList = [...new Set(source.filter((d) => d != null).map(String))].sort();

  if (startDate) events = events.filter((e) => e.date !== null && e.date >= startDate);
  if (endDate) events = events.filter((e) => e.date !== null && e.date <= endDate);

  return driverList.map((driver) => {
    const own = events.filter((e) => String(e.driver) === driver);
    const count = (s: string) => own.filter((e) => e.severity === s).length;
    const low = count("LOW");
    const medium = count("MEDIUM");
    const high = count("HIGH");
    const points = own.reduce((sum, e) => sum + eventPoints(e.severity, e.type), 0);
    const perShift = (points * SHIFT_HOURS) / Math.max(SHIFT_HOURS, hours(driver));
    // Eyes shut 2 s or more (or long fatigue) is never "Good", however many hours dilute it.
    const asleep = own.some((e) => e.severity === "HIGH" && DROWSY.includes(e.type ?? ""));
    const score = Math.min(Math.max(0, Math.round(100 - perShift)), asleep ? ATTENTION_SCORE - 1 : 100);

    return {
      driver_id: driver,
      total_events: own.length,
      low_events: low,
      medium_events: medium,
      high_events: high,
      points_deducted: points,
      score,
      classification: getScoreClassification(score),
    };
  });
}
