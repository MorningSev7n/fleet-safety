// Client-safe helpers (no database import).

/** EYES_CLOSED -> Eyes closed. Display only; exports keep raw values. */
export const nice = (value: unknown) => {
  const s = String(value).replaceAll("_", " ");
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
};

/** Severity limits per type, as set in src/severity.py and scripts/driving_behavior.py. Keep in step. */
export const SEVERITY_LIMITS: Record<string, string> = {
  EYES_CLOSED: "Low 1 s · Medium 1.5 s · High 2 s+",
  PHONE: "Low 0.5 s · Medium 1 s · High 3 s+",
  LOOK_AWAY: "Low 2 s · Medium 3 s · High 4 s+",
  YAWN: "Low 1 s · Medium 2.5 s · High 4 s+",
  FATIGUE: "Low 5 s · Medium 30 s · High 60 s+",
  HARSH_BRAKING: "Low 3.5 m/s² · Medium 4.5 m/s² · High 5.5 m/s²+",
  HARSH_CORNERING: "Low 4.5 m/s² · Medium 5.0 m/s² · High 5.5 m/s²+",
  SPEEDING: "Low 10% over · Medium 20% over · High 30%+ over",
};
