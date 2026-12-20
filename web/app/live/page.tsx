import AutoRefresh from "@/components/AutoRefresh";
import { Empty, Feed, hms, int, Kpi, LivePill, Snapshot } from "@/components/ui";
import { loadEvents, nice, qs, readFilters, today, type Params } from "@/lib/data";
import { DEMO_DRIVER } from "@/lib/scoring";
import { telegramStatus } from "@/lib/telegram";
import Link from "next/link";

export const dynamic = "force-dynamic";
const REFRESH_S = 5;
// shortcut: "active" means a camera event in the last 5 minutes, so a safe, quiet driver shows as offline; have the detector send a heartbeat to fix.
const ACTIVE_MS = 5 * 60_000;

export default async function Live({ searchParams }: { searchParams: Promise<Params> }) {
  const [params, all, driving, telegram] = await Promise.all([searchParams, loadEvents("events"), loadEvents("driving"), telegramStatus()]);
  const rows = [...all, ...driving];
  const drivers = [...new Set([...readFilters({}, rows).drivers, DEMO_DRIVER])].sort();
  // Rows are newest first, so the first match is the driver's latest.
  const active = (d: string) => Date.now() - Date.parse(all.find((r) => r.driver_id === d)?.timestamp ?? "") < ACTIVE_MS;
  const driver = drivers.find((d) => d === params.driver) ?? all[0]?.driver_id ?? drivers[0];
  const events = all.filter((r) => r.driver_id === driver);
  const latest = events[0];
  const vehicle = rows.find((r) => r.driver_id === driver)?.vehicle_id;
  const todays = events.filter((r) => r.timestamp.startsWith(today()));
  const alert = todays.find((r) => r.severity === "HIGH");

  return (
    <div className="page">
      <AutoRefresh seconds={REFRESH_S} />
      <header className="header" style={{ alignItems: "center" }}>
        <div>
          {driver && <span className="muted" style={{ fontSize: 12 }}>{driver}{vehicle ? ` · ${vehicle}` : ""}</span>}
          <h1>Live monitor</h1>
        </div>
        <div className="actions">
          {telegram != null && (
            <span className={`pill-live${telegram ? " ok" : " idle"}`}><span className="dot" />Telegram alerts · {telegram ? "Connected" : "Not reachable"}</span>
          )}
          <LivePill seconds={REFRESH_S} live={drivers.some(active)} />
        </div>
      </header>

      <div className="live-grid">
        <section className="live-col" aria-label="Camera">
          <nav className="chips" aria-label="Choose driver">
            {drivers.map((d) => (
              <Link key={d} href={`/live${qs({ driver: d })}`} scroll={false} className="chip" aria-current={d === driver ? "true" : undefined}>
                <span className={`status${active(d) ? " on" : ""}`} role="img" aria-label={active(d) ? "Active" : "Offline"} />
                {d}
              </Link>
            ))}
          </nav>
          <p className="muted small" style={{ margin: 0 }}>Green means the camera sent an event in the last 5 minutes.</p>
          <Snapshot row={events.find((r) => r.has_snapshot)} />
        </section>

        <section className="live-col" aria-label="Today">
          {alert && (
            <div className="alert" role="alert">
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#F59593" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontWeight: 600, color: "#F8B4B2" }}>
                  {nice(alert.event_type)}{alert.duration_s != null ? ` for ${alert.duration_s.toFixed(2)} s` : ""}
                </span>
                <span style={{ fontSize: 12, color: "var(--text-2)" }}>High severity today · {alert.driver_id} · {hms(alert.timestamp)}</span>
              </div>
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
            <Kpi label="Today" value={int(todays.length)} />
            <Kpi label="High today" value={int(todays.filter((r) => r.severity === "HIGH").length)} color="#F59593" />
          </div>
          <div className="card" style={{ gap: 8 }}>
            <div className="card-head">
              <h2>Latest events</h2>
              {latest && <Link href={`/history${qs({ driver })}`} className="small">See all</Link>}
            </div>
            {latest ? <Feed rows={events.slice(0, 10)} /> : <Empty>No camera events from {driver} yet. They appear here within {REFRESH_S} s of the camera sending one.</Empty>}
          </div>
        </section>
      </div>
    </div>
  );
}
