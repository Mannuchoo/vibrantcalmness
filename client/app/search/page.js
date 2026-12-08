"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { MapPin, Clock, Users, Plus, Check, Compass, ArrowRight, Search as SearchIcon, Tag } from "lucide-react";
import FilterBar from "../../components/FilterBar.jsx";
import Badge from "../../components/Badge.jsx";
import { api, currency, addDays } from "../../lib/api.js";
import { useCart, tourToCartItem, propertyToCartItem } from "../../lib/cartContext.jsx";
import { DESTINATIONS } from "../../lib/destinations.js";

const SITE_PAGES = [
  { href: "/", name: "Home", description: "Coastal Kenya stays, tours and local support." },
  { href: "/stays", name: "Stays", description: "Verified rental homes and places to stay." },
  { href: "/search", name: "Experiences", description: "Tours, activities and local excursions." },
  { href: "/experiences", name: "Curated activities", description: "Book local guided experiences in Kenya." },
  { href: "/destinations", name: "Destinations", description: "Explore coastal towns and travel highlights." },
  { href: "/marketplace", name: "Marketplace", description: "Local products, essentials and experiences." },
  { href: "/book", name: "Booking", description: "Plan a booking and share your trip details." },
  { href: "/contact", name: "Contact", description: "Get in touch with the local support team." },
  { href: "/cart", name: "Cart", description: "Review your selected stays and tours." },
];

export default function Search() {
  return (
    <Suspense fallback={<div className="max-w-5" style={{ paddingTop: 56 }}><p className="f-mono" style={{ fontSize: 13 }}>Loading…</p></div>}>
      <SearchContent />
    </Suspense>
  );
}

function SearchContent() {
  const sp = useSearchParams();
  const router = useRouter();
  const { addToCart, lockStatus } = useCart();

  const [filters, setFilters] = useState({
    location: sp.get("location") || "",
    destination: sp.get("destination") || "",
    types: sp.get("type") ? [sp.get("type")] : [],
    activity: sp.get("activity") || null,
    checkIn: "",
    checkOut: "",
    q: sp.get("q") || "",
  });
  const [results, setResults] = useState({ properties: [], tours: [] });
  const [siteResults, setSiteResults] = useState({ commodities: [], activities: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [added, setAdded] = useState(null); // item id just added
  const [notice, setNotice] = useState(null);

  const run = useCallback(async (f) => {
    setLoading(true);
    setError(null);
    try {
      const [payload, globalPayload] = await Promise.all([
        api.search({
          location: f.location || null,
          destination: f.destination || null,
          type: f.types.length ? f.types : null,
          activity: f.activity || null,
          checkIn: f.checkIn || null,
          checkOut: f.checkOut || null,
          q: f.q || null,
        }),
        f.q?.trim()
          ? api.siteSearch(f.q.trim())
          : Promise.resolve({ commodities: [], activities: [] }),
      ]);
      setResults(payload);
      setSiteResults(globalPayload);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Re-sync location/type/activity when the URL changes, so following a
  // "Roam" dropdown link while already on /search updates the filters.
  useEffect(() => {
    setFilters((f) => ({
      ...f,
      location: sp.get("location") || "",
      destination: sp.get("destination") || "",
      types: sp.get("type") ? [sp.get("type")] : [],
      activity: sp.get("activity") || null,
      q: sp.get("q") || "",
    }));
  }, [sp]);

  useEffect(() => {
    const t = setTimeout(() => run(filters), 250);
    return () => clearTimeout(t);
  }, [filters, run]);

  const hasDates = !!(filters.checkIn && filters.checkOut);
  const activeDestination = DESTINATIONS.find((destination) => destination.slug === filters.destination);
  const destinationName = activeDestination?.name || filters.destination.replace(/-/g, " ");
  const clearDestination = () => {
    const params = new URLSearchParams(sp.toString());
    params.delete("destination");
    const query = params.toString();
    router.push(query ? `/search?${query}` : "/search");
  };
  const query = (filters.q || "").trim().toLocaleLowerCase();
  const queryTerms = query.split(/\s+/).filter(Boolean);
  const destinationMatches = query
    ? DESTINATIONS.filter((destination) =>
        queryTerms.every((term) =>
          `${destination.name} ${destination.tag} ${destination.copy}`.toLocaleLowerCase().includes(term)
        )
      )
    : [];
  const pageMatches = query
      ? SITE_PAGES.filter((sitePage) =>
          queryTerms.every((term) =>
            `${sitePage.name} ${sitePage.description}`.toLocaleLowerCase().includes(term)
          )
        )
      : [];
  const hasAdditionalResults =
      siteResults.commodities.length > 0 || siteResults.activities.length > 0 ||
      destinationMatches.length > 0 || pageMatches.length > 0;

  const touristDate = filters.checkIn || new Date().toISOString().slice(0, 10);

  const handleAddTour = (tour) => {
    addToCart(tourToCartItem(tour, touristDate, 1));
    setAdded(tour.id);
    setNotice(`Added "${tour.name}" to your cart`);
    setTimeout(() => { setAdded(null); setNotice(null); }, 1800);
  };

  const handleAddProp = (p) => {
    if (!hasDates) {
      setNotice("Pick check-in / check-out dates first, then add a stay.");
      setTimeout(() => setNotice(null), 2500);
      return;
    }
    addToCart(propertyToCartItem(p, filters.checkIn, filters.checkOut, 1));
    setAdded(p.id);
    setNotice(`Added "${p.name}" (${Math.round((new Date(filters.checkOut) - new Date(filters.checkIn)) / 86400000)} nights) to your cart`);
    setTimeout(() => { setAdded(null); setNotice(null); }, 1800);
  };

  return (
    <div className="max-w-5" style={{ paddingTop: 56, paddingBottom: 56 }}>
      <p className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase" }}>Dual-Search &amp; Filtering</p>
      <h1 className="f-display text-ink" style={{ fontSize: 30, marginTop: 8 }}>Find stays &amp; excursions</h1>
      <p className="text-ink-60" style={{ fontSize: 14, marginBottom: 24 }}>
        One availability index across stays and tour add-ons. Filter by location, category, dates — or combine them all.
      </p>

      <FilterBar filters={filters} onChange={setFilters} loading={loading} />

      {filters.destination && (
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

      {error && <p className="text-coral" style={{ fontSize: 14 }}>{error}</p>}

      {notice && (
        <div className="card" style={{ padding: 12, marginBottom: 16, borderColor: "var(--ocean)" }}>
          <p className="f-mono text-ocean" style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}>
            <Check size={14} /> {notice}
          </p>
        </div>
      )}

      {!loading && results.properties.length === 0 && results.tours.length === 0 && !hasAdditionalResults && (
        <p className="text-ink-60" style={{ fontSize: 14, border: "1px dashed var(--sand-2)", borderRadius: 4, padding: 32, textAlign: "center" }}>
          Nothing matches those filters right now.
        </p>
      )}

      {/* Properties */}
      {results.properties.length > 0 && (
        <section style={{ marginBottom: 32 }}>
          <h2 className="f-display text-ink" style={{ fontSize: 20, marginBottom: 12 }}>Stays ({results.properties.length})</h2>
          <div className="grid grid-2">
            {results.properties.map((p) => {
              const nights = hasDates ? Math.round((new Date(filters.checkOut) - new Date(filters.checkIn)) / 86400000) : 0;
              return (
                <div key={p.id} className="card" style={{ overflow: "hidden", display: "flex", flexDirection: "column" }}>
                  <div style={{ padding: 20, flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                      <Badge>{p.type}</Badge>
                      <span className="f-mono text-gold" style={{ fontSize: 12 }}>{currency(p.price)}/night</span>
                    </div>
                    <h3 className="f-display text-ink" style={{ fontSize: 18, marginTop: 12 }}>{p.name}</h3>
                    <p className="f-mono text-ocean" style={{ fontSize: 12, textTransform: "uppercase", marginTop: 4, display: "flex", alignItems: "center", gap: 4 }}>
                      <MapPin size={12} /> {p.location}
                      {p.bedrooms > 0 && ` · ${p.bedrooms} bed`}
                      {p.capacity ? ` · ${p.capacity} guests` : ""}
                    </p>
                    <p className="text-ink-70" style={{ fontSize: 14, marginTop: 8 }}>{p.blurb}</p>
                    {hasDates && (
                      <p className="f-mono text-ink-60" style={{ fontSize: 11, marginTop: 8 }}>
                        {nights} nights ≈ <b className="text-ink">{currency(p.price * nights)}</b>
                      </p>
                    )}
                  </div>
                  <div style={{ padding: "0 20px 20px" }}>
                    <button
                      onClick={() => handleAddProp(p)}
                      className={added === p.id ? "btn-ink f-mono" : "btn-ocean f-mono"}
                      style={{ width: "100%", fontSize: 11, textTransform: "uppercase", padding: "11px 0", borderRadius: 999, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                    >
                      {added === p.id ? <><Check size={13} /> Added to cart</> : <><Plus size={13} /> Add stay to cart</>}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tours */}
      {results.tours.length > 0 && (
        <section>
          <h2 className="f-display text-ink" style={{ fontSize: 20, marginBottom: 12 }}>Tour add-ons ({results.tours.length})</h2>
          <div className="grid grid-2">
            {results.tours.map((t) => (
              <div key={t.id} className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <Badge>{t.type}</Badge>
                  <span className="f-mono text-gold" style={{ fontSize: 12 }}>{currency(t.price)}/person</span>
                </div>
                <h3 className="f-display text-ink" style={{ fontSize: 18 }}>{t.name}</h3>
                {t.activity && (
                  <p className="f-mono text-gold" style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: "0.1em", display: "flex", alignItems: "center", gap: 4 }}>
                    <Compass size={11} /> {t.activity}
                  </p>
                )}
                <p className="f-mono text-ocean" style={{ fontSize: 12, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 4 }}>
                  <MapPin size={12} /> {t.location}
                </p>
                {t.duration && (
                  <p className="f-mono text-ink-60" style={{ fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
                    <Clock size={12} /> {t.duration}
                  </p>
                )}
                {t.capacity && (
                  <p className="f-mono text-ink-60" style={{ fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
                    <Users size={12} /> capacity {t.capacity}
                  </p>
                )}
                <p className="text-ink-70" style={{ fontSize: 14 }}>{t.blurb}</p>
                <button
                  onClick={() => handleAddTour(t)}
                  disabled={!!added}
                  className={added === t.id ? "btn-ink f-mono" : "btn-ocean f-mono"}
                  style={{ marginTop: "auto", fontSize: 11, textTransform: "uppercase", padding: "11px 0", borderRadius: 999, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                >
                  {added === t.id ? <><Check size={13} /> Added to cart</> : <><Plus size={13} /> Add tour to cart</>}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {hasAdditionalResults && (
        <section style={{ marginTop: 32 }}>
          <h2 className="f-display text-ink" style={{ fontSize: 20, marginBottom: 12 }}>
            More matches across the site
          </h2>
          <div className="grid grid-3">
            {siteResults.commodities.map((item) => (
              <Link href="/marketplace" key={`item-${item.id}`} className="card site-search-result">
                <span className="icon-tile tone-amber"><Tag size={18} aria-hidden="true" /></span>
                <strong className="f-display">{item.name}</strong>
                <span className="f-mono result-category">{item.category} · {currency(item.price_kes)}</span>
                <span className="result-description">{item.description}</span>
                <span className="result-link">View marketplace <ArrowRight size={14} /></span>
              </Link>
            ))}
            {siteResults.activities.map((activity) => (
              <Link href={`/search?activity=${encodeURIComponent(activity.name)}`} key={`activity-${activity.id}`} className="card site-search-result">
                <span className="icon-tile tone-violet"><Compass size={18} aria-hidden="true" /></span>
                <strong className="f-display">{activity.name}</strong>
                <span className="result-description">{activity.description || "Browse experiences in this category."}</span>
                <span className="result-link">Explore activities <ArrowRight size={14} /></span>
              </Link>
            ))}
            {destinationMatches.map((destination) => (
              <Link href="/destinations" key={`destination-${destination.name}`} className="card site-search-result">
                <span className="icon-tile tone-teal"><MapPin size={18} aria-hidden="true" /></span>
                <strong className="f-display">{destination.name}</strong>
                <span className="f-mono result-category">{destination.tag}</span>
                <span className="result-description">{destination.copy}</span>
                <span className="result-link">View destinations <ArrowRight size={14} /></span>
              </Link>
            ))}
            {pageMatches.map((sitePage) => (
              <Link href={sitePage.href} key={`page-${sitePage.href}`} className="card site-search-result">
                <span className="icon-tile tone-blue"><SearchIcon size={18} aria-hidden="true" /></span>
                <strong className="f-display">{sitePage.name}</strong>
                <span className="result-description">{sitePage.description}</span>
                <span className="result-link">Open section <ArrowRight size={14} /></span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {lockStatus === "locked" && (
        <p className="f-mono text-ocean" style={{ fontSize: 11, marginTop: 20 }}>
          <Check size={12} style={{ verticalAlign: "-2px" }} /> Inventory is held for you — finish in the cart.
        </p>
      )}
    </div>
  );
}