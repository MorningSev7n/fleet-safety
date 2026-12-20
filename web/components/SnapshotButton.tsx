"use client";
import { useRef } from "react";

// A thumbnail (or any child) that opens the event's picture in a modal <dialog>: Esc and backdrop click close it.
export default function SnapshotButton({ id, title, detail, children, className }: {
  id: number; title: string; detail: string; children: React.ReactNode; className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={`snap-button ${className ?? ""}`} onClick={() => ref.current?.showModal()} aria-label={`Open snapshot: ${title}`}>
        {children}
      </button>
      <dialog ref={ref} className="lightbox" onClick={(e) => e.target === e.currentTarget && ref.current?.close()}>
        <div className="lightbox-body">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/snapshot/${id}`} alt={`Snapshot: ${title}`} />
          <div className="lightbox-meta">
            <div><strong>{title}</strong><span className="muted small">{detail}</span></div>
            <button type="button" className="btn" onClick={() => ref.current?.close()} autoFocus>Close</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
