"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Check, Clock3, Compass, MapPin, Phone, Route, Users } from "lucide-react";
import { api, currency, mediaUrl } from "../lib/api.js";
import PhoneField from "./PhoneField.jsx";
import { validatePhoneNumber } from "../src/utils/phoneValidator.js";

function tomorrowLocal() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function getBrowserLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("This browser does not support location sharing."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      }),
      (error) => reject(new Error(error.message || "Could not read your location.")),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    );
  });
}

function makeIdempotencyToken() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  if (window.crypto?.getRandomValues) {
    return Array.from(window.crypto.getRandomValues(new Uint8Array(24)))
      .map((value) => value.toString(16).padStart(2, "0"))
      .join("");
  }
  throw new Error("Secure booking submission is unavailable in this browser.");
}

export default function ExperienceDetails({ slug }) {
  const [experience, setExperience] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scheduledDate, setScheduledDate] = useState(tomorrowLocal);
  const [timeSlots, setTimeSlots] = useState([]);
  const [timeSlot, setTimeSlot] = useState("");
  const [guestCount, setGuestCount] = useState(1);
  const [pickupRequested, setPickupRequested] = useState(false);
  const [shareGuestLocation, setShareGuestLocation] = useState(false);
  const [paymentOption, setPaymentOption] = useState("full");
  const [guest, setGuest] = useState({ name: "", email: "", phone: "" });
  const [submitting, setSubmitting] = useState(false);
  const [locationPending, setLocationPending] = useState(false);
  const [location, setLocation] = useState(null);
  const [bookingError, setBookingError] = useState("");
  const [bookingResult, setBookingResult] = useState(null);
  const idempotencyToken = useRef("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api.getExperience(slug, scheduledDate)
      .then((item) => {
        if (!active) return;
        setExperience(item);
        const slots = item.available_time_slots || [];
        setTimeSlots(slots);
        setTimeSlot((current) => slots.some((slot) => slot.time_slot === current) ? current : "");
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || "Could not load this experience.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [slug, scheduledDate]);

  useEffect(() => {
    if (!experience?.pickup_available) setPickupRequested(false);
  }, [experience]);

  const totalKes = useMemo(() => Math.round(Number(experience?.price_per_person_kes || 0) * guestCount), [
    experience?.price_per_person_kes,
    guestCount,
  ]);
  const amountDueKes = paymentOption === "deposit" ? Math.ceil(totalKes / 2) : totalKes;
  const eligibleSlots = timeSlots.filter((slot) => Number(slot.remaining_capacity) >= guestCount);

  useEffect(() => {
    if (totalKes <= 500) setPaymentOption("full");
  }, [totalKes]);

  useEffect(() => {
    const selected = timeSlots.find((slot) => slot.time_slot === timeSlot);
    if (selected && Number(selected.remaining_capacity) < guestCount) setTimeSlot("");
  }, [timeSlots, timeSlot, guestCount]);

  const captureLocation = async () => {
    setBookingError("");
    setLocationPending(true);
    try {
      setLocation(await getBrowserLocation());
    } catch (requestError) {
      setBookingError(requestError.message);
    } finally {
      setLocationPending(false);
    }
  };

  const submitBooking = async (event) => {
    event.preventDefault();
    setBookingError("");
    const phoneValidation = validatePhoneNumber(guest.phone);
    if (!phoneValidation.isValid) {
      setBookingError(phoneValidation.error);
      return;
    }
    let bookingLocation = location;
    if (!timeSlot) {
      setBookingError("Choose a time slot with enough remaining places.");
      return;
    }
    const locationRequired = pickupRequested || shareGuestLocation;
    if (locationRequired && !bookingLocation) {
      setLocationPending(true);
      try {
        bookingLocation = await getBrowserLocation();
        setLocation(bookingLocation);
      } catch (requestError) {
        setBookingError(requestError.message);
        setLocationPending(false);
        return;
      }
      setLocationPending(false);
    }

    setSubmitting(true);
    try {
      if (!idempotencyToken.current) idempotencyToken.current = makeIdempotencyToken();
      const result = await api.createBooking({
        itemType: "experience",
        experienceSlug: slug,
        scheduledDate,
        timeSlot,
        guestCount,
        pickupRequested,
        shareGuestLocation,
        ...(locationRequired && bookingLocation
          ? { latitude: bookingLocation.latitude, longitude: bookingLocation.longitude }
          : {}),
        paymentOption,
        idempotencyToken: idempotencyToken.current,
        name: guest.name,
        email: guest.email,
        phone: guest.phone,
      });
      setBookingResult(result);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (requestError) {
      setBookingError(requestError.message || "Could not submit this booking request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-5" style={{ paddingTop: 40, paddingBottom: 60 }}>
      <Link href="/experiences" className="f-mono text-ocean"
        style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 10, textTransform: "uppercase", marginBottom: 20, textDecoration: "none" }}>
        <ArrowLeft size={15} />Back to experiences
      </Link>
      {loading && <p className="f-mono" role="status" style={{ fontSize: 13 }}>Loading experience…</p>}
      {error && <p className="text-coral" role="alert">{error}</p>}

      {bookingResult && (
        <section className="card" role="status" style={{ padding: 22, marginBottom: 22, borderColor: "var(--royal)" }}>
          <h2 className="f-display text-ink" style={{ display: "flex", alignItems: "center", gap: 9, margin: "0 0 8px", fontSize: 22 }}>
            <Check size={21} /> Booking request received
          </h2>
          <p className="text-ink-70" style={{ fontSize: 14, lineHeight: 1.6 }}>
            Request {bookingResult.booking?.id} is awaiting admin review. The team will confirm your booking and verify the payment received.
          </p>
          <p className="f-mono text-ocean" style={{ fontSize: 11, marginBottom: 0 }}>
            Payment prompt: {bookingResult.payment?.prompt_status || "not configured"}
            {bookingResult.payment?.amount_due_kes
              ? ` · KES ${Number(bookingResult.payment.amount_due_kes).toLocaleString()}`
              : ""}
          </p>
          {bookingResult.payment?.prompt_status === "failed" && (
            <p className="text-coral" style={{ fontSize: 13 }}>
              Your request is saved, but the phone payment prompt could not be sent. Please contact the team to arrange payment.
            </p>
          )}
        </section>
      )}

      {experience && (
        <>
          <div className="grid grid-2" style={{ gap: 24, alignItems: "start" }}>
            <article>
              {experience.hero_image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaUrl(experience.hero_image_url)} alt={experience.title}
                  style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 10, marginBottom: 20 }} />
              ) : (
                <div className="tone-blue" style={{ display: "grid", placeItems: "center", aspectRatio: "16 / 9", borderRadius: 10, marginBottom: 20 }}>
                  <Compass size={48} aria-hidden="true" />
                </div>
              )}
              <span className="pill pill-royal">{experience.category}</span>
              <h1 className="f-display text-ink" style={{ fontSize: 34, margin: "12px 0 8px" }}>{experience.title}</h1>
              {experience.destination && (
                <Link href={`/experiences?destination=${encodeURIComponent(experience.destination.slug)}`}
                  className="f-mono text-ocean" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, textDecoration: "none", textTransform: "uppercase" }}>
                  <MapPin size={14} />{experience.destination.name} · {experience.destination.region_tag}
                </Link>
              )}
              <p className="text-ink-70" style={{ fontSize: 15, lineHeight: 1.7 }}>{experience.summary}</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 18, margin: "18px 0" }}>
                <span className="f-mono text-ink-60" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11 }}>
                  <Clock3 size={15} />{experience.duration_hours} hours
                </span>
                <span className="f-mono text-ink-60" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11 }}>
                  <Users size={15} />Up to {experience.max_guests} guests
                </span>
                <span className="f-mono text-ink-60" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11 }}>
                  <Phone size={15} />{experience.guide_contact}
                </span>
              </div>
              <section className="card" style={{ padding: 18, marginTop: 18 }}>
                <h2 className="f-display text-ink" style={{ fontSize: 20, margin: "0 0 10px" }}>What’s included</h2>
                <ul style={{ display: "grid", gap: 7, paddingLeft: 20, margin: 0 }}>
                  {experience.included_items.map((item) => <li className="text-ink-70" style={{ fontSize: 14 }} key={item}>{item}</li>)}
                </ul>
              </section>
              <section style={{ marginTop: 18 }}>
                <p className="f-mono text-ocean" style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 10, textTransform: "uppercase" }}>
                  <Route size={14} /> Meeting point
                </p>
                <p className="text-ink-70" style={{ fontSize: 14 }}>{experience.meeting_point}</p>
                {experience.what_to_bring && <p className="text-ink-70" style={{ fontSize: 14 }}><strong>Bring:</strong> {experience.what_to_bring}</p>}
              </section>
            </article>

            <aside className="card" style={{ padding: 22, position: "sticky", top: 20 }}>
              <p className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", marginTop: 0 }}>Reserve your place</p>
              <p className="f-display text-ink" style={{ fontSize: 25, margin: "4px 0 18px" }}>
                {currency(experience.price_per_person_kes)} <span className="f-mono text-ink-60" style={{ fontSize: 10 }}>/ PERSON</span>
              </p>

              {bookingResult ? (
                <p className="text-ink-60" style={{ fontSize: 13 }}>Your request has been submitted. The booking form is locked to prevent duplicate requests.</p>
              ) : (
                <form onSubmit={submitBooking} style={{ display: "grid", gap: 12 }}>
                  <label className="f-mono text-ink-60" htmlFor="experience-date" style={{ fontSize: 10, textTransform: "uppercase" }}>
                    <CalendarDays size={13} style={{ verticalAlign: "-3px", marginRight: 5 }} />Date
                  </label>
                  <input id="experience-date" type="date" className="field" min={tomorrowLocal()} value={scheduledDate}
                    onChange={(event) => { setScheduledDate(event.target.value); setTimeSlot(""); }} required />

                  <label className="f-mono text-ink-60" htmlFor="experience-time" style={{ fontSize: 10, textTransform: "uppercase" }}>Time slot</label>
                  <select id="experience-time" className="field" value={timeSlot}
                    onChange={(event) => setTimeSlot(event.target.value)} required>
                    <option value="">Choose a time</option>
                    {timeSlots.map((slot) => (
                      <option key={slot.time_slot} value={slot.time_slot}
                        disabled={Number(slot.remaining_capacity) < guestCount}>
                        {slot.time_slot} · {Number(slot.remaining_capacity)} places left
                      </option>
                    ))}
                  </select>

                  <label className="f-mono text-ink-60" htmlFor="experience-guests" style={{ fontSize: 10, textTransform: "uppercase" }}>Guests</label>
                  <input id="experience-guests" type="number" className="field" min="1"
                    max={Math.min(30, experience.max_guests)} value={guestCount}
                    onChange={(event) => setGuestCount(Number(event.target.value))} required />
                  {experience.pickup_available && (
                    <div className="card" style={{ padding: 12 }}>
                      <label style={{ display: "flex", alignItems: "flex-start", gap: 9, fontSize: 13 }}>
                        <input type="checkbox" checked={pickupRequested}
                          onChange={(event) => {
                            setPickupRequested(event.target.checked);
                            if (!event.target.checked && !shareGuestLocation) setLocation(null);
                          }} />
                        <span><strong>Request pickup</strong><br /><span className="text-ink-60">Share your browser location so the local team can coordinate pickup.</span></span>
                      </label>
                    </div>
                  )}
                  {!pickupRequested && (
                    <label className="card" style={{ display: "flex", alignItems: "flex-start", gap: 9, padding: 12, fontSize: 13 }}>
                      <input type="checkbox" checked={shareGuestLocation}
                        onChange={(event) => {
                          setShareGuestLocation(event.target.checked);
                          if (!event.target.checked && !pickupRequested) setLocation(null);
                        }} />
                      <span><strong>Share my current location</strong><br />
                        <span className="text-ink-60">Optional: include your browser location with this booking request.</span>
                      </span>
                    </label>
                  )}
                  {(pickupRequested || shareGuestLocation) && (
                    <button type="button" className="btn-paper f-mono" onClick={captureLocation} disabled={locationPending}
                      style={{ justifySelf: "start", border: "1px solid var(--ice-2)", borderRadius: 999, padding: "8px 12px", fontSize: 10 }}>
                      {locationPending ? "Getting location…" : location ? "Location captured" : "Capture browser location"}
                    </button>
                  )}

                  <fieldset style={{ border: "1px solid var(--ice-2)", borderRadius: 8, padding: 12 }}>
                    <legend className="f-mono text-ink-60" style={{ fontSize: 10, textTransform: "uppercase" }}>Payment</legend>
                    {totalKes <= 500 ? (
                      <p className="text-ink-70" style={{ fontSize: 13, margin: 0 }}>Bookings of KES 500 or less require full payment.</p>
                    ) : (
                      <div style={{ display: "grid", gap: 8 }}>
                        <label style={{ fontSize: 13 }}><input type="radio" name="payment-option" value="deposit"
                          checked={paymentOption === "deposit"} onChange={() => setPaymentOption("deposit")} /> 50% deposit · {currency(Math.ceil(totalKes / 2))}</label>
                        <label style={{ fontSize: 13 }}><input type="radio" name="payment-option" value="full"
                          checked={paymentOption === "full"} onChange={() => setPaymentOption("full")} /> Full payment · {currency(totalKes)}</label>
                      </div>
                    )}
                  </fieldset>

                  <label className="f-mono text-ink-60" htmlFor="experience-name" style={{ fontSize: 10, textTransform: "uppercase" }}>Your name</label>
                  <input id="experience-name" className="field" maxLength={180} value={guest.name}
                    onChange={(event) => setGuest({ ...guest, name: event.target.value })} required />
                  <label className="f-mono text-ink-60" htmlFor="experience-email" style={{ fontSize: 10, textTransform: "uppercase" }}>Email for confirmation</label>
                  <input id="experience-email" type="email" className="field" maxLength={254} value={guest.email}
                    onChange={(event) => setGuest({ ...guest, email: event.target.value })} required />
                  <PhoneField id="experience-phone" label="Phone for payment prompt" value={guest.phone} required
                    onChange={(value) => { setGuest({ ...guest, phone: value }); setBookingError(""); }} />

                  <div className="card" style={{ padding: 12 }}>
                    <p className="f-mono text-ink-60" style={{ fontSize: 10, margin: 0 }}>TOTAL · {guestCount} GUEST{guestCount === 1 ? "" : "S"}</p>
                    <p className="f-display text-ink" style={{ fontSize: 22, margin: "4px 0" }}>{currency(totalKes)}</p>
                    <p className="f-mono text-ocean" style={{ fontSize: 10, margin: 0 }}>PAYMENT PROMPT · {currency(amountDueKes)}</p>
                  </div>
                  {bookingError && <p className="text-coral" role="alert" style={{ fontSize: 13, margin: 0 }}>{bookingError}</p>}
                  <button type="submit" className="btn-ocean f-mono" disabled={submitting || locationPending || eligibleSlots.length === 0}
                    style={{ minHeight: 48, borderRadius: 999, fontSize: 11, textTransform: "uppercase" }}>
                    {submitting ? "Sending request…" : locationPending ? "Waiting for location…" : "Request to book"}
                  </button>
                  <p className="text-ink-60" style={{ fontSize: 11, lineHeight: 1.5, margin: 0 }}>
                    Your place is not confirmed until the booking is reviewed and the guide verifies availability.
                  </p>
                </form>
              )}
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
