"use client";

import { useState } from "react";
import Link from "next/link";
import { Trash2, ShoppingCart, MapPin, CalendarRange, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { currency } from "../../lib/api.js";
import { useCart } from "../../lib/cartContext.jsx";
import LockTimer from "../../components/LockTimer.jsx";
import PhoneField from "../../components/PhoneField.jsx";
import { validatePhoneNumber } from "../../src/utils/phoneValidator.js";

const EMPTY_BUYER = { name: "", email: "", phone: "", message: "" };

export default function Cart() {
  const {
    items, removeFromCart, updateGuests, clearCart,
    lockStatus, remainingSeconds, conflicts,
    ensureLocked, checkout, checkoutState, subtotal, paymentOption, amountDue,
  } = useCart();

  const [buyer, setBuyer] = useState({ ...EMPTY_BUYER });
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [checkoutError, setCheckoutError] = useState(null);

  const update = (k, v) => {
    setBuyer((b) => ({ ...b, [k]: v }));
    if (k === "phone") setErrors((current) => ({ ...current, phone: undefined, contact: undefined }));
  };

  const validate = () => {
    const e = {};
    if (!buyer.name.trim()) e.name = "Required";
    if (!buyer.email.trim() && !buyer.phone.trim()) e.contact = "Add an email or phone";
    if (buyer.phone.trim()) {
      const phoneValidation = validatePhoneNumber(buyer.phone);
      if (!phoneValidation.isValid) e.phone = phoneValidation.error;
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    if (lockStatus !== "locked") {
      setCheckoutError("Inventory isn't reserved. Press “Reserve inventory” first.");
      return;
    }
    setCheckoutError(null);
    try {
      const resp = await checkout(buyer);
      setResult(resp);
    } catch (e) {
      setCheckoutError(e.status === 409 ? e.message : "Checkout failed — please try again.");
    }
  };

  // Success screen -----------------------------------------------------------
  if (checkoutState === "done" && result) {
    return (
      <div className="max-w-md" style={{ paddingTop: 96, paddingBottom: 96, textAlign: "center" }}>
        <CheckCircle2 className="text-ocean" size={44} style={{ margin: "0 auto" }} />
        <h1 className="f-display text-ink" style={{ fontSize: 24, marginTop: 16 }}>Booking confirmed</h1>
        <p className="text-ink-70" style={{ fontSize: 14, marginTop: 8 }}>
          Ref <b className="f-mono">{result.booking?.id?.slice(0, 8)}</b> · {currency(result.grossTotal)}.
        </p>
        <div style={{ marginTop: 24 }}>
          <Link href="/search" className="btn-ocean f-mono" style={{ fontSize: 11, textTransform: "uppercase", padding: "12px 20px", borderRadius: 999, textDecoration: "none" }}>
            Back to search
          </Link>
        </div>
      </div>
    );
  }

  // Empty state --------------------------------------------------------------
  if (items.length === 0) {
    return (
      <div className="max-w-md" style={{ paddingTop: 96, paddingBottom: 96, textAlign: "center" }}>
        <ShoppingCart className="text-ocean" size={40} style={{ margin: "0 auto" }} />
        <h1 className="f-display text-ink" style={{ fontSize: 24, marginTop: 12 }}>Your cart is empty</h1>
        <Link href="/search" className="btn-ocean f-mono" style={{ display: "inline-block", marginTop: 20, fontSize: 11, textTransform: "uppercase", padding: "12px 20px", borderRadius: 999, textDecoration: "none" }}>
          Browse stays &amp; tours
        </Link>
      </div>
    );
  }
return (
    <div className="max-w-5" style={{ paddingTop: 56, paddingBottom: 56 }}>
      <h1 className="f-display text-ink" style={{ fontSize: 30, marginTop: 8 }}>Cart ({items.length})</h1>

      <LockTimer
        status={lockStatus}
        remainingSeconds={remainingSeconds}
        conflicts={conflicts}
        onRefresh={ensureLocked}
      />

      <div className="grid" style={{ gridTemplateColumns: "1.5fr 1fr", gap: 24, alignItems: "start" }}>
        {/* Left column — items */}
        <div className="grid" style={{ gap: 14 }}>
          {items.map((i) => {
            const lineTotal = i.itemType === "property"
              ? i.price * i.nights
              : i.itemType === "photography" ? i.price : i.price * i.guests;
            return (
              <div key={i.uid || `${i.itemType}-${i.itemId}`} className="card" style={{ padding: 18 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                      <span className="pill">{i.type}</span>
                      {i.itemType === "experience" && <span className="pill">Local experience</span>}
                      {i.itemType === "photography" && <span className="pill">Photography session</span>}
                      <span className="f-mono text-ocean" style={{ fontSize: 10, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 3 }}>
                        <MapPin size={11} /> {i.location}
                      </span>
                    </div>
                    <h3 className="f-display text-ink" style={{ fontSize: 17, margin: 0 }}>{i.name}</h3>
                    <p className="f-mono text-ink-60" style={{ fontSize: 11, marginTop: 6, display: "flex", alignItems: "center", gap: 4 }}>
                      <CalendarRange size={12} /> {i.dateFrom} → {i.dateTo}
                      {i.itemType === "property" ? ` · ${i.nights} night${i.nights > 1 ? "s" : ""}` : ""}
                      {i.timeSlot ? ` · ${i.timeSlot}` : ""}
                    </p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <p className="f-mono text-ink" style={{ fontSize: 14, marginBottom: 6 }}>{currency(lineTotal)}</p>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <label className="f-mono text-ink-50" style={{ fontSize: 10, textTransform: "uppercase" }}>Guests</label>
                      <input
                        type="number" min={1} max={20}
                        value={i.guests}
                        onChange={(e) => updateGuests(i.uid, Math.max(1, Number(e.target.value)))}
                        style={{ width: 58, border: "1px solid var(--sand-2)", borderRadius: 4, padding: "4px 6px", font: "inherit", fontSize: 13 }}
                      />
                    </div>
                    <button
                      onClick={() => removeFromCart(i.uid)}
                      className="f-mono text-coral"
                      style={{ marginTop: 10, fontSize: 10, textTransform: "uppercase", background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, marginLeft: "auto" }}
                    >
                      <Trash2 size={11} /> Remove
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <Link href="/search" className="f-mono text-ocean" style={{ fontSize: 11, textTransform: "uppercase", textDecoration: "none" }}>
              + Add more
            </Link>
            <button onClick={clearCart} className="f-mono text-coral" style={{ fontSize: 11, textTransform: "uppercase", background: "none", border: "none", cursor: "pointer" }}>
              Clear cart
            </button>
          </div>
        </div>
{/* Right column — summary + checkout */}
        <div className="card" style={{ padding: 20 }}>
          <h3 className="f-display text-ink" style={{ fontSize: 18, margin: "0 0 12px" }}>Total</h3>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px dashed var(--sand-2)" }}>
            <span className="text-ink-70" style={{ fontSize: 14 }}>Items</span>
            <span className="f-mono text-ink" style={{ fontSize: 14 }}>{items.length}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px dashed var(--sand-2)" }}>
            <span className="text-ink-70" style={{ fontSize: 14 }}>Subtotal</span>
            <span className="f-mono text-ink" style={{ fontSize: 15 }}>{currency(subtotal)}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px dashed var(--sand-2)" }}>
            <span className="text-ink-70" style={{ fontSize: 14 }}>Platform fee</span>
            <span className="f-mono text-gold" style={{ fontSize: 14 }}>15%</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 0 14px" }}>
            <span className="f-display text-ink" style={{ fontSize: 16 }}>You pay</span>
            <span className="f-display text-ink" style={{ fontSize: 17 }}>{currency(subtotal)}</span>
          </div>
          <div className="cart-payment-rule">
            <span>{paymentOption === "full" ? "Full payment amount" : "50% deposit amount"}</span>
            <strong>{currency(amountDue)}</strong>
          </div>

          <div className="grid" style={{ gap: 12 }}>
            <input className="field" placeholder="Full name" value={buyer.name} onChange={(e) => update("name", e.target.value)} />
            {errors.name && <p className="text-coral" style={{ fontSize: 12, marginTop: -8 }}>{errors.name}</p>}
            <div className="grid grid-2" style={{ gap: 10 }}>
              <input className="field" placeholder="Email" value={buyer.email} onChange={(e) => update("email", e.target.value)} />
              <PhoneField id="cart-phone" label="Phone" value={buyer.phone} error={errors.phone}
                onChange={(value) => update("phone", value)} />
            </div>
            {errors.contact && <p className="text-coral" style={{ fontSize: 12, marginTop: -8 }}>{errors.contact}</p>}
            <textarea className="field" rows={2} placeholder="Message (optional)" value={buyer.message} onChange={(e) => update("message", e.target.value)} />
          </div>

          {checkoutError && (
            <p className="f-mono" style={{ fontSize: 11, color: "var(--coral)", marginTop: 12, display: "flex", alignItems: "center", gap: 6 }}>
              <AlertTriangle size={13} /> {checkoutError}
            </p>
          )}

          <button
            onClick={submit}
            disabled={lockStatus !== "locked" || checkoutState === "processing"}
            className="btn-ocean f-mono"
            style={{ width: "100%", marginTop: 16, fontSize: 12, textTransform: "uppercase", padding: "14px 0", borderRadius: 999, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
          >
            {checkoutState === "processing" ? <><Loader2 size={15} className="spin" /> Placing…</> : "Place booking request"}
          </button>

          {lockStatus === "expired" && (
            <button onClick={ensureLocked} className="btn-ink f-mono" style={{ width: "100%", marginTop: 10, fontSize: 11, textTransform: "uppercase", padding: "12px 0", borderRadius: 999, cursor: "pointer" }}>
              Re-reserve inventory
            </button>
          )}

          <p className="f-mono text-ink-50" style={{ fontSize: 9.5, marginTop: 12, lineHeight: 1.6 }}>
            No money moves now — this places a booking request. Inventory is held for 10 minutes while you check out.
          </p>
        </div>
      </div>
    </div>
  );
}