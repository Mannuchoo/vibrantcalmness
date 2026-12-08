"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_NAMES = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function pad(n) { return n < 10 ? `0${n}` : String(n); }
function iso(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }

/**
 * InteractiveCalendar — month grid for the vendor portals.
 *
 *  - blocked  : dates inside an availability block (owner marked closed)
 *  - selected : user is picking a new range to block
 *  - click a blocked cell  → removes the block (onUnblock)
 *  - click a free cell     → starts/extends a selection (onBlock)
 */
export default function InteractiveCalendar({
  blocks = [],
  onBlock,
  onUnblock,
}) {
  const today = new Date();
  const [view, setView] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selection, setSelection] = useState(null); // { start, end } ISO
  const [reason, setReason] = useState("");

  const year = view.getFullYear();
  const month = view.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7; // Monday-first

  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(iso(year, month + 1, d));

  const blockedByDay = useMemo(() => {
    const map = {};
    for (const b of blocks) {
      const start = new Date(`${b.start_date ? b.start_date.slice(0, 10) : b.start}T00:00:00`);
      const end = new Date(`${b.end_date ? b.end_date.slice(0, 10) : b.end}T00:00:00`);
      const days = Math.round((end - start) / 86400000);
      for (let i = 0; i < days; i++) {
        const dt = new Date(start);
        dt.setDate(start.getDate() + i);
        map[iso(dt.getFullYear(), dt.getMonth() + 1, dt.getDate())] = b;
      }
    }
    return map;
  }, [blocks]);

  const prev = () => setView(new Date(year, month - 1, 1));
  const next = () => setView(new Date(year, month + 1, 1));

  const toggleDay = (dateStr) => {
    if (blockedByDay[dateStr]) {
      if (onUnblock) onUnblock(blockedByDay[dateStr]);
      return;
    }
    if (!selection) { setSelection({ start: dateStr, end: dateStr }); return; }
    if (dateStr > selection.end) setSelection({ ...selection, end: dateStr });
    else if (dateStr < selection.start) setSelection({ start: dateStr, end: selection.start });
    else setSelection(null); // clicking the start again cancels
  };

  const inSelection = (d) => selection && d >= selection.start && d <= selection.end;

  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span className="f-display text-ink" style={{ fontSize: 16 }}>{MONTHS[month]} {year}</span>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={prev} aria-label="Previous month" style={{ background: "transparent", border: "1px solid var(--sand-2)", padding: "4px 8px", borderRadius: 6, cursor: "pointer" }}>
            <ChevronLeft size={14} />
          </button>
          <button onClick={next} aria-label="Next month" style={{ background: "transparent", border: "1px solid var(--sand-2)", padding: "4px 8px", borderRadius: 6, cursor: "pointer" }}>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 6 }}>
        {DAY_NAMES.map((d) => (
          <span key={d} className="f-mono text-ink-50" style={{ fontSize: 9, textAlign: "center", textTransform: "uppercase" }}>{d}</span>
        ))}
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
        {cells.map((d, i) => {
          if (!d) return <div key={`empty-${i}`} />;
          const isBlocked = !!blockedByDay[d];
          const isSel = inSelection(d);
          const isPast = d < iso(today.getFullYear(), today.getMonth() + 1, today.getDate());
          return (
            <button
              key={d}
              onClick={() => toggleDay(d)}
              disabled={isPast}
              className={`calendar-cell ${isBlocked ? "blocked" : isSel ? "available" : ""}`}
              style={{ opacity: isPast ? 0.35 : 1, cursor: isPast ? "not-allowed" : "pointer" }}
              title={isBlocked ? `Blocked${blockedByDay[d].reason ? ": " + blockedByDay[d].reason : ""} — click to un-block` : d}
            >
              {Number(d.slice(8))}
              {isBlocked && <span style={{ display: "block", fontSize: 8, color: "var(--coral)" }}>closed</span>}
            </button>
          );
        })}
      </div>

      {selection && (
        <div className="f-mono" style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, fontSize: 11, flexWrap: "wrap" }}>
          <span className="text-ink-60">Block {selection.start} → {selection.end}</span>
          <input
            className="field"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional)"
            style={{ flex: 1, minWidth: 120, marginTop: 0, fontSize: 12 }}
          />
          <button
            onClick={() => {
              onBlock && onBlock(selection.start, selection.end, reason.trim() || null);
              setSelection(null);
              setReason("");
            }}
            className="btn-ocean f-mono"
            style={{ fontSize: 11, padding: "8px 14px", borderRadius: 6 }}
          >
            Block dates
          </button>
          <button onClick={() => setSelection(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--coral)" }}>
            <X size={14} />
          </button>
        </div>
      )}

      <div className="f-mono text-ink-60" style={{ fontSize: 10, marginTop: 12 }}>
        <span className="calendar-cell available" style={{ width: 14, height: 14, display: "inline-block", verticalAlign: "middle", marginRight: 6 }} />
        selected
        <span className="calendar-cell blocked" style={{ width: 14, height: 14, display: "inline-block", verticalAlign: "middle", margin: "0 6px 0 14px" }} />
        blocked — click to un-block
      </div>
    </div>
  );
}