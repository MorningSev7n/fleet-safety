// Server-only. Is the bot that sends owner alerts (src/notify.py) reachable with this token?
// null = not set up here (no TELEGRAM_BOT_TOKEN), so the page shows nothing rather than a fake status.
export async function telegramStatus(): Promise<boolean | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(3000) });
    return res.ok && (await res.json()).ok === true;
  } catch {
    return false;
  }
}
