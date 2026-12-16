"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Eye,
  Heart,
  Plus,
  X,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Navigation,
} from "lucide-react";
import PhoneField from "../../components/PhoneField.jsx";
import { api, currency, mediaUrl } from "../../lib/api.js";
import { DESTINATIONS } from "../../lib/destinations.js";
import VibeFilters from "../../components/VibeFilters.jsx";

const today = new Date().toISOString().slice(0, 10);
const VISITOR_ID_KEY = "vibrantcalmness_photography_visitor";
const emptyForm = {
  name: "",
  email: "",
  phone: "",
  scheduledDate: "",
  timeSlot: "",
  location: "",
  unitSize: "",
  paymentOption: "full",
  shareLocation: false,
  latitude: null,
  longitude: null,
};

function getOrCreateVisitorId() {
  const savedId = window.localStorage.getItem(VISITOR_ID_KEY);
  if (savedId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(savedId)) {
    return savedId;
  }
  const id = globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (character) => {
      const random = Math.floor(Math.random() * 16);
      return (character === "x" ? random : (random & 3) | 8).toString(16);
    });
  window.localStorage.setItem(VISITOR_ID_KEY, id);
  return id;
}

function requestLocation(setForm, setLocationError) {
  if (!navigator.geolocation) {
    setLocationError("This browser does not support location sharing.");
    return;
  }
  setLocationError("");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => setForm((current) => ({
      ...current,
      shareLocation: true,
      latitude: coords.latitude,
      longitude: coords.longitude,
    })),
    () => setLocationError("Location access was not available. You can still submit without sharing it."),
    { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
  );
}

export default function PhotographyPage() {
  const [audience, setAudience] = useState("tourist");
  const [destination, setDestination] = useState("");
  const [vibe, setVibe] = useState("");
  const [packages, setPackages] = useState([]);
  const [portfolio, setPortfolio] = useState([]);
  const [visitorId, setVisitorId] = useState("");
  const [likingPhotoId, setLikingPhotoId] = useState("");
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [viewingPhoto, setViewingPhoto] = useState(null);
  const [viewingPackage, setViewingPackage] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [status, setStatus] = useState("idle");
  const [formError, setFormError] = useState("");
  const [locationError, setLocationError] = useState("");
  const photoViewerRef = useRef(null);
  const packageViewerRef = useRef(null);

  useEffect(() => {
    const requestedAudience = new URLSearchParams(window.location.search).get("audience");
    if (requestedAudience === "tourist" || requestedAudience === "host") {
      setAudience(requestedAudience);
    }
    setDestination(new URLSearchParams(window.location.search).get("destination") || "");
    setVibe(new URLSearchParams(window.location.search).get("vibe") || "");
  }, []);

  useEffect(() => {
    if (!viewingPhoto) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setViewingPhoto(null);
      if (event.key !== "Tab") return;
      const focusable = photoViewerRef.current?.querySelectorAll("button:not(:disabled)");
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    photoViewerRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [viewingPhoto]);

  useEffect(() => {
    if (!viewingPackage) return undefined;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setViewingPackage(null);
      if (event.key !== "Tab") return;
      const focusable = packageViewerRef.current?.querySelectorAll("button:not(:disabled), a[href]");
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    packageViewerRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [viewingPackage]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    api.getPhotographyPackages(audience, audience === "tourist" ? destination : "", audience === "tourist" ? vibe : "")
      .then((results) => {
        if (active) setPackages(results);
      })
      .catch((error) => {
        if (active) setLoadError(error.message || "Photography packages could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [audience, destination, vibe]);

  useEffect(() => {
    try {
      setVisitorId(getOrCreateVisitorId());
    } catch {
      setPortfolioError("Enable browser storage to load photo likes.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    if (audience !== "host" || !visitorId) {
      setPortfolio([]);
      setPortfolioLoading(false);
      return () => { active = false; };
    }

    setPortfolioLoading(true);
    setPortfolioError("");
    api.getPhotographyPortfolio(visitorId)
      .then((photos) => {
        if (active) setPortfolio(photos);
      })
      .catch((error) => {
        if (active) setPortfolioError(error.message || "Airbnb photography samples could not be loaded.");
      })
      .finally(() => {
        if (active) setPortfolioLoading(false);
      });
    return () => { active = false; };
  }, [audience, visitorId]);

  const depositAmount = useMemo(() => {
    if (!selectedPackage) return 0;
    return Math.ceil(Number(selectedPackage.price_kes) / 2);
  }, [selectedPackage]);

  const chooseAudience = (nextAudience) => {
    setAudience(nextAudience);
    setViewingPackage(null);
    setDestination("");
    setVibe("");
    setPackages([]);
    setSelectedPackage(null);
    setForm(emptyForm);
    setStatus("idle");
    setFormError("");
  };

  const choosePackage = (item) => {
    setSelectedPackage(item);
    setForm((current) => ({
      ...current,
      timeSlot: item.time_slots?.[0] || "",
      paymentOption: "full",
    }));
    setStatus("idle");
    setFormError("");
  };

  const bookPackage = (item) => {
    choosePackage(item);
    setViewingPhoto(null);
    setViewingPackage(null);
    window.requestAnimationFrame(() => {
      const requestForm = document.getElementById("photography-request");
      requestForm?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const openPortfolioPhoto = async (photo) => {
    setViewingPhoto(photo);
    setPortfolioError("");
    try {
      const result = await api.viewPhotographyPhoto(photo.id, visitorId);
      setPortfolio((current) => current.map((item) => item.id === photo.id
        ? { ...item, views: result.views }
        : item));
      setViewingPhoto((current) => current?.id === photo.id
        ? { ...current, views: result.views }
        : current);
    } catch (error) {
      setPortfolioError(error.message || "Could not record this photo view.");
    }
  };

  const likePhoto = async (photo) => {
    if (photo.liked || likingPhotoId) return;
    setLikingPhotoId(photo.id);
    setPortfolioError("");
    try {
      const result = await api.likePhotographyPhoto(photo.id, visitorId);
      setPortfolio((current) => current.map((item) => item.id === photo.id
        ? { ...item, likes: result.likes, liked: result.liked }
        : item));
      setViewingPhoto((current) => current?.id === photo.id
        ? { ...current, likes: result.likes, liked: result.liked }
        : current);
    } catch (error) {
      setPortfolioError(error.message || "Could not like this photo.");
    } finally {
      setLikingPhotoId("");
    }
  };

  const update = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setFormError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!selectedPackage) {
      setFormError("Choose a package before sending your request.");
      return;
    }
    if (audience === "host" && (!form.location.trim() || !form.unitSize.trim())) {
      setFormError("Add your property location and unit size.");
      return;
    }
    setStatus("saving");
    setFormError("");
    try {
      const idempotencyToken = globalThis.crypto?.randomUUID
        ? globalThis.crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
      await api.bookPhotography({
        audience,
        packageSlug: selectedPackage.slug,
        name: form.name,
        email: form.email,
        phone: form.phone,
        scheduledDate: form.scheduledDate,
        timeSlot: form.timeSlot,
        location: form.location,
        unitSize: form.unitSize,
        paymentOption: form.paymentOption,
        shareLocation: form.shareLocation,
        latitude: form.latitude,
        longitude: form.longitude,
        idempotencyToken,
      });
      setStatus("done");
    } catch (error) {
      setStatus("error");
      setFormError(error.message || "Your photography request could not be sent.");
    }
  };

  return (
    <main className="photography-page">
      <section className="photography-hero">
        <div className="photography-hero-inner">
          <h1 className="f-display">Photography</h1>
          <div className="photography-tabs" role="tablist" aria-label="Photography audience">
            <button type="button" role="tab" aria-selected={audience === "tourist"}
              className={audience === "tourist" ? "is-active" : ""}
              onClick={() => chooseAudience("tourist")}>
              Travellers
            </button>
            <button type="button" role="tab" aria-selected={audience === "host"}
              className={audience === "host" ? "is-active" : ""}
              onClick={() => chooseAudience("host")}>
              Property hosts
            </button>
          </div>
        </div>
      </section>

      <section className="photography-content">
        {audience === "tourist" && (
          <>
            <div className="photography-filter">
              <label htmlFor="photo-destination">Choose a destination</label>
              <select id="photo-destination" className="photo-field" value={destination}
                onChange={(event) => setDestination(event.target.value)}>
                <option value="">All coastal destinations</option>
                {DESTINATIONS.filter((item) => ["diani", "shanzu", "watamu"].includes(item.slug))
                  .map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            </div>
            <VibeFilters value={vibe} onChange={setVibe} />
          </>
        )}

        {audience === "host" ? (
          <section className="host-portfolio" aria-labelledby="host-portfolio-title">
            <h2 id="host-portfolio-title" className="sr-only">Airbnb photography gallery</h2>
            {portfolioLoading && <p className="photography-notice">Loading…</p>}
            {portfolioError && <p className="photography-error" role="alert">{portfolioError}</p>}
            {!portfolioLoading && !portfolioError && portfolio.length === 0 && (
              <p className="photography-notice">No photos yet.</p>
            )}
            <div className="host-portfolio-grid">
              {portfolio.map((photo) => (
                <article className="host-portfolio-card" key={photo.id}>
                  <button type="button" className="host-portfolio-image-button"
                    aria-label={`Open ${photo.alt || "property photo"}`}
                    onClick={() => openPortfolioPhoto(photo)}>
                    <img src={mediaUrl(photo.url)} alt={photo.alt || "Property photo"} loading="lazy" />
                  </button>
                </article>
              ))}
            </div>
            {loadError && <p className="photography-error" role="alert">{loadError}</p>}
            {packages.length > 0 && (
              <button type="button" className="host-book-button" disabled={loading}
                onClick={() => bookPackage(packages[0])}>
                <Plus size={18} aria-hidden="true" />Book now
              </button>
            )}
          </section>
        ) : (
          <>
            {loading && <p className="photography-notice">Loading photography packages…</p>}
            {loadError && <p className="photography-error" role="alert">{loadError}</p>}
            {!loading && !loadError && packages.length === 0 && (
              <p className="photography-notice">No packages are available for this selection yet.</p>
            )}
            <div className="photography-package-grid">
          {packages.map((item) => (
            <article key={item.id} className={`photography-package ${selectedPackage?.id === item.id ? "is-selected" : ""}`}>
              <button type="button" className="photography-package-open"
                aria-label={`View pictures and details for ${item.title}`}
                onClick={() => setViewingPackage(item)}>
                <div className="photography-preview-strip" aria-label={`${item.title} sample photographs`}>
                  {(item.sample_images || []).slice(0, 3).map((src, index) => (
                    <img key={`${item.id}-${src}`} src={src} alt={`${item.title} sample ${index + 1}`} loading="lazy" />
                  ))}
                  {(!item.sample_images || item.sample_images.length === 0) && (
                    <div className="photography-preview-fallback"><ImageIcon size={28} aria-hidden="true" /></div>
                  )}
                </div>
                <div className="photography-package-body">
                  <div className="photography-package-meta">
                    <span>{audience === "host" ? "Host package" : item.destination_slug || "Coastal session"}</span>
                    <span>{Number(item.duration_hours)} hours</span>
                  </div>
                  <h2 className="f-display">{item.title}</h2>
                  <p>{item.summary}</p>
                  <ul>
                    {(item.deliverables || []).map((deliverable) => <li key={deliverable}>{deliverable}</li>)}
                  </ul>
                  <div className="photography-package-bottom">
                    <strong>{currency(item.price_kes)}</strong>
                    <span className="photography-view-hint"><ImageIcon size={14} aria-hidden="true" /> View photos</span>
                  </div>
                </div>
              </button>
              <div className="photography-package-action">
                <button type="button" className="photo-select-button"
                  aria-pressed={selectedPackage?.id === item.id}
                  onClick={() => bookPackage(item)}>
                  Book +
                </button>
              </div>
            </article>
          ))}
            </div>
          </>
        )}

        {selectedPackage && (
          <section id="photography-request" className="photography-request" aria-labelledby="photography-request-title">
            {status === "done" ? (
              <div className="photography-success" role="status">
                <CheckCircle2 size={34} aria-hidden="true" />
                <h2 id="photography-request-title" className="f-display">Request received</h2>
                <p>We’ll confirm availability and details.</p>
                <button type="button" className="photo-text-button" onClick={() => setStatus("idle")}>Send another request</button>
              </div>
            ) : (
              <>
                <div className="photography-request-heading">
                  <h2 id="photography-request-title" className="f-display">
                    {audience === "host" ? "Book a shoot" : selectedPackage.title}
                  </h2>
                  {audience === "tourist" && <p>Choose a date and contact details.</p>}
                </div>
                <form className="photography-form" onSubmit={submit}>
                  <div className="photo-form-grid">
                    {audience === "host" && (
                      <label>Photography package
                        <select className="photo-field" required value={selectedPackage?.slug || ""}
                          onChange={(event) => {
                            const nextPackage = packages.find((item) => item.slug === event.target.value);
                            if (nextPackage) choosePackage(nextPackage);
                          }}>
                          {packages.map((item) => <option key={item.slug} value={item.slug}>
                            {item.title} · {currency(item.price_kes)}
                          </option>)}
                        </select>
                      </label>
                    )}
                    <label>Full name
                      <input className="photo-field" autoComplete="name" required maxLength={180}
                        value={form.name} onChange={(event) => update("name", event.target.value)} />
                    </label>
                    <label>Email <span>(optional)</span>
                      <input className="photo-field" type="email" autoComplete="email" maxLength={254}
                        value={form.email} onChange={(event) => update("email", event.target.value)} />
                    </label>
                    {audience === "host" && (
                      <>
                        <label>Property location
                          <input className="photo-field" required maxLength={500}
                            placeholder="Town, neighbourhood or address"
                            value={form.location} onChange={(event) => update("location", event.target.value)} />
                        </label>
                        <label>Unit size
                          <input className="photo-field" required maxLength={80}
                            placeholder="e.g. 2-bedroom apartment"
                            value={form.unitSize} onChange={(event) => update("unitSize", event.target.value)} />
                        </label>
                      </>
                    )}
                    <label>Preferred date
                      <input className="photo-field" type="date" required min={today}
                        value={form.scheduledDate} onChange={(event) => update("scheduledDate", event.target.value)} />
                    </label>
                    <label>Preferred time
                      <select className="photo-field" required value={form.timeSlot}
                        onChange={(event) => update("timeSlot", event.target.value)}>
                        {(selectedPackage.time_slots || []).map((slot) => <option key={slot} value={slot}>{slot}</option>)}
                      </select>
                    </label>
                    <div className="photo-form-phone">
                      <PhoneField id="photography-phone" label="Phone number" value={form.phone} required
                        error={formError.includes("phone") || formError.includes("country code") ? formError : ""}
                        onChange={(value) => update("phone", value)} />
                    </div>
                  </div>

                  <div className="photo-location-control">
                    <div>
                      <strong><MapPin size={16} aria-hidden="true" /> Location pin (optional)</strong>
                      <p>Optional shoot location.</p>
                    </div>
                    <button type="button" className="photo-location-button"
                      onClick={() => requestLocation(setForm, setLocationError)}>
                      <Navigation size={15} aria-hidden="true" />
                      {form.shareLocation ? "Location shared" : "Share my location"}
                    </button>
                  </div>
                  {locationError && <p className="photo-inline-error" role="status">{locationError}</p>}
                  {form.shareLocation && (
                    <button type="button" className="photo-text-button" onClick={() => setForm((current) => ({
                      ...current, shareLocation: false, latitude: null, longitude: null,
                    }))}>Remove location pin</button>
                  )}

                  <div className="photo-payment">
                    <div>
                      <span>Package price</span><strong>{currency(selectedPackage.price_kes)}</strong>
                    </div>
                    <div className="photo-payment-choice">
                      <label><input type="radio" name="paymentOption" value="full"
                        checked={form.paymentOption === "full"}
                        onChange={() => update("paymentOption", "full")} /> Full payment</label>
                      <label><input type="radio" name="paymentOption" value="deposit"
                        checked={form.paymentOption === "deposit"}
                        onChange={() => update("paymentOption", "deposit")} /> 50% deposit</label>
                    </div>
                    <p>{form.paymentOption === "deposit"
                      ? `Deposit due: ${currency(depositAmount)} · balance due later: ${currency(Number(selectedPackage.price_kes) - depositAmount)}`
                      : `Full amount due: ${currency(selectedPackage.price_kes)}`}</p>
                  </div>
                  {formError && <p className="photography-error" role="alert">{formError}</p>}
                  <button type="submit" className="photo-submit" disabled={status === "saving"}>
                    {status === "saving" ? <><Loader2 size={17} className="spin" /> Sending…</> : "Send photography request"}
                  </button>
                </form>
              </>
            )}
          </section>
        )}
      </section>
      {viewingPhoto && (
        <div className="photography-photo-viewer-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setViewingPhoto(null);
        }}>
          <section className="photography-photo-viewer" role="dialog" aria-modal="true"
            aria-label="Photo viewer" tabIndex={-1} ref={photoViewerRef}>
            <button type="button" className="photography-viewer-close" aria-label="Close photo"
              onClick={() => setViewingPhoto(null)}><X size={20} aria-hidden="true" /></button>
            <figure>
              <img src={mediaUrl(viewingPhoto.url)} alt={viewingPhoto.alt || "Property photo"} />
              <div className="photo-stats">
                <span className="photo-view-count" aria-label={`${viewingPhoto.views} views`}>
                  <Eye size={14} aria-hidden="true" />
                  <span>{viewingPhoto.views}</span>
                </span>
                <button type="button" className={`photo-like-button${viewingPhoto.liked ? " is-liked" : ""}`}
                  aria-label={`${viewingPhoto.liked ? "Liked" : "Like"} photo, ${viewingPhoto.likes} likes`}
                  aria-pressed={viewingPhoto.liked}
                  disabled={viewingPhoto.liked || likingPhotoId !== ""}
                  onClick={() => likePhoto(viewingPhoto)}>
                  <Heart size={14} fill={viewingPhoto.liked ? "currentColor" : "none"} aria-hidden="true" />
                  <span>{viewingPhoto.likes}</span>
                </button>
              </div>
            </figure>
            {portfolioError && <p className="photography-error" role="alert">{portfolioError}</p>}
          </section>
        </div>
      )}
      {viewingPackage && (
        <div className="photography-viewer-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setViewingPackage(null);
        }}>
          <section className="photography-viewer" role="dialog" aria-modal="true"
            aria-labelledby="photography-viewer-title" tabIndex={-1} ref={packageViewerRef}>
            <header className="photography-viewer-header">
              <div>
                <h2 id="photography-viewer-title" className="f-display">{viewingPackage.title}</h2>
              </div>
              <button type="button" className="photography-viewer-close" aria-label="Close package details"
                onClick={() => setViewingPackage(null)}><X size={20} aria-hidden="true" /></button>
            </header>
            <p className="photography-viewer-summary">{viewingPackage.summary}</p>
            <div className="photography-viewer-gallery" aria-label={`${viewingPackage.title} photos`}>
              {(viewingPackage.sample_images || []).map((src, index) => (
                <figure key={`${viewingPackage.id}-${src}`}>
                  <img src={src} alt={`${viewingPackage.title} portfolio image ${index + 1}`} />
                  <figcaption>{index + 1} / {viewingPackage.sample_images.length}</figcaption>
                </figure>
              ))}
              {(!viewingPackage.sample_images || viewingPackage.sample_images.length === 0) && (
                <div className="photography-viewer-empty"><ImageIcon size={30} aria-hidden="true" />Photos coming soon</div>
              )}
            </div>
            <div className="photography-viewer-footer">
              <div>
                <span>{Number(viewingPackage.duration_hours)} hours</span>
                <strong>{currency(viewingPackage.price_kes)}</strong>
              </div>
              <button type="button" className="photo-submit" onClick={() => bookPackage(viewingPackage)}>
                Book +
              </button>
            </div>
          </section>
        </div>
      )}
      <footer className="photography-footer">
        <Camera size={16} aria-hidden="true" />
        <span className="photography-contact">+254 748 022 271</span>
      </footer>
    </main>
  );
}
