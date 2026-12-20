// Shown while a page's data loads: dark cards in the rough shape of a page, not a bare "Loading…".
export default function Loading() {
  return (
    <div className="page" role="status" aria-label="Loading">
      <div className="skel" style={{ height: 44, width: 260 }} />
      <div className="grid-3">{[0, 1, 2].map((i) => <div key={i} className="skel" style={{ height: 140 }} />)}</div>
      <div className="grid-2">{[0, 1].map((i) => <div key={i} className="skel" style={{ height: 260 }} />)}</div>
      <div className="skel" style={{ height: 220 }} />
    </div>
  );
}
