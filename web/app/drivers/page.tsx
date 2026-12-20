import { Suspense } from "react";
import Link from "next/link";
import { DailyChart, Empty, Header, int, TypeChart } from "@/components/ui";
import { change, driverStats, METRIC_TYPES, needsMost, type DriverStats } from "@/lib/analytics";
import { loadEvents, nice, qs, readFilters, today, type Params } from "@/lib/data";
import { summarize } from "@/lib/summary";

const PERIODS = [{ days: "7", label: "Last 7 days" }, { days: "30", label: "Last 30 days" }, { days: "all", label: "All time" }];

const daysAgo = (n: number) => new Date(Date.parse(`${today()}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

export default async function Drivers({ searchParams }: { searchParams: Promise<Params> }) {
  const [params, camera, driving] = await Promise.all([searchParams, loadEvents("events"), loadEvents("driving")]);
  const rows = [...camera, ...driving];
  const drivers = readFilters({}, rows).drivers;
  const driver = drivers.find((d) => d === params.driver) ?? "";
  const days = PERIODS.find((p) => p.days === params.days)?.days ?? "30";
  const n = Number(days); // NaN for "all"

  const from = n ? daysAgo(n - 1) : undefined;
  const stats = driverStats(camera, driving, drivers, from, n ? today() : undefined);
  const before = n ? driverStats(camera, driving, drivers, daysAgo(2 * n - 1), daysAgo(n)) : null;
  const period = PERIODS.find((p) => p.days === days)!.label.toLowerCase();
  const href = (d: string, p = days) => `/drivers${qs({ driver: d, days: p })}`;

  const chips = (label: string, items: { key: string; text: string; to: string; on: boolean }[]) => (
    <div className="chips" role="group" aria-label={label}>
      {items.map((i) => <Link key={i.key} href={i.to} scroll={false} className="chip" aria-current={i.on ? "true" : undefined}>{i.text}</Link>)}
    </div>
  );

  return (
    <div className="page">
      <Header title={driver || "Drivers"} subtitle={driver ? `Driver analytics · ${period}` : `Who needs you most · ${period}`}>
        {chips("Period", PERIODS.map((p) => ({ key: p.days, text: p.label, to: href(driver, p.days), on: p.days === days })))}
      </Header>
      {chips("Driver", ["", ...drivers].map((d) => ({ key: d || "all", text: d || "All drivers", to: href(d), on: d === driver })))}

      {drivers.length === 0 ? <Empty>No events yet.</Empty>
        : driver ? <One driver={driver} stats={stats} before={before} period={period} events={rows.filter((r) => r.driver_id === driver && (!from || r.timestamp.slice(0, 10) >= from))} />
        : <All stats={needsMost(stats)} href={href} />}
    </div>
  );
}

function All({ stats, href }: { stats: DriverStats[]; href: (d: string) => string }) {
  const top = stats.filter((s) => s.risk > 0).slice(0, 3);
  const rest = stats.filter((s) => !top.includes(s));
  const problem = (s: DriverStats) => (s.topType ? `Mostly ${nice(s.topType).toLowerCase()} (${s.counts[s.topType]})` : "No events");
  return (
    <>
      {top.length === 0 ? <Empty>No safety events in this period. Try a longer one.</Empty> : (
        <section className="grid-2" aria-label="Drivers who need attention">
          {top.map((s, i) => (
            <Link key={s.driver_id} href={href(s.driver_id)} className="card attention">
              <span className="kpi-label">#{i + 1} needs attention</span>
              <h2>{s.driver_id}</h2>
              <div className="kpi-value num">{s.score}<span className="muted small"> / 100 driving score</span></div>
              <span>{problem(s)}</span>
              <span className="muted small">{int(s.total)} events · {int(s.high)} high severity</span>
            </Link>
          ))}
        </section>
      )}
      {rest.length > 0 && (
        <div className="card" style={{ gap: 0 }}>
          <h2 style={{ paddingBottom: 8 }}>Everyone else</h2>
          {rest.map((s) => (
            <Link key={s.driver_id} href={href(s.driver_id)} className="driver-row">
              <span>{s.driver_id}</span>
              <span className="muted small">{problem(s)}</span>
              <span className="tabular">{s.score}</span>
            </Link>
          ))}
        </div>
      )}
      <p className="muted small">Ranked by severity points from camera and driving events (High 10, Medium 5, Low 2). Synthetic demo rules.</p>
    </>
  );
}

function One({ driver, stats, before, period, events }: {
  driver: string; stats: DriverStats[]; before: DriverStats[] | null; period: string; events: Parameters<typeof TypeChart>[0]["rows"];
}) {
  const me = stats.find((s) => s.driver_id === driver)!;
  const was = before?.find((s) => s.driver_id === driver);
  const card = (key: string, label: string, value: (s: DriverStats) => number, isScore = false) => {
    const all = stats.map(value);
    const avg = all.reduce((a, b) => a + b, 0) / all.length;
    const max = isScore ? 100 : Math.max(1, ...all);
    const v = value(me);
    const good = isScore ? v >= avg : v <= avg;
    const delta = was ? change(v, value(was), isScore) : null;
    return (
      <div key={key} className="card kpi">
        <div className="kpi-label">{label}</div>
        <div className="metric">
          <span className="kpi-value num">{int(v)}</span>
          {delta && <span className={`delta ${delta.good ? "up" : "down"}`} title="Compared with the period before">{delta.label}</span>}
        </div>
        <div className="bench" role="img" aria-label={`${int(v)}, fleet average ${avg.toFixed(1)}`}>
          <div style={{ width: `${(v / max) * 100}%`, background: good ? "var(--good)" : "#F59593" }} />
          <span style={{ left: `${(avg / max) * 100}%` }} />
        </div>
        <div className="muted small">Fleet average {avg.toFixed(1)} · {good ? "better or equal" : "worse"}</div>
      </div>
    );
  };

  return (
    <>
      <div className="card">
        <h2>Suggestions</h2>
        <Suspense key={`${driver}-${period}`} fallback={<p className="muted">Writing…</p>}>
          <Suggestion stats={me} />
        </Suspense>
      </div>
      <section className="grid-bench" aria-label={`Figures for ${driver}, ${period}`}>
        {card("score", "Driving score", (s) => s.score, true)}
        {METRIC_TYPES.map((t) => card(t, nice(t), (s) => s.counts[t] ?? 0))}
      </section>
      {events.length > 0 && (
        <section className="grid-2">
          <DailyChart rows={events} title="Events per day" />
          <TypeChart rows={events} />
        </section>
      )}
    </>
  );
}

async function Suggestion({ stats }: { stats: DriverStats }) {
  const { text, note } = await summarize(stats);
  return (
    <>
      <p style={{ margin: 0, lineHeight: 1.6 }}>{text}</p>
      {note && <span className="muted small">{note}</span>}
    </>
  );
}
