import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page">
      <div className="card" style={{ alignItems: "flex-start", maxWidth: 520, margin: "10vh auto 0", padding: 32 }}>
        <span className="kpi-label">404</span>
        <h1>This page doesn’t exist</h1>
        <p className="muted" style={{ margin: 0 }}>The link may be old, or the address has a typo.</p>
        <Link href="/" className="btn btn-primary">Back to Overview</Link>
      </div>
    </div>
  );
}
