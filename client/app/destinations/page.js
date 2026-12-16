"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass, MapPin, Route } from "lucide-react";
import { api, currency } from "../../lib/api.js";
import VibeFilters from "../../components/VibeFilters.jsx";

export default function Destinations() {
  const [destinations, setDestinations] = useState([]);
  const [experiences, setExperiences] = useState([]);
  const [photography, setPhotography] = useState([]);
  const [stays, setStays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [vibe, setVibe] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getDestinations(),
      api.getExperiences(),
      api.getProperties(),
      api.getPhotographyPackages("tourist"),
    ])
      .then(([items, activityItems, stayItems, photoItems]) => {
        if (active) setDestinations(items);
        if (active) setExperiences(activityItems);
        if (active) setStays(stayItems);
        if (active) setPhotography(photoItems);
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
      <h1 className="f-display text-ink" style={{ fontSize: 34, margin: "8px 0 24px" }}>Destinations</h1>
      <VibeFilters value={vibe} onChange={setVibe} />

      {loading && <p className="f-mono" role="status" style={{ fontSize: 13 }}>Loading destinations…</p>}
      {error && <p className="text-coral" role="alert" style={{ fontSize: 14 }}>{error}</p>}
      {!loading && !error && destinations.length === 0 && (
        <p className="text-ink-60" style={{ fontSize: 14 }}>No destinations are available right now.</p>
      )}
      {!loading && !error && vibe &&
        !stays.some((stay) => stay.vibe_tags?.includes(vibe)) &&
        !experiences.some((experience) => experience.vibe_tags?.includes(vibe)) &&
        !photography.some((item) => item.vibe_tags?.includes(vibe)) && (
          <p className="text-ink-60" style={{ fontSize: 14 }}>No stays or local experiences match this mood yet.</p>
        )}

      <div className="grid grid-2">
        {destinations.map((destination) => {
          const highlights = Array.isArray(destination.local_highlights) ? destination.local_highlights : [];
          const bestFor = Array.isArray(destination.best_for) ? destination.best_for : [];
          const pairedExperiences = experiences
            .filter((experience) => experience.destination_slug === destination.slug)
            .filter((experience) => !vibe || experience.vibe_tags?.includes(vibe))
            .slice(0, 3);
          const pairedStays = stays
            .filter((stay) => stay.destination_slug === destination.slug)
            .filter((stay) => !vibe || stay.vibe_tags?.includes(vibe))
            .slice(0, 2);
          const pairedPhotography = photography
            .filter((packageItem) => packageItem.destination_slug === destination.slug)
            .filter((packageItem) => !vibe || packageItem.vibe_tags?.includes(vibe))
            .slice(0, 2);
          if (vibe && pairedExperiences.length === 0 && pairedStays.length === 0 && pairedPhotography.length === 0) return null;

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
                    <h4 className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", margin: "0 0 10px" }}>Highlights</h4>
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
                    Stays
                  </h4>
                  {pairedStays.length ? (
                    <div style={{ display: "grid", gap: 8 }}>
                      {pairedStays.map((stay) => (
                        <Link key={stay.id} href={`/listing?type=property&id=${encodeURIComponent(stay.id)}`}
                          className="card destination-mini-card">
                          <span>
                            <strong>{stay.name}</strong>
                            <span>{currency(stay.price)} / night</span>
                          </span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  ) : <p className="text-ink-60" style={{ fontSize: 12, margin: 0 }}>No stays for this mood yet.</p>}
                </section>
                <section style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--ice-2)" }}>
                  <h4 className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", margin: "0 0 10px" }}>
                    Photography
                  </h4>
                  {pairedPhotography.length ? (
                    <div style={{ display: "grid", gap: 8 }}>
                      {pairedPhotography.map((packageItem) => (
                        <Link key={packageItem.slug}
                          href={`/photography?audience=tourist&destination=${encodeURIComponent(destination.slug)}${vibe ? `&vibe=${encodeURIComponent(vibe)}` : ""}`}
                          className="card destination-mini-card">
                          <span>
                            <strong>{packageItem.title}</strong>
                            <span>{currency(packageItem.price_kes)} / session</span>
                          </span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  ) : <p className="text-ink-60" style={{ fontSize: 12, margin: 0 }}>No photography sessions for this mood yet.</p>}
                </section>
                <section style={{ marginTop: 16, paddingTop: 16, borderTop: "1px solid var(--ice-2)" }}>
                  <h4 className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", margin: "0 0 10px" }}>
                    Activities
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
                  ) : <p className="text-ink-60" style={{ fontSize: 12, margin: 0 }}>Coming soon.</p>}
                </section>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "0 24px 24px" }}>
                <Link
                  href={`/stays?destination=${encodeURIComponent(destination.slug)}${vibe ? `&vibe=${encodeURIComponent(vibe)}` : ""}`}
                  className="btn-ocean f-mono"
                  style={{ minHeight: 46, padding: "11px 12px", borderRadius: 999, display: "flex", justifyContent: "center", alignItems: "center", gap: 6, textAlign: "center", textDecoration: "none", fontSize: 10, textTransform: "uppercase" }}
                >
                  Stays
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
                <Link
                  href={`/experiences?destination=${encodeURIComponent(destination.slug)}${vibe ? `&vibe=${encodeURIComponent(vibe)}` : ""}`}
                  className="btn-paper f-mono"
                  style={{ minHeight: 46, padding: "11px 12px", border: "1px solid var(--ice-2)", borderRadius: 999, display: "flex", justifyContent: "center", alignItems: "center", gap: 6, textAlign: "center", textDecoration: "none", fontSize: 10, textTransform: "uppercase" }}
                >
                  Activities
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
