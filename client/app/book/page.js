"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { api, currency } from "../../lib/api.js";
import PhoneField from "../../components/PhoneField.jsx";
import { validatePhoneNumber } from "../../src/utils/phoneValidator.js";

const EMPTY_FORM = { propertyId: "", name: "", email: "", phone: "", checkIn: "", checkOut: "", guests: 1, message: "" };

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
  const [form, setForm] = useState({ ...EMPTY_FORM, propertyId: preselected });
  const [status, setStatus] = useState("idle");
  const [errors, setErrors] = useState({});

  useEffect(() => {
    api.getProperties().then(setProperties).catch(() => {});
  }, []);

  const update = (k, v) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (k === "phone") setErrors((current) => ({ ...current, phone: undefined, contact: undefined }));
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
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    setStatus("saving");
    try {
      await api.createBooking(form);
      setStatus("done");
      setForm(EMPTY_FORM);
    } catch (err) {
      if (err.body?.errors) setErrors(err.body.errors);
      setStatus("error");
    }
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

      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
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

        {status === "error" && !Object.keys(errors).length && (
          <p className="text-coral" style={{ fontSize: 14 }}>Something went wrong — please try again.</p>
        )}

        <button onClick={submit} disabled={status === "saving"} className="btn-ocean f-mono"
          style={{ width: "100%", fontSize: 12, textTransform: "uppercase", padding: "14px 0", borderRadius: 999, border: "none", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, cursor: "pointer" }}>
          {status === "saving" ? <><Loader2 size={15} className="spin" /> Sending…</> : "Send booking request"}
        </button>
      </div>
    </div>
  );
}
