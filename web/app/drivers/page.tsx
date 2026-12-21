import { Suspense } from "react";
import Link from "next/link";
import { DaySummary, Delta, Empty, Header, int, PeriodTabs, scoreClass, Stat, times, TrendChart, TypeChart } from "@/components/ui";
import { change, driverStats, METRIC_TYPES, needsMost, periodRange, trend, type DriverStats } from "@/lib/analytics";
import { COACHING } from "@/lib/coaching";
import { loadEvents, nice, qs, readFilters, today, type EventRow, type Params } from "@/lib/data";
import { DEMO_DRIVER } from "@/lib/scoring";
import { summarize, summarizeDay } from "@/lib/summary";

const RULES =
  "Score = 100 minus points per 8 hours of driving. High 10, Medium 5, Low 2; eyes closed and fatigue count 1.5 times, and one high-severity eyes-closed or fatigue event keeps the score under 75; yawns and Low phone cost nothing. Hours driven are estimated per driver.";

export default async function Drivers({ searchParams }: { searchParams: Promise<Params> }) {
  const [params, camera, driving] = await Promise.all([searchParams, loadEvents("events"), loadEvents("driving")]);
  const rows = [...camera, ...driving];
  const drivers = [...new Set([...readFilters({}, rows).drivers, DEMO_DRIVER])].sort();
  const range = periodRange(params.days, today());
  const stats = needsMost(driverStats(camera, driving, drivers, range.from, range.to));
  const before = range.before && driverStats(camera, driving, drivers, range.before.from, range.before.to);
  const me = stats.find((s) => s.driver_id === params.driver);
  const href = (driver?: string, days = range.days) => `/drivers${qs({ driver, days })}`;
  const own = rows.filter((r) => r.driver_id === me?.driver_id);
  const chart = trend(own, range, today(), params.view, params.day);
  const told = me && chart.facts && (await summarizeDay(chart.facts));
  const events = own.filter((r) => !range.from || r.timestamp.slice(0, 10) >= range.from);

  return (
    <div className="page">
      <Header title="Drivers" subtitle={`Driver analytics, ${range.label}`}>
        <PeriodTabs days={range.days} href={(d) => href(me?.driver_id, d)} />
      </Header>

      {stats.length === 0 ? <Empty>No events yet.</Empty> : (
        <div className="split">
          <nav className="card flush driver-list" aria-label="Drivers">
            <Link href={href()} scroll={false} aria-current={!me ? "true" : undefined}><span>All drivers</span></Link>
            {stats.map((s) => (
              <Link key={s.driver_id} href={href(s.driver_id)} scroll={false} aria-current={me === s ? "true" : undefined}>
                <span>{s.driver_id}</span>
                <span className={`num${scoreClass(s.score)}`}>{s.score}</span>
              </Link>
            ))}
          </nav>
          <div className="detail">
            {me ? <One me={me} stats={stats} was={before?.find((s) => s.driver_id === me.driver_id)} range={range.label} events={events}
              trend={<TrendChart now={chart.now} was={chart.was} days={range.days} view={chart.view} selected={chart.selected} path="/drivers" keep={{ driver: me.driver_id }}>
                {chart.facts && told && <DaySummary facts={chart.facts} told={told} />}
              </TrendChart>} since={range.from ?? "2000-01-01"} />
              : <All stats={stats} href={href} />}
          </div>
        </div>
      )}
    </div>
  );
}

function All({ stats, href }: { stats: DriverStats[]; href: (driver: string) => string }) {
  const top = stats.filter((s) => s.risk > 0).slice(0, 3);
  return top.length === 0 ? <Empty>No safety events in this period. Try a longer one.</Empty> : (
    <>
      <h2>Talk to these drivers first</h2>
      {top.map((s, i) => (
        <Link key={s.driver_id} href={href(s.driver_id)} scroll={false} className="card focus">
          <span className="rank num">{i + 1}</span>
          <span className="rank-name">
            <strong className="big">{s.driver_id}</strong>
            <span>Biggest risk: {nice(s.topRisk).toLowerCase()} · {times(s.counts[s.topRisk])}</span>
            <span className="muted">{int(s.total)} events, {int(s.high)} high severity, {int(s.hours)} h driven</span>
          </span>
          <span className="rank-figure"><strong className={`stat-value num${scoreClass(s.score)}`}>{s.score}</strong><span className="muted small">safety score</span></span>
        </Link>
      ))}
      <p className="muted small">Lowest score first. {RULES}</p>
    </>
  );
}

function One({ me, stats, was, range, events, trend, since }: {
  me: DriverStats; stats: DriverStats[]; was?: DriverStats; range: string; events: EventRow[]; trend: React.ReactNode; since: string;
}) {
  const average = (value: (s: DriverStats) => number) => stats.reduce((a, s) => a + value(s), 0) / stats.length;
  // Every behaviour, worst first, so each driver's page reads the same way.
  const behaviours = [...METRIC_TYPES].sort((a, b) => (me.counts[b] ?? 0) - (me.counts[a] ?? 0));
  const card = (type: string) => {
    const count = me.counts[type] ?? 0;
    const avg = average((s) => s.counts[type] ?? 0);
    return <Stat key={type} label={nice(type)} value={int(count)} delta={was ? change(count, was.counts[type] ?? 0) : null}
      bench={{ value: count, average: avg, max: Math.max(1, ...stats.map((s) => s.counts[type] ?? 0)) }}
      note={`Fleet average ${avg.toFixed(1)}`} help={COACHING[type].help} />;
  };

  return (
    <>
      <div className="card hero">
        <div>
          <h2 className="big">{me.driver_id}</h2>
          <span className="muted">{me.classification} · {int(me.total)} events, {int(me.high)} high severity · {int(me.hours)} h driven</span>
        </div>
        <div className="hero-score">
          <div className="metric">
            <span className={`stat-value num${scoreClass(me.score)}`}>{me.score}</span>
            <Delta value={was ? change(me.score, was.score, true) : null} />
          </div>
          <span className="muted small">safety score · fleet average {average((s) => s.score).toFixed(0)}</span>
        </div>
      </div>

      <p className="muted small" style={{ margin: 0 }}>{RULES}</p>

      <div className="card coach">
        <h2>Summary and coaching plan</h2>
        <Suspense key={`${me.driver_id}-${range}`} fallback={<p className="muted">Writing…</p>}>
          <Suggestion stats={me} />
        </Suspense>
      </div>

      <h2>Behaviours</h2>
      <section className="grid-3">{behaviours.map(card)}</section>
      {events.length > 0 && (
        <>
          {trend}
          <TypeChart rows={events} />
          <Link href={`/history${qs({ driver: me.driver_id, from: since })}`}>See every event for {me.driver_id} →</Link>
        </>
      )}
    </>
  );
}

async function Suggestion({ stats }: { stats: DriverStats }) {
  const { summary, actions, note } = await summarize(stats);
  return (
    <>
      <p>{summary}</p>
      <ol>{actions.map((a) => <li key={a}>{a}</li>)}</ol>
      {note && <span className="muted small">{note}</span>}
    </>
  );
}
