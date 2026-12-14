"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Camera, CheckCircle2, Loader2, MapPin, Navigation } from "lucide-react";
import { api, currency } from "../../lib/api.js";
import PhoneField from "../../components/PhoneField.jsx";
import { validatePhoneNumber } from "../../src/utils/phoneValidator.js";

const EMPTY_FORM = {
  propertyId: "", name: "", email: "", phone: "", checkIn: "", checkOut: "",
  guests: 1, message: "", addPhotoshoot: false, photoshootDate: "",
  photoshootSlot: "", paymentOption: "full", shareShootLocation: false,
  latitude: null, longitude: null,
};

export default function Book() {
  return (
    <Suspense fallback={<div className="max-w-lg" style={{ paddingTop: 56 }}><p className="f-mono" style={{ fontSize: 13 }}>Loading…</p></div>}>
      <BookContent />
    </Suspense>
  );
}

function BookContent() {
  const searchParams = useSearchParams();
  const preselected = searchParams.get("property") || "";
  const [properties, setProperties] = useState([]);
  const [photoshootPackage, setPhotoshootPackage] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, propertyId: preselected });
  const [status, setStatus] = useState("idle");
  const [errors, setErrors] = useState({});
  const [locationError, setLocationError] = useState("");

  useEffect(() => {
    api.getProperties().then(setProperties).catch(() => {});
    api.getPhotographyPackages("tourist")
      .then((packages) => setPhotoshootPackage(packages.find((item) => item.slug === "personal-coastal-photoshoot") || null))
      .catch(() => setPhotoshootPackage(null));
  }, []);

  const update = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (k === "phone") setErrors((current) => ({ ...current, phone: undefined, contact: undefined }));
    if (k === "addPhotoshoot" && !v) {
      setForm((current) => ({
        ...current, addPhotoshoot: false, photoshootDate: "", photoshootSlot: "",
        shareShootLocation: false, latitude: null, longitude: null,
      }));
    }
  };

  const validate = () => {
    const e = {};
    if (!form.propertyId) e.propertyId = "Choose a property";
    if (!form.name.trim()) e.name = "Required";
    if (!form.email.trim() && !form.phone.trim()) e.contact = "Add an email or phone number";
    if (form.phone.trim()) {
      const phoneValidation = validatePhoneNumber(form.phone);
      if (!phoneValidation.isValid) e.phone = phoneValidation.error;
    }
    if (!form.checkIn) e.checkIn = "Required";
    if (!form.checkOut) e.checkOut = "Required";
    if (form.checkIn && form.checkOut && form.checkOut <= form.checkIn) e.checkOut = "Must be after check-in";
    if (form.addPhotoshoot && !photoshootPackage) e.addPhotoshoot = "The photoshoot add-on is unavailable right now";
    if (form.addPhotoshoot && (!form.photoshootDate || form.photoshootDate < form.checkIn || form.photoshootDate >= form.checkOut)) {
      e.photoshootDate = "Choose a shoot date during your stay";
    }
    if (form.addPhotoshoot && !form.photoshootSlot) e.photoshootSlot = "Choose a preferred light";
    if (form.paymentOption === "deposit" && totalKes <= 500) e.paymentOption = "Bookings of 500 KES or less require full payment";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    setStatus("saving");
    try {
      await api.createBooking({
        ...form,
        shareShootLocation: form.addPhotoshoot && form.shareShootLocation,
        latitude: form.addPhotoshoot && form.shareShootLocation ? form.latitude : null,
        longitude: form.addPhotoshoot && form.shareShootLocation ? form.longitude : null,
      });
      setStatus("done");
      setForm({ ...EMPTY_FORM, propertyId: preselected });
    } catch (err) {
      if (err.body?.errors) setErrors(err.body.errors);
      setStatus("error");
    }
  };

  const selectedProperty = properties.find((property) => property.id === form.propertyId);
  const stayNights = form.checkIn && form.checkOut && form.checkOut > form.checkIn
    ? (Date.parse(`${form.checkOut}T00:00:00Z`) - Date.parse(`${form.checkIn}T00:00:00Z`)) / 86400000
    : 0;
  const staySubtotal = selectedProperty ? Number(selectedProperty.price) * stayNights : 0;
  const photoshootFee = form.addPhotoshoot && photoshootPackage ? Math.round(Number(photoshootPackage.price_kes)) : 0;
  const totalKes = staySubtotal + photoshootFee;
  const amountDue = form.paymentOption === "deposit" ? Math.ceil(totalKes / 2) : totalKes;

  const shareLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("This browser does not support location sharing.");
      return;
    }
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setForm((current) => ({
        ...current, shareShootLocation: true,
        latitude: coords.latitude, longitude: coords.longitude,
      })),
      () => setLocationError("Location access was not available. You can continue without sharing it."),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

  if (status === "done") {
    return (
      <div className="max-w-md" style={{ paddingTop: 96, paddingBottom: 96, textAlign: "center" }}>
        <CheckCircle2 className="text-ocean" size={44} style={{ margin: "0 auto" }} />
        <h1 className="f-display text-ink" style={{ fontSize: 24, marginTop: 16 }}>Request sent</h1>
        <p className="text-ink-70" style={{ fontSize: 14, marginTop: 8 }}>We've logged your booking request. Our team will confirm availability and pricing with you directly.</p>
        <button onClick={() => setStatus("idle")} className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase", marginTop: 24, textDecoration: "underline", background: "none", border: "none", cursor: "pointer" }}>
          Submit another request
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-lg" style={{ paddingTop: 56, paddingBottom: 56 }}>
      <p className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase" }}>Booking Request</p>
      <h1 className="f-display text-ink" style={{ fontSize: 28, marginTop: 8 }}>Request to book</h1>
      <p className="text-ink-60" style={{ fontSize: 14, marginBottom: 28 }}>This sends a request — it doesn't charge you. We'll follow up to confirm.</p>

      <form onSubmit={(event) => { event.preventDefault(); submit(); }} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div>
          <label className="f-mono text-ink-70" style={{ fontSize: 11, textTransform: "uppercase" }}>Property</label>
          <select value={form.propertyId} onChange={(e) => update("propertyId", e.target.value)} className="field">
            <option value="">Select a property</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>{p.name} — {p.location} — {currency(p.price)}/night</option>
            ))}
          </select>
          {errors.propertyId && <p className="text-coral" style={{ fontSize: 12, marginTop: 4 }}>{errors.propertyId}</p>}
        </div>

        <div className="grid grid-2">
          <div>
            <label className="f-mono text-ink-70" style={{ fontSize: 11, textTransform: "uppercase" }}>Check-in</label>
            <input type="date" value={form.checkIn} onChange={(e) => update("checkIn", e.target.value)} className="field" />
            {errors.checkIn && <p className="text-coral" style={{ fontSize: 12, marginTop: 4 }}>{errors.checkIn}</p>}
          </div>
          <div>
            <label className="f-mono text-ink-70" style={{ fontSize: 11, textTransform: "uppercase" }}>Check-out</label>
            <input type="date" value={form.checkOut} onChange={(e) => update("checkOut", e.target.value)} className="field" />
            {errors.checkOut && <p className="text-coral" style={{ fontSize: 12, marginTop: 4 }}>{errors.checkOut}</p>}
          </div>
        </div>

        <section className="stay-photoshoot-card">
          <label className="stay-photoshoot-toggle">
            <input type="checkbox" checked={form.addPhotoshoot}
              onChange={(event) => update("addPhotoshoot", event.target.checked)} />
            <span className="stay-photoshoot-icon"><Camera size={19} aria-hidden="true" /></span>
            <span className="stay-photoshoot-copy">
              <strong>Add a Personal Coastal Photoshoot</strong>
              <span>{photoshootPackage
                ? `${Number(photoshootPackage.duration_hours)} hours · ${(photoshootPackage.deliverables || []).find((item) => /edited/i.test(item)) || "Edited coastal portraits"}`
                : "Optional golden-hour session and edited coastal portraits"}</span>
            </span>
            <span className="stay-photoshoot-price">
              {photoshootPackage ? currency(photoshootPackage.price_kes) : "Loading"}
            </span>
          </label>
          {errors.addPhotoshoot && <p className="photo-inline-error">{errors.addPhotoshoot}</p>}
          {form.addPhotoshoot && photoshootPackage && (
            <div className="stay-photoshoot-details">
              <div className="grid grid-2">
                <label>Preferred day
                  <input className="field" type="date" min={form.checkIn || undefined}
                    max={form.checkOut ? new Date(Date.parse(`${form.checkOut}T00:00:00Z`) - 86400000).toISOString().slice(0, 10) : undefined}
                    value={form.photoshootDate}
                    onChange={(event) => update("photoshootDate", event.target.value)} />
                  {errors.photoshootDate && <span className="photo-inline-error">{errors.photoshootDate}</span>}
                </label>
                <label>Preferred light
                  <select className="field" value={form.photoshootSlot}
                    onChange={(event) => update("photoshootSlot", event.target.value)}>
                    <option value="">Choose a time</option>
                    {photoshootPackage.time_slots.map((slot) => (
                      <option key={slot} value={slot}>{slot.includes("Morning") ? "Morning" : "Golden Hour"}</option>
                    ))}
                  </select>
                  {errors.photoshootSlot && <span className="photo-inline-error">{errors.photoshootSlot}</span>}
                </label>
              </div>
              <div className="photo-location-control">
                <div>
                  <strong><MapPin size={16} aria-hidden="true" /> Shoot location pin (optional)</strong>
                  <p>Share your browser location to help coordinate the meeting point.</p>
                </div>
                <button type="button" className="photo-location-button" onClick={shareLocation}>
                  <Navigation size={15} aria-hidden="true" />
                  {form.shareShootLocation ? "Location shared" : "Share location"}
                </button>
              </div>
              {locationError && <p className="photo-inline-error">{locationError}</p>}
              {form.shareShootLocation && (
                <button type="button" className="photo-text-button" onClick={() => setForm((current) => ({
                  ...current, shareShootLocation: false, latitude: null, longitude: null,
                }))}>Remove location pin</button>
              )}
            </div>
          )}
        </section>

        <div>
          <label className="f-mono text-ink-70" style={{ fontSize: 11, textTransform: "uppercase" }}>Guests</label>
          <input type="number" min={1} value={form.guests} onChange={(e) => update("guests", Number(e.target.value))} className="field" />
        </div>

        <div>
          <label className="f-mono text-ink-70" style={{ fontSize: 11, textTransform: "uppercase" }}>Full name</label>
          <input value={form.name} onChange={(e) => update("name", e.target.value)} className="field" />
          {errors.name && <p className="text-coral" style={{ fontSize: 12, marginTop: 4 }}>{errors.name}</p>}
        </div>

        <div className="grid grid-2">
          <div>
            <label className="f-mono text-ink-70" style={{ fontSize: 11, textTransform: "uppercase" }}>Email</label>
            <input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} className="field" />
          </div>
          <div>
            <PhoneField id="booking-phone" label="Phone" value={form.phone} error={errors.phone}
              onChange={(value) => update("phone", value)} />
          </div>
        </div>
        {errors.contact && <p className="text-coral" style={{ fontSize: 13, marginTop: -12 }}>{errors.contact}</p>}

        <div>
          <label className="f-mono text-ink-70" style={{ fontSize: 11, textTransform: "uppercase" }}>Message (optional)</label>
          <textarea rows={3} value={form.message} onChange={(e) => update("message", e.target.value)} className="field" />
        </div>

        <section className="stay-checkout-total" aria-live="polite">
          <div><span>Stay subtotal{stayNights ? ` · ${stayNights} night${stayNights === 1 ? "" : "s"}` : ""}</span><strong>{currency(staySubtotal)}</strong></div>
          {form.addPhotoshoot && <div><span>Personal coastal photoshoot</span><strong>{currency(photoshootFee)}</strong></div>}
          <div className="stay-checkout-grand"><span>Total</span><strong>{currency(totalKes)}</strong></div>
          <div className="photo-payment-choice">
            <label><input type="radio" name="stayPaymentOption" value="full"
              checked={form.paymentOption === "full"}
              onChange={() => update("paymentOption", "full")} /> 100% full payment</label>
            <label><input type="radio" name="stayPaymentOption" value="deposit"
              checked={form.paymentOption === "deposit"} disabled={totalKes <= 500}
              onChange={() => update("paymentOption", "deposit")} /> 50% deposit</label>
          </div>
          <p>{totalKes <= 500 && totalKes > 0
            ? "Bookings of 500 KES or less require full payment."
            : `${form.paymentOption === "deposit" ? "Deposit" : "Due now"}: ${currency(amountDue)}${form.paymentOption === "deposit" ? ` · balance: ${currency(totalKes - amountDue)}` : ""}`}</p>
          {errors.paymentOption && <span className="photo-inline-error">{errors.paymentOption}</span>}
        </section>

        {status === "error" && !Object.keys(errors).length && (
          <p className="text-coral" style={{ fontSize: 14 }}>Something went wrong — please try again.</p>
        )}

        <button type="submit" disabled={status === "saving"} className="btn-ocean f-mono"
          style={{ width: "100%", fontSize: 12, textTransform: "uppercase", padding: "14px 0", borderRadius: 999, border: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer" }}>
          {status === "saving" ? <><Loader2 size={15} className="spin" /> Sending…</> : "Send booking request"}
        </button>
      </form>
    </div>
  );
}
