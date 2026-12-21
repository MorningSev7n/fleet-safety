import Link from "next/link";
import AutoRefresh from "@/components/AutoRefresh";
import { DaySummary, Empty, Feed, Header, int, PeriodTabs, scoreClass, Stat, times, TrendChart, TypeChart } from "@/components/ui";
import { change, driverStats, needsMost, periodRange, trend, type DriverStats } from "@/lib/analytics";
import { loadEvents, nice, qs, readFilters, round0, today, type Params } from "@/lib/data";
import { summarizeDay } from "@/lib/summary";
import { ATTENTION_SCORE, DEMO_DRIVER } from "@/lib/scoring";

export const dynamic = "force-dynamic";

const figures = (s: DriverStats[]) => ({
  low: s.filter((d) => d.score < ATTENTION_SCORE).length,
  high: s.reduce((a, d) => a + d.high, 0),
  score: s.length ? round0(s.reduce((a, d) => a + d.score, 0) / s.length) : 100,
});

export default async function Overview({ searchParams }: { searchParams: Promise<Params> }) {
  const [params, camera, driving] = await Promise.all([searchParams, loadEvents("events"), loadEvents("driving")]);
  const drivers = [...new Set([...readFilters({}, [...camera, ...driving]).drivers, DEMO_DRIVER])].sort();
  const range = periodRange(params.days, today());
  const stats = driverStats(camera, driving, drivers, range.from, range.to);
  const now = figures(stats);
  const was = range.before && figures(driverStats(camera, driving, drivers, range.before.from, range.before.to));
  const top = needsMost(stats).filter((s) => s.risk > 0).slice(0, 3);
  const all = [...camera, ...driving];
  const chart = trend(all, range, today(), params.view, params.day);
  const told = chart.facts && (await summarizeDay(chart.facts));
  const alerts = camera.filter((r) => !range.from || r.timestamp.slice(0, 10) >= range.from).slice(0, 5);

  return (
    <div className="page">
      <AutoRefresh seconds={10} />
      <Header title="Overview" subtitle={`Your fleet, ${range.label}`}>
        <PeriodTabs days={range.days} href={(d) => `/${qs({ days: d })}`} />
      </Header>

      <section className="grid-3" aria-label="Fleet figures">
        <Stat label="Average safety score" value={`${now.score}`} alert={now.score < ATTENTION_SCORE} delta={was ? change(now.score, was.score, true) : null} note="Out of 100" />
        <Stat label="Drivers below target" value={`${now.low} of ${drivers.length}`} alert={now.low > 0} delta={was ? change(now.low, was.low) : null} note={`Safety score under ${ATTENTION_SCORE}`} />
        <Stat label="High-severity events" value={int(now.high)} delta={was ? change(now.high, was.high) : null} note="Camera and driving" />
      </section>

      <section className="grid-2">
        <TrendChart now={chart.now} was={chart.was} days={range.days} view={chart.view} selected={chart.selected}>
          {chart.facts && told && <DaySummary facts={chart.facts} told={told} />}
        </TrendChart>
        <TypeChart rows={all.filter((r) => !range.from || r.timestamp.slice(0, 10) >= range.from)} />
      </section>

      <div className="card flush">
        <div className="card-head pad">
          <h2>Who needs you most</h2>
          <Link href={`/drivers${qs({ days: range.days })}`}>All drivers →</Link>
        </div>
        {top.length === 0 ? <p className="muted pad">No safety events in this period.</p> : top.map((s, i) => (
          <Link key={s.driver_id} href={`/drivers${qs({ driver: s.driver_id, days: range.days })}`} className="rank-row">
            <span className="rank num">{i + 1}</span>
            <span className="rank-name">
              <strong>{s.driver_id}</strong>
              <span className="muted">Biggest risk: {nice(s.topRisk).toLowerCase()} · {times(s.counts[s.topRisk])}</span>
            </span>
            <span className="rank-figure"><strong className="num">{int(s.high)}</strong><span className="muted small">high severity</span></span>
            <span className="rank-figure"><strong className={`num${scoreClass(s.score)}`}>{s.score}</strong><span className="muted small">score</span></span>
          </Link>
        ))}
      </div>

      <div className="card" style={{ gap: 8 }}>
        <div className="card-head">
          <h2>Latest camera alerts</h2>
          <Link href={`/history${range.from ? qs({ from: range.from }) : ""}`}>All camera events →</Link>
        </div>
        {alerts.length === 0 ? <Empty>No camera alerts {range.label === "all time" ? "yet" : `in the ${range.label}`}.</Empty> : <Feed rows={alerts} />}
      </div>
    </div>
  );
}
