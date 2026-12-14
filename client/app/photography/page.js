"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Navigation,
} from "lucide-react";
import PhoneField from "../../components/PhoneField.jsx";
import { api, currency } from "../../lib/api.js";
import { DESTINATIONS } from "../../lib/destinations.js";

const today = new Date().toISOString().slice(0, 10);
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
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [status, setStatus] = useState("idle");
  const [formError, setFormError] = useState("");
  const [locationError, setLocationError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    api.getPhotographyPackages(audience, audience === "tourist" ? destination : "")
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
  }, [audience, destination]);

  const depositAmount = useMemo(() => {
    if (!selectedPackage) return 0;
    return Math.ceil(Number(selectedPackage.price_kes) / 2);
  }, [selectedPackage]);

  const chooseAudience = (nextAudience) => {
    setAudience(nextAudience);
    setDestination("");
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
          <p className="photography-eyebrow"><Camera size={15} aria-hidden="true" /> Vibrantcalmness Photography</p>
          <h1 className="f-display">Coastal stories, beautifully seen.</h1>
          <p>Thoughtful golden-hour portraits for travellers, and crisp, considered listing imagery for coastal hosts.</p>
          <div className="photography-tabs" role="tablist" aria-label="Photography audience">
            <button type="button" role="tab" aria-selected={audience === "tourist"}
              className={audience === "tourist" ? "is-active" : ""}
              onClick={() => chooseAudience("tourist")}>
              For Travellers &amp; Tourists
            </button>
            <button type="button" role="tab" aria-selected={audience === "host"}
              className={audience === "host" ? "is-active" : ""}
              onClick={() => chooseAudience("host")}>
              For Airbnb &amp; Villa Hosts
            </button>
          </div>
        </div>
      </section>

      <section className="photography-content">
        {audience === "host" && (
          <section className="host-visuals" aria-labelledby="host-visuals-title">
            <div className="host-visuals-copy">
              <p className="photography-eyebrow">For coastal stays</p>
              <h2 id="host-visuals-title" className="f-display">Upgrade Your Listing Visuals</h2>
              <p>Show guests how your property feels to stay in, from the first daylight frame to the last light over the coast.</p>
            </div>
            <div className="before-after" aria-label="Before and after listing photography comparison">
              <figure>
                <img src="https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1000&q=85" alt="Soft, natural daylight in a coastal apartment interior" />
                <figcaption><span>Before</span><strong>Everyday phone photo</strong></figcaption>
              </figure>
              <figure>
                <img src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1000&q=85" alt="Bright, professionally composed apartment listing interior" />
                <figcaption><span>After</span><strong>Editorial listing imagery</strong></figcaption>
              </figure>
            </div>
          </section>
        )}

        {audience === "tourist" && (
          <div className="photography-filter">
            <label htmlFor="photo-destination">Choose a destination</label>
            <select id="photo-destination" className="photo-field" value={destination}
              onChange={(event) => setDestination(event.target.value)}>
              <option value="">All coastal destinations</option>
              {DESTINATIONS.filter((item) => ["diani", "shanzu", "watamu"].includes(item.slug))
                .map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
            </select>
          </div>
        )}

        {loading && <p className="photography-notice">Loading photography packages…</p>}
        {loadError && <p className="photography-error" role="alert">{loadError}</p>}
        {!loading && !loadError && packages.length === 0 && (
          <p className="photography-notice">No packages are available for this selection yet.</p>
        )}

        <div className="photography-package-grid">
          {packages.map((item) => (
            <article key={item.id} className={`photography-package ${selectedPackage?.id === item.id ? "is-selected" : ""}`}>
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
                  <button type="button" className="photo-select-button"
                    aria-pressed={selectedPackage?.id === item.id}
                    onClick={() => choosePackage(item)}>
                    {selectedPackage?.id === item.id ? "Selected" : audience === "host" ? "Request this shoot" : "Choose this shoot"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>

        {selectedPackage && (
          <section className="photography-request" aria-labelledby="photography-request-title">
            {status === "done" ? (
              <div className="photography-success" role="status">
                <CheckCircle2 size={34} aria-hidden="true" />
                <h2 id="photography-request-title" className="f-display">Request received</h2>
                <p>Our coastal photography team will contact you to confirm availability and the shoot details.</p>
                <button type="button" className="photo-text-button" onClick={() => setStatus("idle")}>Send another request</button>
              </div>
            ) : (
              <>
                <div className="photography-request-heading">
                  <p className="photography-eyebrow">{audience === "host" ? "Property shoot inquiry" : "Reserve a coastal session"}</p>
                  <h2 id="photography-request-title" className="f-display">
                    {audience === "host" ? "Request a Property Shoot" : selectedPackage.title}
                  </h2>
                  <p>{audience === "host"
                    ? `${selectedPackage.title}. Tell us about your listing and preferred timing. We’ll confirm access and the final shoot plan with you.`
                    : "Choose a date and light, then share your contact details. We’ll confirm the meeting point with you."}</p>
                </div>
                <form className="photography-form" onSubmit={submit}>
                  <div className="photo-form-grid">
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
                      <p>Share your browser location to help coordinate the shoot meeting point.</p>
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
      <footer className="photography-footer">
        <Camera size={16} aria-hidden="true" />
        <span>Coastal sessions and property shoots, coordinated by Vibrantcalmness.</span>
        <span className="photography-contact">Photographer: +254 748 022 271</span>
      </footer>
    </main>
  );
}
