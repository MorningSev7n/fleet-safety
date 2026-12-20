// Server-only. Gemini coaching plan for one driver, with a rule-based fallback.
import { ruleCoaching, type Coaching } from "./coaching";
import type { DriverStats } from "./analytics";

const MODEL = "gemini-3.5-flash-lite";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const PROMPT =
  "You help a fleet owner coach a driver. Use plain simple English and only the data given. " +
  "summary: at most 2 short sentences on how this driver is doing and the main risk. " +
  "actions: exactly 3 things the owner can do this week, most important first, each under 18 words, " +
  "starting with a verb, specific and tied to this driver's events. " +
  "biggest_risk is the behaviour to coach first; say to review its camera snapshot face to face when it is a camera behaviour. " +
  "The score (0-100) is points per 8 hours driven, from camera and driving events.";

export async function summarize(d: DriverStats): Promise<Coaching & { note: string | null }> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { ...ruleCoaching(d), note: "Standard advice: GEMINI_API_KEY is not set." };

  // Only the driver id, score and event counts are sent.
  const data = { driver_id: d.driver_id, score: d.score, rating: d.classification, hours_driven: d.hours, biggest_risk: d.topRisk, events: d.counts, high_severity: d.high };
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: PROMPT }] },
        contents: [{ parts: [{ text: JSON.stringify(data) }] }],
        generationConfig: {
          maxOutputTokens: 600,
          thinkingConfig: { thinkingLevel: "MINIMAL" },
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: { summary: { type: "STRING" }, actions: { type: "ARRAY", items: { type: "STRING" } } },
            required: ["summary", "actions"],
          },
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
    const { summary, actions } = JSON.parse(text);
    if (typeof summary !== "string" || !Array.isArray(actions) || !actions.length) throw new Error("unexpected answer");
    return { summary, actions: actions.slice(0, 3).map(String), note: null };
  } catch (error) {
    return { ...ruleCoaching(d), note: `Standard advice: Gemini was not available (${(error as Error).name}).` };
  }
}
