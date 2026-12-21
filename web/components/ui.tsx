// Server components shared by the pages. Charts are plain CSS bars.
import Link from "next/link";
import SnapshotButton from "./SnapshotButton";
import Form from "next/form";
import { PERIODS, type Day, type DayFacts } from "@/lib/analytics";
import { ATTENTION_SCORE } from "@/lib/scoring";
import { SEVERITY_LIMITS } from "@/lib/labels";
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
/** Events per day stacked by severity, as bars or bands. Click a day (or pick a date) to read its summary below. */
export function TrendChart({ now, was, days, view, selected, path = "/", keep = {}, children }: {
  now: Day[]; was: Day[]; days: string; view: string; selected?: string; path?: string; keep?: Record<string, string | undefined>; children?: React.ReactNode;
}) {
  const bars = view !== "lines";
  const n = now.length;
  const max = Math.max(1, ...now.map((d) => d.count), ...was.map((d) => d.count));
  const x = (i: number) => (bars ? ((i + 0.5) / n) * 100 : (i / Math.max(1, n - 1)) * 100);
  const y = (v: number) => 100 - (v / max) * 96;
  // The day's clickable column, kept inside the chart at both ends.
  const col = (i: number) => {
    const l = Math.max(0, x(i) - 50 / n);
    return { x: l, width: Math.min(100, x(i) + 50 / n) - l };
  };
  const line = (vals: number[]) => vals.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const upTo = (d: Day, k: number) => SEVERITY_ORDER.slice(0, k + 1).reduce((a, s) => a + d[s], 0);
  const total = (list: Day[]) => list.reduce((a, d) => a + d.count, 0);
  const href = (p: Record<string, string | undefined>) => `${path}${qs({ ...keep, days, view: bars ? undefined : "lines", day: selected, ...p })}`;
  const first = now[0]?.day ?? today();
  const last = now.at(-1)?.day ?? today();
  return (
    <div className="card" id="trend">
      <div className="card-head">
        <h2>Events per day</h2>
        <div className="tabs small-tabs" role="group" aria-label="Chart style">
          <Link href={href({ view: undefined })} scroll={false} aria-current={bars ? "true" : undefined}>Bars</Link>
          <Link href={href({ view: "lines" })} scroll={false} aria-current={bars ? undefined : "true"}>Lines</Link>
        </div>
      </div>
      <div className="legend">
        {SEVERITY_ORDER.map((s) => <span key={s}><span className="swatch" style={{ background: SEVERITY_COLORS[s].bar }} />{nice(s)}</span>)}
        <span className="muted">This period · {int(total(now))}</span>
        {was.length > 0 && <span><span className="swatch dotted" />Period before · {int(total(was))}</span>}
      </div>
      <div className="trend">
        <span className="muted small">{max}</span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Events per day by severity. ${total(now)} this period, highest day ${Math.max(0, ...now.map((d) => d.count))}.`}>
          {[4, 52, 100].map((v) => <line key={v} x1="0" x2="100" y1={v} y2={v} className="gridline" />)}
          {now.map((d, i) => d.day === selected && <rect key="sel" {...col(i)} y="0" height="100" className="day-selected" />)}
          {bars
            ? now.map((d, i) => SEVERITY_ORDER.map((s, k) => d[s] > 0 && (
              <rect key={`${d.day}${s}`} x={x(i) - 35 / n} width={70 / n} y={y(upTo(d, k))} height={y(upTo(d, k) - d[s]) - y(upTo(d, k))} fill={SEVERITY_COLORS[s].bar} />
            )))
            : SEVERITY_ORDER.map((s, k) => (
              <polygon key={s} fill={SEVERITY_COLORS[s].bar} opacity="0.85"
                points={`${line(now.map((d) => upTo(d, k)))} ${now.map((d, i) => `${x(i)},${y(upTo(d, k) - d[s])}`).reverse().join(" ")}`} />
            ))}
          {was.length > 0 && <polyline points={line(was.slice(0, n).map((d) => d.count))} className="line before" />}
          {now.map((d, i) => (
            <Link key={d.day} href={href({ day: d.day })} scroll={false} prefetch={false} aria-label={`${fmtDay(d.day)}: ${d.count} events, ${d.HIGH} high`}>
              <rect {...col(i)} y="0" height="100" fill="transparent" className="day-hit">
                <title>{`${fmtDay(d.day)}: ${d.count} events (${d.LOW} low, ${d.MEDIUM} medium, ${d.HIGH} high)`}</title>
              </rect>
            </Link>
          ))}
        </svg>
        <span className="muted small">0</span>
      </div>
      <div className="axis"><span>{fmtDay(first)}</span><span>{fmtDay(now[Math.floor(n / 2)]?.day ?? first)}</span><span>{fmtDay(last)}</span></div>
      <Form action={path} scroll={false} className="day-pick">
        {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
        <input type="hidden" name="days" value={days} />
        {!bars && <input type="hidden" name="view" value="lines" />}
        <label className="muted small" htmlFor="day">Day</label>
        <input id="day" type="date" name="day" defaultValue={selected} min={first} max={last} required key={selected} />
        <button type="submit">Show</button>
      </Form>
      {children}
    </div>
  );
}

/** What happened on the chosen day, under the chart. */
export function DaySummary({ facts, told }: { facts: DayFacts; told: { summary: string; note: string | null } }) {
  return (
    <div className="day-summary" aria-live="polite">
      <h3>{fmtDay(facts.day)} · {int(facts.total)} {facts.total === 1 ? "event" : "events"} · {int(facts.severity.HIGH ?? 0)} high</h3>
      <p>{told.summary}</p>
      {told.note && <span className="muted small">{told.note}</span>}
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
      <p className="muted small" style={{ margin: 0 }}>Severity is how long or how hard. High is dangerous, e.g. eyes closed 2 s+ or phone 3 s+. Hover a bar for its limits.</p>
      <div className="types">
        {list.map(([type, t]) => {
          const sum = total(t);
          const parts = [...SEVERITY_ORDER, ...Object.keys(t).filter((s) => !SEVERITY_ORDER.includes(s as never))];
          return (
            <div key={type} className="type-row" data-tip={`${parts.filter((s) => t[s]).map((s) => `${nice(s)}: ${t[s]}`).join(", ")}${SEVERITY_LIMITS[type] ? `\n${SEVERITY_LIMITS[type]}` : ""}`}>
              <span style={{ color: "var(--text-2)", fontSize: 13 }}>{nice(type)}</span>
              <div className="stack has-tip" style={{ width: `${(sum / max) * 100}%` }} tabIndex={0}
                aria-label={`${nice(type)}: ${parts.filter((s) => t[s]).map((s) => `${nice(s)} ${t[s]}`).join(", ")}. ${SEVERITY_LIMITS[type] ?? ""}`}>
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
