// Server components shared by the pages. Charts are plain CSS bars.
import Link from "next/link";
import SnapshotButton from "./SnapshotButton";
import { daily, PERIODS } from "@/lib/analytics";
import { ATTENTION_SCORE } from "@/lib/scoring";
import { dateOf, nice, qs, today, SEVERITY_COLORS, SEVERITY_ORDER, type Area, type EventRow, type Filters } from "@/lib/data";

const sevColor = (s: string) => SEVERITY_COLORS[s] ?? { bar: "#6F7A8B", text: "#C8CFDA", tint: "rgba(111,122,139,0.16)" };
const fmtDay = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const hms = (ts: string) => ts.slice(11, 19);
export const dayTime = (ts: string) => `${fmtDay(ts.slice(0, 10))} ${hms(ts)}`;
export const int = (n: number) => n.toLocaleString("en-US");
export const times = (n: number) => `${int(n)} ${n === 1 ? "time" : "times"}`;
const snapDetail = (r: EventRow) => `${nice(r.severity)} severity · ${r.driver_id} · ${dayTime(r.timestamp)}${r.duration_s != null ? ` · ${r.duration_s.toFixed(2)} s` : ""}`;

export function Header({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <header className="header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      <div className="actions">{children}</div>
    </header>
  );
}

/** Live while some camera sent an event recently; otherwise Standby, still polling. */
export const LivePill = ({ seconds, live }: { seconds: number; live: boolean }) => (
  <span className={`pill-live${live ? "" : " idle"}`} role="status"><span className="dot" />{live ? "Live" : "Standby"} · polling {seconds} s</span>
);

export function Kpi({ label, value, note, color }: { label: string; value: string; note?: React.ReactNode; color?: string }) {
  return (
    <div className="card kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value num" style={{ color }}>{value}</div>
      {note && <div className="muted small">{note}</div>}
    </div>
  );
}

export function Badge({ severity }: { severity: string }) {
  const c = sevColor(severity);
  return <span className="badge" style={{ background: c.tint, color: c.text }}>{nice(severity)}</span>;
}

export function Export({ area, filters }: { area: Area; filters?: Filters }) {
  const q = (format: string) => `/api/export${qs({ area, format, ...filters })}`;
  return (
    <details className="export">
      <summary className="btn btn-primary">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></svg>
        Export
      </summary>
      <div className="export-menu">
        <a href={q("csv")} download>CSV</a>
        <a href={q("tsv")} download>TSV</a>
        <a href={q("xml")} download>XML</a>
      </div>
    </details>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => <div className="empty">{children}</div>;

/** Events per day: this period as a line, the period before it dotted. */
export function TrendChart({ rows, from, to, before }: { rows: EventRow[]; from?: string; to?: string; before?: { from: string; to: string } | null }) {
  const first = from ?? rows.map(dateOf).sort()[0] ?? today();
  const now = daily(rows, first, to ?? today());
  const was = before ? daily(rows, before.from, before.to) : [];
  const max = Math.max(1, ...now.map((d) => d.count), ...was.map((d) => d.count));
  const x = (i: number) => (i / Math.max(1, now.length - 1)) * 100;
  const points = (days: { count: number }[]) => days.map((d, i) => `${x(i)},${100 - (d.count / max) * 96}`).join(" ");
  const total = (days: { count: number }[]) => days.reduce((a, d) => a + d.count, 0);
  return (
    <div className="card">
      <div className="card-head">
        <h2>Events per day</h2>
        <div className="legend">
          <span><span className="swatch" style={{ background: "var(--accent)" }} />This period · {int(total(now))}</span>
          {before && <span><span className="swatch dotted" />Period before · {int(total(was))}</span>}
        </div>
      </div>
      <div className="trend">
        <span className="muted small">{max}</span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Events per day. ${total(now)} this period, highest day ${Math.max(...now.map((d) => d.count))}.`}>
          {[4, 52, 100].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} className="gridline" />)}
          {was.length > 0 && <polyline points={points(was)} className="line before" />}
          <polygon points={`0,100 ${points(now)} 100,100`} className="area" />
          <polyline points={points(now)} className="line" />
          {now.map((d, i) => (
            <rect key={d.day} x={x(i) - 50 / now.length} width={100 / now.length} y="0" height="100" fill="transparent">
              <title>{`${fmtDay(d.day)}: ${d.count} events`}</title>
            </rect>
          ))}
        </svg>
        <span className="muted small">0</span>
      </div>
      <div className="axis"><span>{fmtDay(first)}</span><span>{fmtDay(now[Math.floor(now.length / 2)]?.day ?? first)}</span><span>{fmtDay(to ?? today())}</span></div>
    </div>
  );
}

/** Events per type split by severity, biggest first, legend above. */
export function TypeChart({ rows }: { rows: EventRow[] }) {
  const types = new Map<string, Record<string, number>>();
  for (const r of rows) {
    const t = types.get(r.event_type) ?? {};
    t[r.severity] = (t[r.severity] ?? 0) + 1;
    types.set(r.event_type, t);
  }
  const total = (t: Record<string, number>) => Object.values(t).reduce((a, b) => a + b, 0);
  const list = [...types].sort((a, b) => total(b[1]) - total(a[1]) || a[0].localeCompare(b[0]));
  const max = Math.max(1, ...list.map(([, t]) => total(t)));
  return (
    <div className="card">
      <div className="card-head">
        <h2>By event type</h2>
        <div className="legend">
          {SEVERITY_ORDER.map((s) => <span key={s}><span className="swatch" style={{ background: SEVERITY_COLORS[s].bar }} />{nice(s)}</span>)}
        </div>
      </div>
      <div className="types">
        {list.map(([type, t]) => {
          const sum = total(t);
          const parts = [...SEVERITY_ORDER, ...Object.keys(t).filter((s) => !SEVERITY_ORDER.includes(s as never))];
          return (
            <div key={type} className="type-row">
              <span style={{ color: "var(--text-2)", fontSize: 13 }}>{nice(type)}</span>
              <div className="stack" style={{ width: `${(sum / max) * 100}%` }}
                title={parts.filter((s) => t[s]).map((s) => `${nice(s)}: ${t[s]}`).join(", ")}>
                {parts.map((s) => t[s] ? <div key={s} style={{ flex: t[s], background: sevColor(s).bar }} /> : null)}
              </div>
              <span className="muted small tabular right">{sum}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Records with severity chips (they filter this table and the export, not the KPIs). */
export function Records({ area, rows, filters, limit, children }: { area: Area; rows: EventRow[]; filters: Filters; limit: number; children?: React.ReactNode }) {
  const shown = filters.sev ? rows.filter((r) => r.severity === filters.sev) : rows;
  const more = { ...filters, rows: String(limit + PAGE) };
  return (
    <div id="records" className="card">
      <div className="card-head">
        <div>
          <h2>Records</h2>
          <span className="muted small">{int(shown.length)} {filters.sev ? `${nice(filters.sev).toLowerCase()} ` : ""}events match your filters · newest first</span>
        </div>
        <div className="actions">
          <div className="chips" role="group" aria-label="Filter by severity">
            {["", "HIGH", "MEDIUM", "LOW"].map((s) => (
              <Link key={s || "all"} href={`${qs({ ...filters, sev: s })}#records`} scroll={false} className="chip" aria-current={filters.sev === s ? "true" : undefined}>
                {s ? nice(s) : "All"}
              </Link>
            ))}
          </div>
          {children}
        </div>
      </div>
      {shown.length === 0 ? <Empty>No events match these filters.</Empty> : (
        <div className="table-wrap">
          <table>
            <thead>
              {area === "events" ? (
                <tr><th scope="col">Snapshot</th><th scope="col">Time</th><th scope="col">Driver</th><th scope="col">Vehicle</th><th scope="col">Event</th><th scope="col" className="right">Duration (s)</th><th scope="col">Severity</th></tr>
              ) : (
                <tr><th scope="col">Time</th><th scope="col">Driver</th><th scope="col">Vehicle</th><th scope="col">Event</th><th scope="col" className="right">Measured</th><th scope="col" className="right">Limit</th><th scope="col">Unit</th><th scope="col">Severity</th></tr>
              )}
            </thead>
            <tbody>
              {shown.slice(0, limit).map((r) => (
                <tr key={r.id}>
                  {area === "events" && (
                    <td>{r.has_snapshot
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <SnapshotButton id={r.id} title={nice(r.event_type)} detail={snapDetail(r)}><img className="thumb" src={`/api/snapshot/${r.id}`} alt="" loading="lazy" /></SnapshotButton>
                      : <span style={{ color: "var(--faint)" }}>—</span>}</td>
                  )}
                  <td className="tabular" style={{ color: "var(--text-2)" }}>{dayTime(r.timestamp)}</td>
                  <td>{r.driver_id}</td>
                  <td>{r.vehicle_id}</td>
                  <td>{nice(r.event_type)}</td>
                  {area === "events" ? (
                    <td className="right tabular">{r.duration_s?.toFixed(2) ?? "—"}</td>
                  ) : (
                    <>
                      <td className="right tabular">{r.measured_value?.toFixed(2) ?? "—"}</td>
                      <td className="right tabular">{r.threshold_value?.toFixed(2) ?? "—"}</td>
                      <td>{r.unit ?? "—"}</td>
                    </>
                  )}
                  <td><Badge severity={r.severity} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length > limit && (
            <Link href={`${qs(more)}#records`} scroll={false} className="more">Show {Math.min(PAGE, shown.length - limit)} more of {int(shown.length - limit)}</Link>
          )}
        </div>
      )}
    </div>
  );
}

export const PAGE = 25;

/** Latest events. A row with a picture opens it; one without goes to that day in History. */
export function Feed({ rows }: { rows: EventRow[] }) {
  return (
    <div className="feed">
      {rows.map((r) => {
        const c = sevColor(r.severity);
        const body = (
          <>
            <div className="feed-icon" style={{ background: c.tint, color: c.text }}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></svg>
            </div>
            <div className="feed-main">
              <span style={{ fontWeight: 600 }}>{nice(r.event_type)}</span>
              <span className="muted small">{r.driver_id}{r.duration_s != null ? ` · ${r.duration_s.toFixed(2)} s` : ""}</span>
            </div>
            <div className="feed-side">
              <Badge severity={r.severity} />
              <span className="muted tabular" style={{ fontSize: 12 }}>{dayTime(r.timestamp)}</span>
            </div>
          </>
        );
        return r.has_snapshot
          ? <SnapshotButton key={r.id} id={r.id} title={nice(r.event_type)} detail={snapDetail(r)} className="feed-row">{body}</SnapshotButton>
          : <Link key={r.id} href={`/history${qs({ driver: r.driver_id, from: dateOf(r), to: dateOf(r) })}#records`} className="feed-row">{body}</Link>;
      })}
    </div>
  );
}

/** Newest event that has a picture, served from Postgres by /api/snapshot/<id>. */
export function Snapshot({ row }: { row?: EventRow }) {
  if (!row) {
    return (
      <div className="snap">
        <div className="snap-empty">
          <svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M23 7l-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" /></svg>
          <span>No camera picture for this driver yet</span>
          <span className="small">The next event with a snapshot shows here.</span>
        </div>
      </div>
    );
  }
  const c = sevColor(row.severity);
  return (
    <div className="snap">
      <SnapshotButton id={row.id} title={nice(row.event_type)} detail={snapDetail(row)} className="snap-fill">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/snapshot/${row.id}`} alt={`Latest snapshot: ${nice(row.event_type)} at ${hms(row.timestamp)}`} />
      </SnapshotButton>
      <div className="tags">
        <span className="tag">{nice(row.event_type)}</span>
        <span className="tag" style={{ background: c.bar, color: "var(--ground)", fontWeight: 600 }}>{nice(row.severity)}</span>
      </div>
      <span className="time tabular">{dayTime(row.timestamp)}</span>
    </div>
  );
}

export function PeriodTabs({ days, href }: { days: string; href: (days: string) => string }) {
  return (
    <div className="tabs" role="group" aria-label="Period">
      {PERIODS.map((p) => <Link key={p.days} href={href(p.days)} scroll={false} aria-current={p.days === days ? "true" : undefined}>{p.label}</Link>)}
    </div>
  );
}

export function Delta({ value }: { value: { label: string; good: boolean } | null }) {
  return value && <span className={`delta ${value.good ? "up" : "down"}`} title="Compared with the period before">{value.label}</span>;
}

/** Big headline number. */
export function Stat({ label, value, delta, note, alert, bench, help }: {
  label: string; value: string; delta?: { label: string; good: boolean } | null; note?: string; alert?: boolean;
  bench?: { value: number; average: number; max: number };
  help?: string;
}) {
  return (
    <div className="card stat">
      <div className="kpi-label">{label}</div>
      <div className="metric">
        <span className={`stat-value num${alert ? " bad" : ""}`}>{value}</span>
        <Delta value={delta ?? null} />
      </div>
      {bench && (
        <div className="bench" role="img" aria-label={`${bench.value}, fleet average ${bench.average.toFixed(1)}`}>
          <div style={{ width: `${(bench.value / bench.max) * 100}%`, background: bench.value > bench.average ? "#F59593" : "var(--good)" }} />
          <span style={{ left: `${(bench.average / bench.max) * 100}%` }} />
        </div>
      )}
      {note && <div className="muted">{note}</div>}
      {help && <div className="help">{help}</div>}
    </div>
  );
}

export const scoreClass = (score: number) => (score >= ATTENTION_SCORE ? "" : " bad");
