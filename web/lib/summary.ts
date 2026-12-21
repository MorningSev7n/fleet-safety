// Server-only. Gemini coaching plan for one driver, with a rule-based fallback.
import { ruleCoaching, type Coaching } from "./coaching";
import { ruleDay, type DayFacts, type DriverStats } from "./analytics";

const MODEL = "gemini-3.5-flash-lite";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const PROMPT =
  "You help a fleet owner coach a driver. Use plain simple English and only the data given. " +
  "summary: at most 2 short sentences on how this driver is doing and the main risk. " +
  "actions: exactly 3 things the owner can do this week, most important first, each under 18 words, " +
  "starting with a verb, specific and tied to this driver's events. " +
  "biggest_risk is the behaviour to coach first; say to review its camera snapshot face to face when it is a camera behaviour. " +
  "The score (0-100) is points per 8 hours driven, from camera and driving events.";

type Schema = Record<string, unknown>;

/** One structured Gemini answer. Throws on a missing key, error, timeout or unexpected reply. */
async function ask(prompt: string, data: unknown, schema: Schema) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const res = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: prompt }] },
      contents: [{ parts: [{ text: JSON.stringify(data) }] }],
      generationConfig: {
        maxOutputTokens: 600,
        thinkingConfig: { thinkingLevel: "MINIMAL" },
        responseMimeType: "application/json",
        responseSchema: schema,
      },
    }),
    signal: AbortSignal.timeout(15_000),
    // Same figures within an hour reuse the answer, so visitors can't burn through the free quota.
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const candidate = (await res.json()).candidates[0];
  const text = candidate.content.parts.map((p: { text?: string }) => p.text ?? "").join("").trim();
  if (!text || candidate.finishReason !== "STOP") throw new Error("incomplete answer");
  return JSON.parse(text);
}

const unavailable = (error: unknown) =>
  (error as Error).message === "GEMINI_API_KEY is not set" ? "GEMINI_API_KEY is not set." : `Gemini was not available (${(error as Error).name}).`;

export async function summarize(d: DriverStats): Promise<Coaching & { note: string | null }> {
  // Only the driver id, score and event counts are sent.
  const data = { driver_id: d.driver_id, score: d.score, rating: d.classification, hours_driven: d.hours, biggest_risk: d.topRisk, events: d.counts, high_severity: d.high };
  try {
    const { summary, actions } = await ask(PROMPT, data, {
      type: "OBJECT",
      properties: { summary: { type: "STRING" }, actions: { type: "ARRAY", items: { type: "STRING" } } },
      required: ["summary", "actions"],
    });
    if (typeof summary !== "string" || !Array.isArray(actions) || !actions.length) throw new Error("unexpected answer");
    return { summary, actions: actions.slice(0, 3).map(String), note: null };
  } catch (error) {
    return { ...ruleCoaching(d), note: `Standard advice: ${unavailable(error)}` };
  }
}

const DAY_PROMPT =
  "You tell a fleet owner what happened on one day, from their drivers' safety events. Use plain simple English and only the data given. " +
  "summary: 2 or 3 short sentences. Say how bad the day was (how many events, how many high severity), the main behaviours, " +
  "and which drivers caused most of it, by driver id. Severity is LOW, MEDIUM or HIGH; HIGH is the dangerous one. " +
  "Events are camera (phone, eyes closed, look away, yawn, fatigue) and driving (speeding, harsh braking, harsh cornering).";

/** Gemini summary of one day, with a rule-based fallback. Only driver ids and event counts are sent. */
export async function summarizeDay(f: DayFacts): Promise<{ summary: string; note: string | null }> {
  if (!f.total) return { summary: ruleDay(f), note: null };
  try {
    const { summary } = await ask(DAY_PROMPT, f, { type: "OBJECT", properties: { summary: { type: "STRING" } }, required: ["summary"] });
    if (typeof summary !== "string" || !summary.trim()) throw new Error("unexpected answer");
    return { summary: summary.trim(), note: null };
  } catch (error) {
    return { summary: ruleDay(f), note: `Standard summary: ${unavailable(error)}` };
  }
}
