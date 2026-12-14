"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Camera, MapPin } from "lucide-react";
import Badge from "../../components/Badge.jsx";
import { api, currency } from "../../lib/api.js";
import { DESTINATIONS } from "../../lib/destinations.js";

const LOCS = ["all", "Shanzu", "Watamu", "Diani", "Mombasa", "Naivasha"];
const STAY_PHOTOS = [
  "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1200&q=80",
];

export default function Stays() {
  return (
    <Suspense fallback={<div className="max-w-5" style={{ paddingTop: 56 }}><p className="f-mono" style={{ fontSize: 13 }}>Loading…</p></div>}>
      <StaysContent />
    </Suspense>
  );
}

function StaysContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const locFilter = searchParams.get("location") || "all";
  const destinationFilter = searchParams.get("destination") || "";
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api.getProperties(locFilter, destinationFilter)
      .then(setProperties)
      .catch(() => setError("Couldn't load listings. Is the API running?"))
      .finally(() => setLoading(false));
  }, [locFilter, destinationFilter]);

  const setLoc = (l) => router.push(l === "all" ? "/stays" : `/stays?location=${encodeURIComponent(l)}`);
  const clearDestination = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("destination");
    const query = params.toString();
    router.push(query ? `/stays?${query}` : "/stays");
  };
  const destinationName = DESTINATIONS.find((destination) => destination.slug === destinationFilter)?.name ||
    destinationFilter.replace(/-/g, " ");

  return (
    <div className="max-w-5" style={{ paddingTop: 56, paddingBottom: 56 }}>
      <p className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase" }}>Accommodation</p>
      <h1 className="f-display text-ink" style={{ fontSize: 30, marginTop: 8 }}>Sample listings</h1>
      <p className="text-ink-60" style={{ fontSize: 14, marginBottom: 24 }}>Placeholder inventory for this prototype — replace with your live listings via the database.</p>

      {destinationFilter && (
        <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: 12, marginBottom: 18 }}>
          <p className="f-mono text-ocean" style={{ fontSize: 11, margin: 0 }}>
            Destination filter: <strong>{destinationName}</strong>
          </p>
          <button type="button" className="btn-ocean f-mono" onClick={clearDestination}
            style={{ borderRadius: 999, padding: "8px 13px", fontSize: 10, textTransform: "uppercase" }}>
            Clear filter
          </button>
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 32, flexWrap: "wrap" }}>
        {LOCS.map((l) => (
          <button key={l} onClick={() => setLoc(l)} className="f-mono"
            style={{
              fontSize: 11, textTransform: "uppercase", padding: "6px 14px", borderRadius: 999,
              border: `1px solid ${locFilter === l ? "var(--ocean)" : "var(--sand-2)"}`,
              background: locFilter === l ? "var(--ocean)" : "transparent",
              color: locFilter === l ? "white" : "var(--ink)", cursor: "pointer"
            }}>
            {l === "all" ? "All" : l}
          </button>
        ))}
      </div>

      {loading && <p className="f-mono" style={{ fontSize: 13 }}>Loading…</p>}
      {error && <p className="text-coral" style={{ fontSize: 14 }}>{error}</p>}
      {!loading && !error && properties.length === 0 && (
        <p className="text-ink-60" style={{ fontSize: 14, marginBottom: 20 }}>
          No stays match the selected filters.
        </p>
      )}

      <div className="grid grid-2">
        {properties.map((p, index) => {
          const propertyPhoto = p.image_url || p.photos?.[0]?.url || STAY_PHOTOS[index % STAY_PHOTOS.length];
          return (
          <div key={p.id} className="card" style={{ overflow: "hidden", display: "flex", flexDirection: "column" }}>
            <div className="stay-card-image">
              <img src={propertyPhoto} alt={`${p.name} property`} loading="lazy" />
              {p.shot_by_vibrantcalmness && (
                <span className="stay-photo-proof"><Camera size={14} aria-hidden="true" />Shot by Vibrantcalmness</span>
              )}
            </div>
            <div style={{ padding: 20, flex: 1 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <Badge>{p.type}</Badge>
                <span className="f-mono text-gold" style={{ fontSize: 12 }}>{currency(p.price)}/night</span>
              </div>
              <h3 className="f-display text-ink" style={{ fontSize: 18, marginTop: 12 }}>{p.name}</h3>
              <p className="f-mono text-ocean" style={{ fontSize: 12, textTransform: "uppercase", marginTop: 4, display: "flex", alignItems: "center", gap: 4 }}><MapPin size={12} /> {p.location}</p>
              <p className="text-ink-70" style={{ fontSize: 14, marginTop: 8 }}>{p.blurb}</p>
            </div>
            <Link href={`/book?property=${p.id}`} className="btn-ocean f-mono"
              style={{ fontSize: 11, textTransform: "uppercase", padding: "12px 0", textAlign: "center", textDecoration: "none" }}>
              Request to book
            </Link>
          </div>
          );
        })}
      </div>
    </div>
  );
}
