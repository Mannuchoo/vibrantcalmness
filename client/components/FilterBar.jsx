"use client";

import { useEffect, useState } from "react";
import { Search, CalendarDays, Compass } from "lucide-react";
import { api } from "../lib/api.js";

const LOCATIONS = ["all", "Shanzu", "Watamu", "Diani", "Mombasa", "Naivasha"];
const TYPES = ["Studio", "1-3 Bedroom Apartment", "Luxury Villa", "Tour Add-on"];

export default function FilterBar({ filters, onChange, loading }) {
  const { location, types = [], activity, checkIn, checkOut, q } = filters;
  const [activities, setActivities] = useState([]);
  const [activitiesError, setActivitiesError] = useState("");

  useEffect(() => {
    let active = true;
    api.getTourActivities()
      .then((items) => {
        if (active) setActivities(items);
      })
      .catch((error) => {
        if (active) setActivitiesError(error.message);
      });
    return () => { active = false; };
  }, []);

  const toggleType = (t) => {
    const exists = types.includes(t);
    onChange({ ...filters, types: exists ? types.filter((x) => x !== t) : [...types, t] });
  };

  const canAddTour = !!checkIn && types.includes("Tour Add-on");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18, marginBottom: 24 }}>
      {/* Row 1: location tags + category chips */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <span className="f-mono text-ink-50" style={{ fontSize: 10, textTransform: "uppercase" }}>
          Location
        </span>
        {LOCATIONS.map((l) => (
          <button
            key={l}
            onClick={() => onChange({ ...filters, location: l === "all" ? null : l })}
            className="f-mono"
            style={{
              fontSize: 11, textTransform: "uppercase", padding: "6px 12px", borderRadius: 999,
              border: `1px solid ${location === (l === "all" ? null : l) ? "var(--ocean)" : "var(--sand-2)"}`,
              background: location === (l === "all" ? null : l) ? "var(--ocean)" : "transparent",
              color: location === (l === "all" ? null : l) ? "white" : "var(--ink)", cursor: "pointer",
            }}
          >
            {l}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <span className="f-mono text-ink-50" style={{ fontSize: 10, textTransform: "uppercase" }}>
          Category
        </span>
        {TYPES.map((t) => {
          const on = types.includes(t);
          return (
            <button
              key={t}
              onClick={() => toggleType(t)}
              className="f-mono"
              style={{
                fontSize: 10, textTransform: "uppercase", padding: "6px 12px", borderRadius: 999,
                border: `1px solid ${on ? "var(--ocean)" : "var(--sand-2)"}`,
                background: on ? "var(--ocean)" : "transparent",
                color: on ? "white" : "var(--ink)", cursor: "pointer",
              }}
            >
              {t}
            </button>
          );
        })}
      </div>

      {/* Row: Roam activities (the touring & services index) */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <span className="f-mono text-ink-50" style={{ fontSize: 10, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
          <Compass size={11} /> Roam
        </span>
        {activities.map((a) => {
          const on = activity === a;
          return (
            <button
              key={a}
              onClick={() => onChange({ ...filters, activity: on ? null : a })}
              title={a}
              className="f-mono"
              style={{
                fontSize: 10, textTransform: "uppercase", padding: "6px 12px", borderRadius: 999,
                border: `1px solid ${on ? "var(--gold)" : "var(--sand-2)"}`,
                background: on ? "var(--gold)" : "transparent",
                color: on ? "white" : "var(--ink)", cursor: "pointer",
              }}
            >
              {a}
            </button>
          );
        })}
      </div>
      {activitiesError && <p role="alert" className="f-mono" style={{ fontSize: 11, color: "#b91c1c" }}>
        Could not load activity categories: {activitiesError}
      </p>}

      {/* Row 2: dates + search */}
      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1.6fr", gap: 12 }}>
        <div>
          <label className="f-mono text-ink-60" style={{ fontSize: 10, textTransform: "uppercase" }}>
            Check-in
          </label>
          <div style={{ position: "relative" }}>
            <CalendarDays size={14} className="text-ink-50" style={{ position: "absolute", left: 8, top: 9 }} />
            <input
              type="date"
              value={checkIn || ""}
              onChange={(e) => onChange({ ...filters, checkIn: e.target.value || null })}
              className="field"
              style={{ paddingLeft: 32, fontSize: 13 }}
            />
          </div>
        </div>
        <div>
          <label className="f-mono text-ink-60" style={{ fontSize: 10, textTransform: "uppercase" }}>
            Check-out
          </label>
          <div style={{ position: "relative" }}>
            <CalendarDays size={14} className="text-ink-50" style={{ position: "absolute", left: 8, top: 9 }} />
            <input
              type="date"
              value={checkOut || ""}
              onChange={(e) => onChange({ ...filters, checkOut: e.target.value || null })}
              className="field"
              style={{ paddingLeft: 32, fontSize: 13 }}
            />
          </div>
        </div>
        <div>
          <label className="f-mono text-ink-60" style={{ fontSize: 10, textTransform: "uppercase" }}>
            Search (e.g. Mombasa, Naivasha)
          </label>
          <div style={{ position: "relative" }}>
            <Search size={14} className="text-ink-50" style={{ position: "absolute", left: 8, top: 9 }} />
            <input
              type="text"
              maxLength={120}
              value={q || ""}
              onChange={(e) => onChange({ ...filters, q: e.target.value || null })}
              className="field"
              placeholder="Free text…"
              style={{ paddingLeft: 32, fontSize: 13 }}
            />
          </div>
        </div>
      </div>

      {canAddTour && (
        <p className="f-mono" style={{ fontSize: 10, textTransform: "uppercase", color: "var(--gold)" }}>
          Tours run on your check-in date — add a tour to your cart from the results.
        </p>
      )}

      {loading && <p className="f-mono" style={{ fontSize: 12 }}>Searching the availability index…</p>}
    </div>
  );
}
