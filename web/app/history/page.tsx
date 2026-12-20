import Link from "next/link";
import Filters from "@/components/Filters";
import { Empty, Export, Header, PAGE, Records } from "@/components/ui";
import { periodRange } from "@/lib/analytics";
import { applyFilters, loadEvents, qs, readFilters, today, type Params } from "@/lib/data";
import { DEMO_DRIVER } from "@/lib/scoring";

export const dynamic = "force-dynamic";

export default async function History({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const source = params.source === "driving" ? "driving" : "events";
  const rows = await loadEvents(source);
  // Same default period as the other pages.
  const { filters, drivers, types, minDate, maxDate } = readFilters({ ...params, from: params.from ?? periodRange("30", today()).from }, rows);
  const value = { ...filters, source: source === "driving" ? "driving" : "" };
  const limit = Math.max(PAGE, Number(params.rows) || PAGE);

  return (
    <div className="page">
      <Header title="History" subtitle="Every saved event. Filter, then export.">
        <div className="tabs" role="group" aria-label="Source">
          <Link href={`/history${qs({ driver: filters.driver })}`} aria-current={source === "events" ? "true" : undefined}>Camera</Link>
          <Link href={`/history${qs({ driver: filters.driver, source: "driving" })}`} aria-current={source === "driving" ? "true" : undefined}>Driving</Link>
        </div>
      </Header>
      <Filters key={Object.values(value).join("|")} drivers={[...new Set([...drivers, DEMO_DRIVER])].sort()} clearHref={`/history${qs({ source: value.source })}`} types={types} minDate={minDate} maxDate={maxDate} value={value} />
      {rows.length === 0 ? <Empty>No events yet.</Empty> : (
        <Records area={source} rows={applyFilters(rows, filters)} filters={value} limit={limit}><Export area={source} filters={value} /></Records>
      )}
    </div>
  );
}
