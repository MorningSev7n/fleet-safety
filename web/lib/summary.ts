// Server-only. Gemini suggestion for one driver, with a rule-based fallback. Mirrors src/summary.py.
import { nice } from "./labels";
import type { DriverStats } from "./analytics";

const MODEL = "gemini-3.5-flash-lite";
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const PROMPT =
  "You help a fleet owner coach drivers. In at most 4 short sentences of plain English, " +
  "no headings or lists, written to the owner about the driver (never say 'you'), summarise " +
  "this driver's safety record and give one coaching tip. " +
  "The score (0-100) comes from driving events only. Use only the data given.";

function ruleSummary(d: DriverStats) {
  const text = `${d.driver_id} has a driving score of ${d.score}/100 (${d.classification}).`;
  if (!d.total) return `${text} No safety events are recorded.`;
  return `${text} ${d.total} events are recorded, ${d.high} of them high severity. The most frequent is ${nice(d.topType).toLowerCase()} (${d.counts[d.topType]}), so start coaching there.`;
}

export async function summarize(d: DriverStats): Promise<{ text: string; note: string | null }> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { text: ruleSummary(d), note: "Basic summary: GEMINI_API_KEY is not set." };

  // Only the driver id, score and event counts are sent.
  const data = { driver_id: d.driver_id, score: d.score, rating: d.classification, events: d.counts, high_severity: d.high };
  try {
    const res = await fetch(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: PROMPT }] },
        contents: [{ parts: [{ text: JSON.stringify(data) }] }],
        generationConfig: { maxOutputTokens: 500, thinkingConfig: { thinkingLevel: "MINIMAL" } },
      }),
      signal: AbortSignal.timeout(15_000),
      // Same figures within an hour reuse the answer, so visitors can't burn through the free quota.
      next: { revalidate: 3600 },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const candidate = (await res.json()).candidates[0];
    const text = candidate.content.parts.map((p: { text?: string }) => p.text ?? "").join("").trim();
    if (!text || candidate.finishReason !== "STOP") throw new Error("incomplete answer");
    return { text, note: null };
  } catch (error) {
    return { text: ruleSummary(d), note: `Basic summary: Gemini was not available (${(error as Error).name}).` };
  }
}
