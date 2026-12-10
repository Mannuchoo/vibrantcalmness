"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass, MapPin, Route } from "lucide-react";
import { api, currency } from "../../lib/api.js";

export default function Destinations() {
  const [destinations, setDestinations] = useState([]);
  const [experiences, setExperiences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([api.getDestinations(), api.getExperiences()])
      .then(([items, activityItems]) => {
        if (active) setDestinations(items);
        if (active) setExperiences(activityItems);
      })
      .catch(() => {
        if (active) setError("Couldn't load destinations. Please try again later.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return (
    <div className="max-w-5" style={{ paddingTop: 56, paddingBottom: 56 }}>
      <p className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase" }}>Destination guides</p>
      <h1 className="f-display text-ink" style={{ fontSize: 34, margin: "8px 0 10px" }}>Explore Kenya, place by place</h1>
      <p className="text-ink-60" style={{ fontSize: 15, maxWidth: 720, marginBottom: 28 }}>
        Find practical local context, standout places and direct links to stays and activities in each destination.
      </p>

      {loading && <p className="f-mono" role="status" style={{ fontSize: 13 }}>Loading destinations…</p>}
      {error && <p className="text-coral" role="alert" style={{ fontSize: 14 }}>{error}</p>}
      {!loading && !error && destinations.length === 0 && (
        <p className="text-ink-60" style={{ fontSize: 14 }}>No destinations are available right now.</p>
      )}

      <div className="grid grid-2">
        {destinations.map((destination) => {
          const highlights = Array.isArray(destination.local_highlights) ? destination.local_highlights : [];
          const bestFor = Array.isArray(destination.best_for) ? destination.best_for : [];
          const pairedExperiences = experiences
            .filter((experience) => experience.destination_slug === destination.slug)
            .slice(0, 3);

          return (
            <article key={destination.slug} className="card" style={{ overflow: "hidden", display: "flex", flexDirection: "column" }}>
              <div style={{ padding: 24, flex: 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                  <span className="pill pill-royal">{destination.region_tag}</span>
                  <MapPin size={19} aria-hidden="true" />
                </div>
                <h2 className="f-display text-ink" style={{ fontSize: 26, margin: "16px 0 4px" }}>{destination.name}</h2>
                <h3 className="f-display text-ocean" style={{ fontSize: 17, margin: "0 0 10px" }}>{destination.headline}</h3>
                <p className="text-ink-70" style={{ fontSize: 14, lineHeight: 1.65 }}>{destination.summary}</p>

                {bestFor.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 14 }}>
                    {bestFor.map((item) => <span key={item} className="pill">{item}</span>)}
                  </div>
                )}

                {highlights.length > 0 && (
                  <section style={{ marginTop: 20 }}>
                    <h4 className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", margin: "0 0 10px" }}>Local highlights</h4>
                    <ul style={{ display: "grid", gap: 9, listStyle: "none", margin: 0, padding: 0 }}>
                      {highlights.map((highlight, index) => {
                        const name = typeof highlight === "string" ? highlight : highlight.name;
                        const description = typeof highlight === "string" ? "" : highlight.description;
                        return (
                          <li key={`${name}-${index}`} style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                            <Compass size={15} style={{ marginTop: 2 }} aria-hidden="true" />
                            <span className="text-ink-70" style={{ fontSize: 13, lineHeight: 1.5 }}>
                              <strong className="text-ink">{name}</strong>{description ? ` — ${description}` : ""}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}

                <div style={{ display: "grid", gap: 12, marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--ice-2)" }}>
                  {destination.getting_there && (
                    <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                      <Route size={16} style={{ marginTop: 2 }} aria-hidden="true" />
                      <p className="text-ink-70" style={{ fontSize: 13, lineHeight: 1.55, margin: 0 }}>
                        <strong className="text-ink">Getting there:</strong> {destination.getting_there}
                      </p>
                    </div>
                  )}
                  {destination.local_movement && (
                    <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                      <MapPin size={16} style={{ marginTop: 2 }} aria-hidden="true" />
                      <p className="text-ink-70" style={{ fontSize: 13, lineHeight: 1.55, margin: 0 }}>
                        <strong className="text-ink">Getting around:</strong> {destination.local_movement}
                      </p>
                    </div>
                  )}
                </div>
                <p className="f-mono text-ink-60" style={{ fontSize: 10, marginTop: 16 }}>
                  {destination.stays_count} stays · {destination.activities_count} activities
                </p>
                <section style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--ice-2)" }}>
                  <h4 className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", margin: "0 0 10px" }}>
                    Pairs Well With This Area
                  </h4>
                  {pairedExperiences.length ? (
                    <div style={{ display: "grid", gap: 8 }}>
                      {pairedExperiences.map((experience) => (
                        <Link key={experience.slug} href={`/experience?slug=${encodeURIComponent(experience.slug)}`}
                          className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: 10, textDecoration: "none" }}>
                          <span>
                            <strong className="text-ink" style={{ display: "block", fontSize: 13 }}>{experience.title}</strong>
                            <span className="f-mono text-ink-60" style={{ fontSize: 9 }}>{experience.category} · {currency(experience.price_per_person_kes)} / person</span>
                          </span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  ) : <p className="text-ink-60" style={{ fontSize: 12, margin: 0 }}>More local experiences coming soon.</p>}
                </section>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "0 24px 24px" }}>
                <Link
                  href={`/stays?destination=${encodeURIComponent(destination.slug)}`}
                  className="btn-ocean f-mono"
                  style={{ minHeight: 46, padding: "11px 12px", borderRadius: 999, display: "flex", justifyContent: "center", alignItems: "center", gap: 6, textAlign: "center", textDecoration: "none", fontSize: 10, textTransform: "uppercase" }}
                >
                  View Stays in {destination.name}
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <Link
                  href={`/experiences?destination=${encodeURIComponent(destination.slug)}`}
                  className="btn-paper f-mono"
                  style={{ minHeight: 46, padding: "11px 12px", border: "1px solid var(--ice-2)", borderRadius: 999, display: "flex", justifyContent: "center", alignItems: "center", gap: 6, textAlign: "center", textDecoration: "none", fontSize: 10, textTransform: "uppercase" }}
                >
                  Explore Activities
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
