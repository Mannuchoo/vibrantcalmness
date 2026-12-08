"use client";

import { Clock, RefreshCw, CheckCircle2 } from "lucide-react";

const LOCK_TTL_MIN = 10;

/**
 * LockTimer — visualises the 10-minute inventory-hold window.
 *
 *   status  → idle       : no active hold
 *             locking     : reserving inventory right now
 *             locked      : counting down the 10-minute window
 *             expired     : window lapsed, inventory released
 *             conflict    : one or more items could not be held
 *             done        : checkout succeeded
 */
export default function LockTimer({ status, remainingSeconds, onRefresh, conflicts }) {
  const pct = LOCK_TTL_MIN * 60 > 0 ? (remainingSeconds / (LOCK_TTL_MIN * 60)) * 100 : 0;

  const bar = (color) => (
    <div style={{ width: "100%", height: 6, background: "var(--sand-2)", borderRadius: 3, overflow: "hidden" }}>
      <div
        className={`transition-all`}
        style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: "100%", background: color, transition: "width 1s linear" }}
      />
    </div>
  );

  if (status === "locked") {
    const m = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
    const s = String(remainingSeconds % 60).padStart(2, "0");
    return (
      <div className="card" style={{ padding: 16, marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <Clock size={16} className="text-ocean" />
          <span className="f-mono text-ink" style={{ fontSize: 12 }}>
            Inventory reserved — {m}:{s} left
          </span>
        </div>
        {bar("var(--ocean)")}
        <p className="f-mono text-ink-60" style={{ fontSize: 10, marginTop: 6 }}>
          If this timer hits zero the hold releases and items return to the availability index.
        </p>
      </div>
    );
  }

  if (status === "locking") {
    return (
      <div className="card" style={{ padding: 16, marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <RefreshCw size={16} className="text-gold spin" />
          <span className="f-mono text-ink" style={{ fontSize: 12 }}>Reserving your inventory…</span>
        </div>
      </div>
    );
  }

  if (status === "expired") {
    return (
      <div className="card" style={{ padding: 16, marginBottom: 20, borderColor: "var(--coral)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <Clock size={16} className="text-coral" />
          <span className="f-mono text-ink" style={{ fontSize: 12 }}>Your reservation expired</span>
        </div>
        {bar("var(--coral)")}
        <button onClick={onRefresh} className="btn-ocean f-mono" style={{ marginTop: 12, fontSize: 11, padding: "8px 16px", borderRadius: 999 }}>
          Re-reserve inventory
        </button>
      </div>
    );
  }

  if (status === "conflict" && conflicts && conflicts.length) {
    return (
      <div className="card" style={{ padding: 16, marginBottom: 20, borderColor: "var(--coral)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <Clock size={16} className="text-coral" />
          <span className="f-mono text-ink" style={{ fontSize: 12 }}>Some items became unavailable</span>
        </div>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: 13, color: "var(--ink)" }}>
          {conflicts.map((c, i) => (
            <li key={i} style={{ padding: "2px 0", display: "flex", justifyContent: "space-between" }}>
              <span>{c.itemType === "tour" ? "Tour" : "Stay"} — {c.itemId} ({c.reason})</span>
            </li>
          ))}
        </ul>
        <button onClick={onRefresh} className="btn-ocean f-mono" style={{ marginTop: 12, fontSize: 11, padding: "8px 16px", borderRadius: 999 }}>
          Continue with available items
        </button>
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: 16, marginBottom: 20 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <CheckCircle2 size={16} className="text-ocean" />
        <span className="f-mono text-ink" style={{ fontSize: 12 }}>Ready to reserve inventory.</span>
      </div>
      <button onClick={onRefresh} className="btn-ocean f-mono" style={{ marginTop: 12, fontSize: 11, padding: "8px 16px", borderRadius: 999 }}>
        Reserve inventory (10-min hold)
      </button>
    </div>
  );
}
