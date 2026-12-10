"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Clock3, Compass, MapPin, Users } from "lucide-react";
import { api, currency } from "../../lib/api.js";
import { DESTINATIONS } from "../../lib/destinations.js";

export default function ExperiencesPage() {
  return (
    <Suspense fallback={<div className="max-w-5" style={{ paddingTop: 56 }}>Loading experiences…</div>}>
      <ExperiencesContent />
    </Suspense>
  );
}

function ExperiencesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const destination = searchParams.get("destination") || "";
  const category = searchParams.get("category") || "";
  const [experiences, setExperiences] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.getExperiences({ destination, category })
      .then((items) => {
        if (!active) return;
        setExperiences(items);
        setCategories([...new Set(items.map((item) => item.category))].sort());
      })
      .catch(() => {
        if (active) setError("Couldn't load experiences. Please try again later.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [destination, category]);

  const updateFilters = (next) => {
    const params = new URLSearchParams(searchParams.toString());
    if (next.destination) params.set("destination", next.destination);
    else params.delete("destination");
    if (next.category) params.set("category", next.category);
    else params.delete("category");
    const query = params.toString();
    router.push(query ? `/experiences?${query}` : "/experiences");
  };
  const selectedDestination = DESTINATIONS.find((item) => item.slug === destination);

  return (
    <main className="max-w-5" style={{ paddingTop: 52, paddingBottom: 60 }}>
      <p className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase" }}>Local experiences</p>
      <h1 className="f-display text-ink" style={{ fontSize: 34, margin: "8px 0" }}>Curated ways to explore</h1>
      <p className="text-ink-60" style={{ maxWidth: 720, fontSize: 15, lineHeight: 1.6, marginBottom: 24 }}>
        Small-group trips led by local guides, with clear meeting details, inclusions and time slots.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, marginBottom: 24 }}>
        <label className="f-mono text-ink-60" htmlFor="experience-destination" style={{ fontSize: 10, textTransform: "uppercase" }}>Destination</label>
        <select id="experience-destination" className="field" value={destination}
          onChange={(event) => updateFilters({ destination: event.target.value, category })}
          style={{ width: "auto", minWidth: 180, marginTop: 0 }}>
          <option value="">All destinations</option>
          {DESTINATIONS.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
        </select>
        <label className="f-mono text-ink-60" htmlFor="experience-category" style={{ fontSize: 10, textTransform: "uppercase" }}>Category</label>
        <select id="experience-category" className="field" value={category}
          onChange={(event) => updateFilters({ destination, category: event.target.value })}
          style={{ width: "auto", minWidth: 180, marginTop: 0 }}>
          <option value="">All categories</option>
          {categories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        {(destination || category) && (
          <button type="button" className="btn-paper f-mono" onClick={() => updateFilters({ destination: "", category: "" })}
            style={{ border: "1px solid var(--ice-2)", borderRadius: 999, padding: "10px 14px", fontSize: 10, textTransform: "uppercase" }}>
            Clear filters
          </button>
        )}
      </div>
      {selectedDestination && (
        <p className="f-mono text-ocean" style={{ fontSize: 11, marginBottom: 18 }}>
          Showing experiences in {selectedDestination.name}
        </p>
      )}

      {loading && <p className="f-mono" role="status" style={{ fontSize: 13 }}>Loading experiences…</p>}
      {error && <p className="text-coral" role="alert" style={{ fontSize: 14 }}>{error}</p>}
      {!loading && !error && experiences.length === 0 && (
        <p className="text-ink-60" style={{ fontSize: 14 }}>No experiences match these filters yet.</p>
      )}

      <div className="grid grid-2">
        {experiences.map((experience) => (
          <article className="card" key={experience.slug} style={{ overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: 22, flex: 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <span className="pill pill-royal">{experience.category}</span>
                <span className="f-mono text-gold" style={{ fontSize: 12 }}>{currency(experience.price_per_person_kes)} / person</span>
              </div>
              <h2 className="f-display text-ink" style={{ fontSize: 22, margin: "15px 0 8px" }}>{experience.title}</h2>
              <p className="f-mono text-ocean" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, textTransform: "uppercase", margin: 0 }}>
                <MapPin size={13} aria-hidden="true" />
                {experience.destination_name || "Local experience"}
                {experience.destination_region_tag ? ` · ${experience.destination_region_tag}` : ""}
              </p>
              <p className="text-ink-70" style={{ fontSize: 14, lineHeight: 1.6 }}>{experience.summary}</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 14 }}>
                <span className="f-mono text-ink-60" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10 }}>
                  <Clock3 size={14} />{experience.duration_hours} hours
                </span>
                <span className="f-mono text-ink-60" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10 }}>
                  <Users size={14} />Up to {experience.max_guests}
                </span>
              </div>
              <div style={{ marginTop: 16 }}>
                <p className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", margin: "0 0 8px" }}>Included</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {experience.included_items.map((item) => <span className="pill" key={item}>{item}</span>)}
                </div>
              </div>
              <div style={{ marginTop: 16 }}>
                <p className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", margin: "0 0 8px" }}>Time slots</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {experience.time_slots.map((slot) => <span className="pill pill-royal" key={slot}>{slot}</span>)}
                </div>
              </div>
            </div>
            <Link href={`/experience?slug=${encodeURIComponent(experience.slug)}`}
              className="btn-ocean f-mono"
              style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 48, padding: 12, textDecoration: "none", fontSize: 11, textTransform: "uppercase" }}>
              View details &amp; book <Compass size={15} aria-hidden="true" /><ArrowRight size={15} aria-hidden="true" />
            </Link>
          </article>
        ))}
      </div>
    </main>
  );
}
